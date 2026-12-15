import React, { useCallback, useState } from 'react';
import {
  View, Text, TextInput, FlatList, StyleSheet,
  TouchableOpacity, RefreshControl, Alert, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatBDT, productVariants, availableStockForVariant } from '../api';
import BottomBar from '../components/BottomBar';

function stockBadge(stock) {
  if (stock <= 0) return { text: 'OUT', style: { color: '#ff9a9a' } };
  if (stock <= 10) return { text: 'LOW', style: { color: '#ffd27a' } };
  return { text: 'OK', style: { color: '#9ee6a8' } };
}

export default function InventoryScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      const data = await api.getProducts({ page: 1, limit: 100, search, isActive: 'null', sort: 'stock', order: 'asc' });
      setItems(data.products || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const adjust = async (product, delta) => {
    const next = Math.max(0, (product.stock || 0) + delta);
    setItems((prev) => prev.map((p) => (p._id === product._id ? { ...p, stock: next } : p)));
    try {
      await api.adjustStock(product._id, next);
    } catch (e) {
      setItems((prev) => prev.map((p) => (p._id === product._id ? { ...p, stock: product.stock } : p)));
      Alert.alert('Stock update failed', e.message);
    }
  };

  // Exact-variant adjust: colour (+ size) routes to that inventory item.
  const adjustVariant = async (product, variant, delta) => {
    const before = availableStockForVariant(product, variant.color, variant.size);
    const body = { delta, reason: 'Mobile inventory adjust' };
    if (variant.color) body.color = variant.color;
    if (variant.size) body.size = variant.size;
    try {
      const updated = await api.adjustVariantStock(product._id, body);
      setItems((prev) => prev.map((p) => (p._id === product._id ? { ...p, ...updated } : p)));
    } catch (e) {
      Alert.alert('Stock update failed', e.message);
    }
    void before;
  };

  const renderItem = ({ item }) => {
    const badge = stockBadge(item.stock || 0);
    const variants = productVariants(item);
    const hasVariants = variants.length > 1 || (variants[0] && (variants[0].color || variants[0].size));
    return (
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <TouchableOpacity
            style={styles.info}
            onPress={() => navigation.navigate('ProductForm', { product: item })}
            activeOpacity={0.8}
          >
            <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.meta} numberOfLines={1}>
              {item.sku || '—'} · {formatBDT(item.price)} · {item.isActive ? 'LIVE' : 'OFF'}
            </Text>
            <Text style={[styles.badge, badge.style]}>{badge.text}</Text>
          </TouchableOpacity>

          <View style={styles.controls}>
            <TouchableOpacity style={styles.stepBtn} onPress={() => adjust(item, -1)} activeOpacity={0.8}>
              <Text style={styles.stepText}>−</Text>
            </TouchableOpacity>
            <Text style={styles.stockNum}>{item.stock ?? 0}</Text>
            <TouchableOpacity style={styles.stepBtn} onPress={() => adjust(item, 1)} activeOpacity={0.8}>
              <Text style={styles.stepText}>＋</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.barcodeBtn} onPress={() => navigation.navigate('Barcode', { product: item })}>
              <Text style={styles.barcodeBtnText}>▥</Text>
            </TouchableOpacity>
          </View>
        </View>

        {hasVariants && (
          <View style={styles.variantList}>
            {variants.map((v, i) => {
              const vLabel = [v.color, v.size].filter(Boolean).join(' / ') || 'Default';
              const vBadge = stockBadge(v.stock || 0);
              return (
                <View key={`${vLabel}-${i}`} style={styles.variantRow}>
                  <View style={styles.variantInfo}>
                    <Text style={styles.variantName} numberOfLines={1}>{vLabel}</Text>
                    <Text style={styles.variantSku} numberOfLines={1}>{v.barcode}</Text>
                  </View>
                  <Text style={[styles.badge, vBadge.style]}>{vBadge.text}</Text>
                  <TouchableOpacity style={styles.vStepBtn} onPress={() => adjustVariant(item, v, -1)} disabled={v.stock <= 0} activeOpacity={0.8}>
                    <Text style={styles.stepText}>−</Text>
                  </TouchableOpacity>
                  <Text style={styles.vStockNum}>{v.stock ?? 0}</Text>
                  <TouchableOpacity style={styles.vStepBtn} onPress={() => adjustVariant(item, v, 1)} activeOpacity={0.8}>
                    <Text style={styles.stepText}>＋</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.vBarcodeBtn}
                    onPress={() => navigation.navigate('Barcode', { product: item, variant: { color: v.color, size: v.size } })}
                  >
                    <Text style={styles.barcodeBtnText}>▥</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TextInput
          style={styles.search}
          placeholder="Search stock or SKU…"
          placeholderTextColor="#7a5f6e"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={load}
          returnKeyType="search"
        />
        <TouchableOpacity style={styles.searchBtn} onPress={load}>
          <Text style={styles.searchBtnText}>Search</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.hint}>Tap + / − to take stock in or out instantly. Lowest stock first.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#d9c3a0" /></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => String(p._id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#d9c3a0" />}
          ListEmptyComponent={<Text style={styles.empty}>No products found.</Text>}
        />
      )}
      <BottomBar navigation={navigation} current="Inventory" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a0b12' },
  header: { flexDirection: 'row', gap: 8, padding: 14, paddingBottom: 4 },
  search: {
    flex: 1, backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d',
    borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 11,
  },
  searchBtn: { backgroundColor: '#7B1E3B', borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
  searchBtnText: { color: '#fff', fontWeight: '700' },
  hint: { color: '#7a5f6e', fontSize: 12, paddingHorizontal: 16, paddingTop: 4 },
  error: { color: '#ff9a9a', paddingHorizontal: 16, paddingTop: 6 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 14, paddingBottom: 30, gap: 10 },
  empty: { color: '#a8899b', textAlign: 'center', marginTop: 40 },
  card: {
    backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230',
    borderRadius: 16, padding: 12,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  variantList: { marginTop: 10, borderTopWidth: 1, borderTopColor: '#3a2230', paddingTop: 10, gap: 8 },
  variantRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  variantInfo: { flex: 1, minWidth: 0 },
  variantName: { color: '#f4ece0', fontWeight: '700', fontSize: 13 },
  variantSku: { color: '#a8899b', fontSize: 10, fontFamily: 'monospace', marginTop: 1 },
  vStepBtn: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: '#2e1622',
    borderWidth: 1, borderColor: '#4a2b3d', justifyContent: 'center', alignItems: 'center',
  },
  vStockNum: { color: '#f4ece0', fontSize: 15, fontWeight: '800', minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
  vBarcodeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#7B1E3B', justifyContent: 'center', alignItems: 'center' },
  info: { flex: 1, minWidth: 0 },
  name: { color: '#f4ece0', fontWeight: '700', fontSize: 15 },
  meta: { color: '#a8899b', fontSize: 12, marginTop: 2 },
  badge: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5, marginTop: 4 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 8 },
  stepBtn: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#2e1622',
    borderWidth: 1, borderColor: '#4a2b3d', justifyContent: 'center', alignItems: 'center',
  },
  stepText: { color: '#f4ece0', fontSize: 20, fontWeight: '800' },
  stockNum: { color: '#f4ece0', fontSize: 17, fontWeight: '800', minWidth: 34, textAlign: 'center', fontVariant: ['tabular-nums'] },
  barcodeBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#7B1E3B', justifyContent: 'center', alignItems: 'center' },
  barcodeBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
