import React from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, Share, Alert } from 'react-native';
import { api, formatBDT, productVariants, variantBarcodeOf } from '../api';

export default function BarcodeScreen({ route, navigation }) {
  const product = route.params?.product || {};
  const variant = route.params?.variant || null;
  const hasVariant = !!(variant?.color && variant?.size);
  const url = api.barcodeUrl(product._id, hasVariant ? variant : null);
  const code = hasVariant ? variantBarcodeOf(product, variant.color, variant.size) : product.sku || product._id;
  const variantLabel = hasVariant ? `${variant.color} / ${variant.size}` : '';
  const variants = productVariants(product).filter((v) => v.color && v.size);

  const onShare = async () => {
    try {
      await Share.share({
        title: `Barcode ${code || ''}`,
        message: `${product.name || 'Product'}${variantLabel ? ` — ${variantLabel}` : ''} — ${code || ''} — ${formatBDT(product.price)}\n${url}`,
        url,
      });
    } catch (e) {
      Alert.alert('Share failed', e.message);
    }
  };

  const onPrintHint = () => {
    Alert.alert(
      'Print labels in bulk',
      'For A4 sheets with 48 labels (with price), use Admin → Products or Inventory → Bulk Print Barcodes on the website, or open this barcode link in a browser and print it.'
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.brand}>SAVANT</Text>
        <Text style={styles.name}>{product.name || 'Product'}</Text>
        {variantLabel ? <Text style={styles.variant}>{variantLabel}</Text> : null}
        <Image source={{ uri: url }} style={styles.barcodeImg} resizeMode="contain" />
        <Text style={styles.sku}>{code}</Text>
        <Text style={styles.price}>{formatBDT(product.price)}</Text>
        <Text style={styles.stock}>Stock: {product.stock ?? 0} · {product.isActive ? 'LIVE' : 'OFFLINE'}</Text>
      </View>

      {variants.length > 1 && (
        <View style={styles.variantList}>
          <Text style={styles.variantListTitle}>All colour × size barcodes</Text>
          {variants.map((v) => {
            const isCurrent = hasVariant && v.color === variant.color && v.size === variant.size;
            return (
              <TouchableOpacity
                key={`${v.color}-${v.size}`}
                style={[styles.variantRow, isCurrent ? styles.variantRowActive : null]}
                onPress={() => navigation.replace('Barcode', { product, variant: { color: v.color, size: v.size } })}
                activeOpacity={0.8}
              >
                <View style={styles.variantInfo}>
                  <Text style={styles.variantLabel}>{v.color} / {v.size}</Text>
                  <Text style={styles.variantCode} numberOfLines={1}>{v.barcode}</Text>
                </View>
                <Text style={styles.variantStock}>{v.stock} in stock</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <TouchableOpacity style={styles.primaryBtn} onPress={onShare} activeOpacity={0.85}>
        <Text style={styles.primaryText}>Share barcode</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryBtn} onPress={onPrintHint} activeOpacity={0.85}>
        <Text style={styles.secondaryText}>Print 48 labels on A4?</Text>
      </TouchableOpacity>
      <Text style={styles.note}>
        {hasVariant
          ? 'This barcode is unique to this colour + size — scanning it adds exactly that variant.'
          : 'Scan this code with any barcode scanner — it reads the product SKU.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a0b12', padding: 18 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 20, alignItems: 'center',
  },
  brand: { color: '#7B1E3B', fontWeight: '800', letterSpacing: 2, fontSize: 12 },
  variant: { color: '#7B1E3B', fontWeight: '700', fontSize: 14, marginTop: 4, textAlign: 'center' },
  variantList: { marginTop: 18 },
  variantListTitle: { color: '#d9c3a0', fontWeight: '800', fontSize: 14, marginBottom: 8 },
  variantRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 12, padding: 12, marginBottom: 8 },
  variantRowActive: { borderColor: '#7B1E3B' },
  variantInfo: { flex: 1, minWidth: 0 },
  variantLabel: { color: '#f4ece0', fontWeight: '700', fontSize: 14 },
  variantCode: { color: '#a8899b', fontSize: 11, fontFamily: 'monospace', marginTop: 2 },
  variantStock: { color: '#d9c3a0', fontWeight: '700', fontSize: 12, marginLeft: 10 },
  name: { color: '#1a0b12', fontWeight: '800', fontSize: 18, marginTop: 6, textAlign: 'center' },
  barcodeImg: { width: '100%', height: 110, marginTop: 14 },
  sku: { color: '#1a0b12', fontFamily: 'monospace', fontWeight: '700', marginTop: 8 },
  price: { color: '#7B1E3B', fontWeight: '800', fontSize: 20, marginTop: 6 },
  stock: { color: '#555', marginTop: 4 },
  primaryBtn: { backgroundColor: '#7B1E3B', borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 20 },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secondaryBtn: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  secondaryText: { color: '#f4ece0', fontWeight: '700' },
  note: { color: '#7a5f6e', fontSize: 12, textAlign: 'center', marginTop: 16 },
});
