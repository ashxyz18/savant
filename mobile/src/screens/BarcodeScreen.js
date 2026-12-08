import React from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, Share, Alert } from 'react-native';
import { api, formatBDT } from '../api';

export default function BarcodeScreen({ route }) {
  const product = route.params?.product || {};
  const url = api.barcodeUrl(product._id);

  const onShare = async () => {
    try {
      await Share.share({
        title: `Barcode ${product.sku || ''}`,
        message: `${product.name || 'Product'} — ${product.sku || ''} — ${formatBDT(product.price)}\n${url}`,
        url,
      });
    } catch (e) {
      Alert.alert('Share failed', e.message);
    }
  };

  const onPrintHint = () => {
    Alert.alert(
      'Print labels in bulk',
      'For A4 sheets with 24 labels (with price), use Admin → Products or Inventory → Bulk Print Barcodes on the website, or open this barcode link in a browser and print it.'
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.brand}>SAVANT</Text>
        <Text style={styles.name}>{product.name || 'Product'}</Text>
        <Image source={{ uri: url }} style={styles.barcodeImg} resizeMode="contain" />
        <Text style={styles.sku}>{product.sku || product._id}</Text>
        <Text style={styles.price}>{formatBDT(product.price)}</Text>
        <Text style={styles.stock}>Stock: {product.stock ?? 0} · {product.isActive ? 'LIVE' : 'OFFLINE'}</Text>
      </View>

      <TouchableOpacity style={styles.primaryBtn} onPress={onShare} activeOpacity={0.85}>
        <Text style={styles.primaryText}>Share barcode</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryBtn} onPress={onPrintHint} activeOpacity={0.85}>
        <Text style={styles.secondaryText}>Print 24 labels on A4?</Text>
      </TouchableOpacity>
      <Text style={styles.note}>
        Scan this code with any barcode scanner — it reads the product SKU.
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
