import React, { useCallback, useState } from 'react';
import {
  View, Text, TextInput, FlatList, StyleSheet,
  TouchableOpacity, RefreshControl, Alert, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatBDT } from '../api';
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

  const renderItem = ({ item }) => {
    const badge = stockBadge(item.stock || 0);
    return (
      <View style={styles.card}>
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
    flexDirection: 'row', backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230',
    borderRadius: 16, padding: 12, alignItems: 'center',
  },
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
