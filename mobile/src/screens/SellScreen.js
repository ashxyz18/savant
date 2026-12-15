import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TextInput, ScrollView, StyleSheet,
  TouchableOpacity, RefreshControl, Alert, ActivityIndicator, Image, Modal,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatBDT, availableStockForVariant, productVariants } from '../api';
import BottomBar from '../components/BottomBar';

// Loads expo-camera lazily, only when the scanner opens, so a camera-module
// problem can never crash app startup (the previous stuck-splash symptom).
function CameraScanner({ onScanned, paused, feedback }) {
  let cam = null;
  try {
    // eslint-disable-next-line global-require
    cam = require('expo-camera');
  } catch {
    cam = null;
  }
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const permState = cam?.useCameraPermissions ? cam.useCameraPermissions() : [null, () => {}];
  const permission = permState[0];
  const requestPermission = permState[1] || (() => {});

  if (!cam?.CameraView) {
    return (
      <View style={[styles.cameraView, styles.cameraPaused]}>
        <Text style={styles.cameraPausedText}>Camera unavailable in this build</Text>
      </View>
    );
  }

  if (!permission?.granted) {
    return (
      <View style={styles.permissionBox}>
        <Text style={styles.permissionText}>SAVANT Admin needs camera access to scan barcodes.</Text>
        <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission} activeOpacity={0.85}>
          <Text style={styles.permissionBtnText}>Allow camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (paused) {
    return (
      <View style={[styles.cameraView, styles.cameraPaused]}>
        <Text style={styles.cameraPausedText}>{feedback || '✓ Scanned'}</Text>
      </View>
    );
  }

  const { CameraView } = cam;
  return (
    <CameraView
      style={styles.cameraView}
      facing="back"
      barcodeScannerSettings={{
        barcodeTypes: ['code128', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code39', 'qr'],
      }}
      onBarcodeScanned={onScanned}
    />
  );
}

const PAYMENTS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bkash', label: 'bKash' },
  { value: 'nagad', label: 'Nagad' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];

export default function SellScreen({ navigation }) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  // cart: { [variantKey]: { product, color, size, quantity } } keyed by
  // `${productId}|${color}|${size}` so each variant is its own bill line.
  const [cart, setCart] = useState({});
  const [discount, setDiscount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [lastSale, setLastSale] = useState(null);
  const [recentSales, setRecentSales] = useState([]);
  const [summary, setSummary] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const timer = useRef(null);

  // Camera barcode scanner (expo-camera) + HID wedge scanners (they type
  // into the focused search box and press Enter — see onSubmitEditing).
  const [showScanner, setShowScanner] = useState(false);
  const [scanFeedback, setScanFeedback] = useState('');
  const [scanPaused, setScanPaused] = useState(false);
  const scanPauseTimer = useRef(null);
  const lastScanRef = useRef({ code: '', time: 0 });
  const scanBusyRef = useRef(false);

  const loadResults = useCallback(async (q = '') => {
    try {
      setSearching(true);
      setError('');
      const data = await api.getProducts({ search: q || undefined, isActive: 'null', sort: 'name', order: 'asc', limit: 30 });
      setResults((data.products || []).filter((p) => Number(p.stock) > 0));
    } catch (e) {
      setError(e.message);
    } finally {
      setSearching(false);
      setRefreshing(false);
    }
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      const data = await api.getSales({ limit: 5 });
      setRecentSales(data.sales || []);
      setSummary(data.summary || null);
    } catch {
      // Recent sales are supplementary; the generator stays usable without them.
    }
  }, []);

  const reloadAll = useCallback(() => {
    loadResults(search);
    loadRecent();
  }, [loadResults, loadRecent, search]);

  useFocusEffect(useCallback(() => { reloadAll(); }, [reloadAll]));

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => loadResults(search), 350);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const cartLines = useMemo(() => Object.values(cart), [cart]);
  const subtotal = useMemo(
    () => cartLines.reduce((sum, l) => sum + (Number(l.product.price) || 0) * l.quantity, 0),
    [cartLines]
  );
  const discountAmount = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const total = subtotal - discountAmount;

  const addVariantToCart = (product, color = '', size = '') => {
    const key = `${product._id}|${color || ''}|${size || ''}`;
    const max = availableStockForVariant(product, color, size);
    if (max <= 0) {
      setScanFeedback(`${product.name}${color || size ? ` (${[color, size].filter(Boolean).join(' / ')})` : ''} is out of stock`);
      return false;
    }
    setCart((prev) => {
      const quantity = Math.min((prev[key]?.quantity || 0) + 1, max);
      return { ...prev, [key]: { product, color, size, quantity: Math.max(quantity, 1) } };
    });
    return true;
  };

  const addToCart = (product) => {
    const first = productVariants(product).find((v) => v.stock > 0);
    if (first) addVariantToCart(product, first.color, first.size);
    else addVariantToCart(product);
  };

  // Look a scanned code (camera or HID scanner) up and add that EXACT
  // variant to the bill (variant barcodes resolve colour x size).
  const handleScanCode = async (rawCode) => {
    const code = String(rawCode || '').trim();
    if (!code || scanBusyRef.current) return;
    const now = Date.now();
    if (lastScanRef.current.code === code && now - lastScanRef.current.time < 4000) return;
    lastScanRef.current = { code, time: now };
    scanBusyRef.current = true;
    try {
      const product = await api.getProductByBarcode(code);
      const hit = product.variant;
      const color = hit?.color || '';
      const size = hit?.size || '';
      const avail = hit ? Number(hit.stock) : Number(product.stock) || 0;
      if (avail <= 0) {
        setScanFeedback(`${product.name}${color || size ? ` (${[color, size].filter(Boolean).join(' / ')})` : ''} is out of stock`);
        return;
      }
      if (!addVariantToCart(product, color, size)) return;
      setScanFeedback(`${product.name}${color || size ? ` (${[color, size].filter(Boolean).join(' / ')})` : ''} added to bill`);
    } catch (e) {
      setScanFeedback(e.message || 'No product found for that barcode');
    } finally {
      scanBusyRef.current = false;
    }
  };

  // Camera fires continuously while a label is in view — pause after each
  // decode (plus the 4s same-code guard) so one label can't add repeatedly.
  const handleCameraScan = ({ data }) => {
    if (scanPaused) return;
    setScanPaused(true);
    handleScanCode(data);
    if (scanPauseTimer.current) clearTimeout(scanPauseTimer.current);
    scanPauseTimer.current = setTimeout(() => setScanPaused(false), 2500);
  };

  const closeScanner = () => {
    if (scanPauseTimer.current) clearTimeout(scanPauseTimer.current);
    setScanPaused(false);
    setShowScanner(false);
    setScanFeedback('');
  };

  const updateQuantity = (id, quantity) => {
    const line = cart[id];
    const max = line ? availableStockForVariant(line.product, line.color, line.size) : 0;
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty < 1) {
      setCart((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], quantity: Math.min(qty, max) } }));
  };

  const generateSale = async () => {
    if (cartLines.length === 0) {
      Alert.alert('Bill is empty', 'Add at least one product first.');
      return;
    }
    try {
      setSubmitting(true);
      const sale = await api.createSale({
        items: cartLines.map((l) => ({ product: l.product._id, color: l.color || '', size: l.size || '', quantity: l.quantity })),
        discount: discountAmount,
        paymentMethod,
        customer: { name: customerName.trim(), phone: customerPhone.trim() },
      });
      setLastSale(sale);
      setCart({});
      setDiscount('');
      setCustomerName('');
      setCustomerPhone('');
      reloadAll();
    } catch (e) {
      Alert.alert('Sale failed', e.message);
      loadResults(search);
    } finally {
      setSubmitting(false);
    }
  };

  const undoSale = (sale) => {
    Alert.alert('Undo sale', `Undo ${sale.saleNumber}? Stock will be put back on the website.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Undo', style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteSale(sale._id);
            if (lastSale?._id === sale._id) setLastSale(null);
            reloadAll();
          } catch (e) {
            Alert.alert('Undo failed', e.message);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); reloadAll(); }} tintColor="#d9c3a0" />}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Offline sale</Text>
        <Text style={styles.subtitle}>
          Sold in the shop? Enter it here — website stock is deducted instantly, and sold-out items are removed from the website.
        </Text>

        {summary ? (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryText}>
              Today: <Text style={styles.summaryValue}>{formatBDT(summary.todayTotal)}</Text> ({summary.todayCount} sale{summary.todayCount === 1 ? '' : 's'})
            </Text>
            {summary.todayByPayment?.length > 0 && (
              <Text style={styles.summaryBreakdown}>
                {summary.todayByPayment.map((r) => `${r.method} ${formatBDT(r.total)} ×${r.count}`).join(' · ')}
              </Text>
            )}
          </View>
        ) : null}

        {lastSale ? (
          <View style={styles.successCard}>
            <View style={styles.successHead}>
              <Text style={styles.successTitle}>✓ {lastSale.saleNumber} — {formatBDT(lastSale.total)}</Text>
              <TouchableOpacity onPress={() => setLastSale(null)} hitSlop={8}>
                <Text style={styles.successClose}>✕</Text>
              </TouchableOpacity>
            </View>
            {(lastSale.items || []).map((item) => (
              <Text key={`${item.product}-${item.color || ''}-${item.size || ''}`} style={styles.successItem}>
                {item.name}{[item.color, item.size].filter(Boolean).length ? ` (${[item.color, item.size].filter(Boolean).join(' / ')})` : ''} ×{item.quantity} · {item.remainingStock} left
                {item.removedFromStore ? ' · Removed from website' : ''}
              </Text>
            ))}
          </View>
        ) : null}

        <Text style={styles.section}>1 · Pick products</Text>
        <View style={styles.scanRow}>
          <TextInput
            style={[styles.search, styles.scanInput]}
            placeholder="Search products or SKU…"
            placeholderTextColor="#7a5f6e"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="characters"
            onSubmitEditing={(e) => {
              // Bluetooth/USB HID scanners type the code + Enter here.
              handleScanCode(e.nativeEvent.text);
              setSearch('');
            }}
          />
          <TouchableOpacity
            style={styles.scanBtn}
            activeOpacity={0.85}
            onPress={() => { setScanFeedback(''); setShowScanner(true); }}
          >
            <Text style={styles.scanBtnText}>▥ Scan</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.scanHint}>
          Scan with the camera button, or tap the search box and use a Bluetooth/USB barcode scanner.
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {searching ? (
          <ActivityIndicator color="#d9c3a0" style={{ marginVertical: 16 }} />
        ) : results.length === 0 ? (
          <Text style={styles.muted}>No in-stock products found.</Text>
        ) : (
          results.map((product) => {
            const inCartQty = cartLines
              .filter((l) => l.product._id === product._id)
              .reduce((sum, l) => sum + l.quantity, 0);
            const variants = productVariants(product);
            return (
              <View key={product._id} style={[styles.productRow, inCartQty > 0 ? styles.productRowActive : null]}>
                <View style={styles.productRowMain}>
                  <View style={styles.thumb}>
                    {product.images?.[0] ? (
                      <Image source={{ uri: product.images[0] }} style={styles.thumbImg} resizeMode="cover" />
                    ) : (
                      <Text style={styles.thumbLetter}>{(product.name || 'S').charAt(0)}</Text>
                    )}
                  </View>
                  <View style={styles.productInfo}>
                    <Text style={styles.productName} numberOfLines={1}>{product.name}</Text>
                    <Text style={styles.productMeta} numberOfLines={1}>
                      {product.sku || '—'} · stock {product.stock ?? 0}
                    </Text>
                    <Text style={styles.productPrice}>{formatBDT(product.price)}</Text>
                  </View>
                  <TouchableOpacity style={styles.addBtn} onPress={() => addToCart(product)} activeOpacity={0.8}>
                    <Text style={styles.addBtnText}>Add{inCartQty > 0 ? ` ×${inCartQty}` : ''}</Text>
                  </TouchableOpacity>
                </View>
                {variants.length > 1 && (
                  <View style={styles.variantChips}>
                    <Text style={styles.variantChipsHint}>Variants (tap to add exact one):</Text>
                    <View style={styles.variantChipsRow}>
                      {variants.map((v) => (
                        <TouchableOpacity
                          key={`${v.color}-${v.size}`}
                          style={[styles.variantChip, v.stock <= 0 ? styles.variantChipOut : null]}
                          disabled={v.stock <= 0}
                          onPress={() => addVariantToCart(product, v.color, v.size)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.variantChipText}>
                            {[v.color, v.size].filter(Boolean).join(' / ')} · {v.stock}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            );
          })
        )}

        <Text style={styles.section}>2 · Bill</Text>
        {cartLines.length === 0 ? (
          <Text style={styles.muted}>No items yet — tap Add on a product above.</Text>
        ) : (
          cartLines.map((line) => {
            const lineKey = `${line.product._id}|${line.color || ''}|${line.size || ''}`;
            const variantLabel = [line.color, line.size].filter(Boolean).join(' / ');
            const avail = availableStockForVariant(line.product, line.color, line.size);
            return (
            <View key={lineKey} style={styles.billLine}>
              <View style={styles.billInfo}>
                <Text style={styles.billName} numberOfLines={1}>{line.product.name}{variantLabel ? ` · ${variantLabel}` : ''}</Text>
                <Text style={styles.billMeta}>{formatBDT(line.product.price)} each · {avail} in stock</Text>
              </View>
              <View style={styles.stepper}>
                <TouchableOpacity style={styles.stepBtn} onPress={() => updateQuantity(lineKey, line.quantity - 1)}>
                  <Text style={styles.stepText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.qtyText}>{line.quantity}</Text>
                <TouchableOpacity style={styles.stepBtn} onPress={() => updateQuantity(lineKey, line.quantity + 1)}>
                  <Text style={styles.stepText}>＋</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.lineTotal}>{formatBDT((Number(line.product.price) || 0) * line.quantity)}</Text>
            </View>
            );
          })
        )}

        <Text style={styles.label}>Payment method</Text>
        <View style={styles.chipRow}>
          {PAYMENTS.map((p) => (
            <TouchableOpacity
              key={p.value}
              style={[styles.chip, paymentMethod === p.value ? styles.chipActive : null]}
              onPress={() => setPaymentMethod(p.value)}
              activeOpacity={0.8}
            >
              <Text style={[styles.chipText, paymentMethod === p.value ? styles.chipTextActive : null]}>{p.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.twoCol}>
          <View style={styles.half}>
            <Text style={styles.label}>Discount (৳)</Text>
            <TextInput
              style={styles.input}
              placeholder="0"
              placeholderTextColor="#7a5f6e"
              keyboardType="numeric"
              value={discount}
              onChangeText={setDiscount}
            />
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>Customer phone</Text>
            <TextInput
              style={styles.input}
              placeholder="Optional"
              placeholderTextColor="#7a5f6e"
              keyboardType="phone-pad"
              value={customerPhone}
              onChangeText={setCustomerPhone}
            />
          </View>
        </View>
        <Text style={styles.label}>Customer name (optional)</Text>
        <TextInput
          style={styles.input}
          placeholder="Walk-in customer"
          placeholderTextColor="#7a5f6e"
          value={customerName}
          onChangeText={setCustomerName}
        />

        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Subtotal</Text>
            <Text style={styles.totalValue}>{formatBDT(subtotal)}</Text>
          </View>
          {discountAmount > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Discount</Text>
              <Text style={styles.totalValue}>−{formatBDT(discountAmount)}</Text>
            </View>
          ) : null}
          <View style={[styles.totalRow, styles.grandRow]}>
            <Text style={styles.grandLabel}>Total</Text>
            <Text style={styles.grandValue}>{formatBDT(total)}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.generateBtn, (submitting || cartLines.length === 0) ? styles.generateBtnDisabled : null]}
          onPress={generateSale}
          disabled={submitting || cartLines.length === 0}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.generateBtnText}>Generate Sale</Text>
          )}
        </TouchableOpacity>

        <Text style={styles.section}>Recent offline sales</Text>
        {recentSales.length === 0 ? (
          <Text style={styles.muted}>No offline sales recorded yet.</Text>
        ) : (
          recentSales.map((sale) => (
            <View key={sale._id} style={styles.recentCard}>
              <View style={styles.recentInfo}>
                <Text style={styles.recentTitle}>{sale.saleNumber} · {formatBDT(sale.total)}</Text>
                <Text style={styles.recentMeta} numberOfLines={1}>
                  {(sale.items || []).map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                </Text>
                <Text style={styles.recentMeta}>{new Date(sale.createdAt).toLocaleString('en-BD')}</Text>
              </View>
              <TouchableOpacity style={styles.undoBtn} onPress={() => undoSale(sale)} activeOpacity={0.8}>
                <Text style={styles.undoBtnText}>Undo</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={showScanner} animationType="slide" onRequestClose={closeScanner}>
        <View style={styles.scannerScreen}>
          <View style={styles.scannerHeader}>
            <Text style={styles.scannerTitle}>Scan product barcode</Text>
            <TouchableOpacity onPress={closeScanner} hitSlop={10}>
              <Text style={styles.scannerClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <CameraScanner onScanned={handleCameraScan} paused={scanPaused} feedback={scanFeedback} />
          <Text style={styles.scanFeedback}>{scanFeedback || 'Point the camera at a barcode label…'}</Text>
          <TouchableOpacity style={styles.doneBtn} onPress={closeScanner} activeOpacity={0.85}>
            <Text style={styles.doneBtnText}>Done — back to bill</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      <BottomBar navigation={navigation} current="Sell" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a0b12' },
  content: { padding: 18, paddingBottom: 36 },
  title: { color: '#f4ece0', fontSize: 24, fontWeight: '800' },
  subtitle: { color: '#a8899b', fontSize: 13, marginTop: 6, lineHeight: 18 },
  muted: { color: '#a8899b', marginTop: 10 },
  error: { color: '#ff9a9a', marginTop: 8 },
  section: { color: '#d9c3a0', fontWeight: '800', fontSize: 15, marginTop: 26, marginBottom: 10, letterSpacing: 0.5 },
  summaryRow: { backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 12, padding: 12, marginTop: 14 },
  summaryText: { color: '#a8899b' },
  summaryBreakdown: { color: '#7a5f6e', fontSize: 12, marginTop: 4 },
  summaryValue: { color: '#9ee6a8', fontWeight: '800' },
  successCard: { backgroundColor: '#12301c', borderWidth: 1, borderColor: '#1f5a33', borderRadius: 16, padding: 14, marginTop: 14 },
  successHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  successTitle: { color: '#9ee6a8', fontWeight: '800', fontSize: 15 },
  successClose: { color: '#9ee6a8', fontSize: 16, fontWeight: '700', paddingHorizontal: 6 },
  successItem: { color: '#cfe9d4', fontSize: 13, marginTop: 4 },
  search: {
    backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d',
    borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 11,
  },
  scanRow: { flexDirection: 'row', gap: 10 },
  scanInput: { flex: 1 },
  scanBtn: { backgroundColor: '#7B1E3B', borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
  scanBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  scanHint: { color: '#7a5f6e', fontSize: 12, marginTop: 8 },
  scannerScreen: { flex: 1, backgroundColor: '#1a0b12' },
  scannerHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 18, paddingTop: 22, paddingBottom: 14,
  },
  scannerTitle: { color: '#f4ece0', fontSize: 19, fontWeight: '800' },
  scannerClose: { color: '#d9c3a0', fontSize: 20, fontWeight: '800', paddingHorizontal: 8 },
  cameraView: { flex: 1, marginHorizontal: 18, borderRadius: 16, overflow: 'hidden' },
  cameraPaused: { backgroundColor: '#241019', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#3a2230' },
  cameraPausedText: { color: '#9ee6a8', fontSize: 17, fontWeight: '800' },
  permissionBox: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  permissionText: { color: '#a8899b', textAlign: 'center', fontSize: 15, lineHeight: 21 },
  permissionBtn: { backgroundColor: '#7B1E3B', borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12, marginTop: 18 },
  permissionBtnText: { color: '#fff', fontWeight: '800' },
  scanFeedback: { color: '#d9c3a0', textAlign: 'center', fontSize: 15, fontWeight: '700', paddingHorizontal: 18, paddingVertical: 16, minHeight: 52 },
  doneBtn: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 12, marginHorizontal: 18, marginBottom: 26, paddingVertical: 13, alignItems: 'center' },
  doneBtnText: { color: '#f4ece0', fontWeight: '800' },
  productRow: {
    backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230',
    borderRadius: 16, padding: 10, marginTop: 10,
  },
  productRowMain: { flexDirection: 'row', alignItems: 'center' },
  variantChips: { marginTop: 8, paddingLeft: 58 },
  variantChipsHint: { color: '#7a5f6e', fontSize: 11, marginBottom: 6 },
  variantChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  variantChip: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  variantChipOut: { opacity: 0.45 },
  variantChipText: { color: '#f4ece0', fontSize: 11, fontWeight: '700' },
  productRowActive: { borderColor: '#7B1E3B' },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#2e1622', justifyContent: 'center', alignItems: 'center', overflow: 'hidden', marginRight: 12 },
  thumbImg: { width: '100%', height: '100%' },
  thumbLetter: { color: '#a8899b', fontWeight: '800', fontSize: 16 },
  productInfo: { flex: 1, minWidth: 0 },
  productName: { color: '#f4ece0', fontWeight: '700', fontSize: 14 },
  productMeta: { color: '#a8899b', fontSize: 12, marginTop: 2 },
  productPrice: { color: '#d9c3a0', fontWeight: '700', marginTop: 3 },
  addBtn: { backgroundColor: '#7B1E3B', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9, marginLeft: 8 },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  billLine: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#241019',
    borderWidth: 1, borderColor: '#3a2230', borderRadius: 14, padding: 10, marginBottom: 8,
  },
  billInfo: { flex: 1, minWidth: 0, marginRight: 8 },
  billName: { color: '#f4ece0', fontWeight: '700', fontSize: 14 },
  billMeta: { color: '#a8899b', fontSize: 12, marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: '#2e1622',
    borderWidth: 1, borderColor: '#4a2b3d', justifyContent: 'center', alignItems: 'center',
  },
  stepText: { color: '#f4ece0', fontSize: 18, fontWeight: '800' },
  qtyText: { color: '#f4ece0', fontSize: 16, fontWeight: '800', minWidth: 26, textAlign: 'center' },
  lineTotal: { color: '#f4ece0', fontWeight: '800', minWidth: 84, textAlign: 'right', marginLeft: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { backgroundColor: '#7B1E3B', borderColor: '#7B1E3B' },
  chipText: { color: '#a8899b', fontWeight: '700', fontSize: 13 },
  chipTextActive: { color: '#fff' },
  label: { color: '#d9c3a0', fontWeight: '700', fontSize: 13, marginTop: 16, marginBottom: 6 },
  input: {
    backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d',
    borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 11,
  },
  twoCol: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  totals: { marginTop: 22, backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 16, padding: 14 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  totalLabel: { color: '#a8899b' },
  totalValue: { color: '#f4ece0', fontWeight: '700' },
  grandRow: { borderTopWidth: 1, borderTopColor: '#3a2230', paddingTop: 10, marginBottom: 0 },
  grandLabel: { color: '#f4ece0', fontWeight: '800', fontSize: 16 },
  grandValue: { color: '#f4ece0', fontWeight: '800', fontSize: 16 },
  generateBtn: { backgroundColor: '#7B1E3B', borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 16 },
  generateBtnDisabled: { opacity: 0.45 },
  generateBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  recentCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#241019',
    borderWidth: 1, borderColor: '#3a2230', borderRadius: 14, padding: 12, marginBottom: 8,
  },
  recentInfo: { flex: 1, minWidth: 0, marginRight: 10 },
  recentTitle: { color: '#f4ece0', fontWeight: '700' },
  recentMeta: { color: '#a8899b', fontSize: 12, marginTop: 2 },
  undoBtn: { borderWidth: 1, borderColor: '#5a2436', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  undoBtnText: { color: '#ff9a9a', fontWeight: '800', fontSize: 13 },
});
