import React, { useCallback, useState } from 'react';
import {
  View, Text, TextInput, FlatList, Image, StyleSheet,
  TouchableOpacity, Switch, RefreshControl, Alert, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatBDT } from '../api';
import BottomBar from '../components/BottomBar';

const PAGE_LIMIT = 20;

export default function ProductsScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (pageNum = 1, query = search) => {
    try {
      setError('');
      const data = await api.getProducts({ page: pageNum, limit: PAGE_LIMIT, search: query, isActive: 'null', sort: 'newest' });
      setItems(pageNum === 1 ? data.products || [] : (prev) => [...prev, ...(data.products || [])]);
      setPage(data.pagination?.page || pageNum);
      setPages(data.pagination?.pages || 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [search]);

  useFocusEffect(useCallback(() => { load(1); }, [load]));

  const loadMore = () => {
    if (loadingMore || page >= pages) return;
    setLoadingMore(true);
    load(page + 1);
  };

  const onToggle = async (product) => {
    const next = !product.isActive;
    setItems((prev) => prev.map((p) => (p._id === product._id ? { ...p, isActive: next } : p)));
    try {
      await api.toggleProductStatus(product._id, next);
    } catch (e) {
      setItems((prev) => prev.map((p) => (p._id === product._id ? { ...p, isActive: !next } : p)));
      Alert.alert('Could not update', e.message);
    }
  };

  const onDelete = (product) => {
    Alert.alert('Delete product', `Delete "${product.name}" permanently?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteProduct(product._id);
            setItems((prev) => prev.filter((p) => p._id !== product._id));
          } catch (e) {
            Alert.alert('Delete failed', e.message);
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.cardMain}
        onPress={() => navigation.navigate('ProductForm', { product: item })}
        activeOpacity={0.8}
      >
        <View style={styles.thumb}>
          {item.images?.[0] ? (
            <Image source={{ uri: item.images[0] }} style={styles.thumbImg} resizeMode="cover" />
          ) : (
            <Text style={styles.thumbLetter}>{(item.name || 'S').charAt(0)}</Text>
          )}
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {item.sku || '—'} · {item.category || ''}
          </Text>
          <Text style={styles.price}>{formatBDT(item.price)} <Text style={styles.stock}>· stock {item.stock ?? 0}</Text></Text>
        </View>
      </TouchableOpacity>

      <View style={styles.cardSide}>
        <Switch value={!!item.isActive} onValueChange={() => onToggle(item)} trackColor={{ false: '#4a2b3d', true: '#7B1E3B' }} />
        <Text style={[styles.liveText, item.isActive ? styles.liveOn : styles.liveOff]}>
          {item.isActive ? 'LIVE' : 'OFF'}
        </Text>
        <TouchableOpacity style={styles.smallBtn} onPress={() => navigation.navigate('Barcode', { product: item })}>
          <Text style={styles.smallBtnText}>▥ Barcode</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.smallBtn, styles.deleteBtn]} onPress={() => onDelete(item)}>
          <Text style={[styles.smallBtnText, { color: '#ff9a9a' }]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TextInput
          style={styles.search}
          placeholder="Search products or SKU…"
          placeholderTextColor="#7a5f6e"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => load(1)}
          returnKeyType="search"
        />
        <TouchableOpacity style={styles.searchBtn} onPress={() => load(1)}>
          <Text style={styles.searchBtnText}>Search</Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#d9c3a0" /></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => String(p._id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(1); }} tintColor="#d9c3a0" />}
          ListEmptyComponent={<Text style={styles.empty}>No products found. Tap + to add one.</Text>}
          ListFooterComponent={loadingMore ? <ActivityIndicator color="#d9c3a0" style={{ margin: 16 }} /> : null}
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('ProductForm', {})}
        activeOpacity={0.85}
      >
        <Text style={styles.fabText}>＋</Text>
      </TouchableOpacity>
      <BottomBar navigation={navigation} current="Products" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a0b12' },
  header: { flexDirection: 'row', gap: 8, padding: 14, paddingBottom: 6 },
  search: {
    flex: 1, backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d',
    borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 11,
  },
  searchBtn: { backgroundColor: '#7B1E3B', borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
  searchBtnText: { color: '#fff', fontWeight: '700' },
  error: { color: '#ff9a9a', paddingHorizontal: 16, paddingTop: 6 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 14, paddingBottom: 90, gap: 10 },
  empty: { color: '#a8899b', textAlign: 'center', marginTop: 40 },
  card: {
    flexDirection: 'row', backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230',
    borderRadius: 16, padding: 12, alignItems: 'center',
  },
  cardMain: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: '#2e1622', justifyContent: 'center', alignItems: 'center', overflow: 'hidden', marginRight: 12 },
  thumbImg: { width: '100%', height: '100%' },
  thumbLetter: { color: '#a8899b', fontWeight: '800', fontSize: 18 },
  info: { flex: 1, minWidth: 0 },
  name: { color: '#f4ece0', fontWeight: '700', fontSize: 15 },
  meta: { color: '#a8899b', fontSize: 12, marginTop: 2 },
  price: { color: '#d9c3a0', fontWeight: '700', marginTop: 4 },
  stock: { color: '#a8899b', fontWeight: '400', fontSize: 12 },
  cardSide: { alignItems: 'center', gap: 4, marginLeft: 8 },
  liveText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  liveOn: { color: '#9ee6a8' },
  liveOff: { color: '#7a5f6e' },
  smallBtn: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  smallBtnText: { color: '#f4ece0', fontSize: 11, fontWeight: '700' },
  deleteBtn: { borderColor: '#5a2436' },
  fab: {
    position: 'absolute', right: 18, bottom: 92, width: 56, height: 56, borderRadius: 28,
    backgroundColor: '#7B1E3B', justifyContent: 'center', alignItems: 'center', elevation: 6,
  },
  fabText: { color: '#fff', fontSize: 28, fontWeight: '700', marginTop: -2 },
});
