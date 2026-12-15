import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, ScrollView, StyleSheet,
  TouchableOpacity, RefreshControl, ActivityIndicator, Modal,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatBDT } from '../api';
import BottomBar from '../components/BottomBar';

// Phone/address live on the latest order's shippingAddress until checkout
// syncs them to the account — read through both.
const addrText = (a) =>
  a ? [a.address, a.city, a.state, a.zipCode, a.country].filter(Boolean).join(', ') : '';

// Read-only customer directory on mobile (blocking stays on the web admin).
export default function CustomersScreen({ navigation }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const [selected, setSelected] = useState(null);
  const [detailOrders, setDetailOrders] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const timer = useRef(null);

  const load = useCallback(async (pageNum = 1, append = false) => {
    try {
      if (!append) setLoading(true);
      setError('');
      const data = await api.getCustomers({
        page: pageNum,
        limit: 20,
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const list = data.customers || [];
      setCustomers((prev) => (append ? [...prev, ...list] : list));
      setTotalPages(data.pagination?.pages || 1);
      setPage(pageNum);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [search]);

  useFocusEffect(useCallback(() => { load(1); }, [load]));

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => load(1), 350);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const openDetail = async (customer) => {
    setSelected(customer);
    setDetailOrders([]);
    try {
      setDetailLoading(true);
      const data = await api.getCustomer(customer._id);
      setSelected(data.customer);
      setDetailOrders(data.orders || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(1); }} tintColor="#d9c3a0" />}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Customers</Text>
        <TextInput
          style={styles.search}
          placeholder="Search name, email, or phone…"
          placeholderTextColor="#7a5f6e"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {error ? <Text style={styles.error}>{error} — pull down to retry.</Text> : null}
        {loading ? (
          <ActivityIndicator color="#d9c3a0" style={{ marginVertical: 28 }} />
        ) : customers.length === 0 ? (
          <Text style={styles.muted}>No customers found.</Text>
        ) : (
          <>
            {customers.map((c) => {
              const blocked = c.isActive === false;
              return (
                <TouchableOpacity key={c._id} style={styles.card} onPress={() => openDetail(c)} activeOpacity={0.85}>
                  <View style={styles.cardHead}>
                    <Text style={styles.cardName} numberOfLines={1}>{c.name || c.email}</Text>
                    <Text style={[styles.statusText, { color: blocked ? '#ff9a9a' : '#9ee6a8' }]}>
                      {blocked ? 'Blocked' : 'Active'}
                    </Text>
                  </View>
                  <Text style={styles.cardLine} numberOfLines={1}>{c.email}{c.phone || c.shippingAddress?.phone ? ` · ${c.phone || c.shippingAddress?.phone}` : ''}</Text>
                  {addrText(c.shippingAddress) ? (
                    <Text style={styles.cardMeta} numberOfLines={2}>{addrText(c.shippingAddress)}</Text>
                  ) : null}
                  <Text style={styles.cardMeta}>
                    {c.orderCount || 0} order(s) · {formatBDT(c.totalSpent)} spent
                  </Text>
                </TouchableOpacity>
              );
            })}
            {page < totalPages && (
              <TouchableOpacity
                style={styles.loadMore}
                disabled={loadingMore}
                onPress={() => { setLoadingMore(true); load(page + 1, true); }}
                activeOpacity={0.85}
              >
                <Text style={styles.loadMoreText}>{loadingMore ? 'Loading…' : 'Load more customers'}</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)} transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{selected?.name || 'Customer'}</Text>
              <TouchableOpacity onPress={() => setSelected(null)} hitSlop={8}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            {detailLoading || !selected ? (
              <ActivityIndicator color="#d9c3a0" style={{ marginVertical: 24 }} />
            ) : (
              <ScrollView>
                <Text style={styles.bodyText}>{selected.email}</Text>
                {selected.phone || selected.shippingAddress?.phone ? (
                  <Text style={styles.bodyText}>{selected.phone || selected.shippingAddress?.phone}</Text>
                ) : null}
                {addrText(selected.shippingAddress || detailOrders.find((o) => o.shippingAddress?.address)?.shippingAddress) ? (
                  <Text style={styles.bodyText}>
                    {addrText(selected.shippingAddress || detailOrders.find((o) => o.shippingAddress?.address)?.shippingAddress)}
                  </Text>
                ) : null}
                <Text style={styles.bodyText}>
                  Joined {selected.createdAt ? new Date(selected.createdAt).toLocaleDateString('en-BD') : '—'}
                  {' · '}
                  <Text style={{ color: selected.isActive === false ? '#ff9a9a' : '#9ee6a8', fontWeight: '700' }}>
                    {selected.isActive === false ? 'Blocked' : 'Active'}
                  </Text>
                </Text>
                <Text style={styles.sectionLabel}>Recent orders</Text>
                {detailOrders.length === 0 ? (
                  <Text style={styles.muted}>No orders yet.</Text>
                ) : (
                  detailOrders.map((order) => (
                    <TouchableOpacity
                      key={order._id}
                      style={styles.orderRow}
                      activeOpacity={0.85}
                      onPress={() => { setSelected(null); navigation.navigate('Orders', { openId: order._id }); }}
                    >
                      <View>
                        <Text style={styles.orderNo}>{order.orderNumber}</Text>
                        <Text style={styles.orderMeta}>{order.status} · {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-BD') : ''}</Text>
                      </View>
                      <Text style={styles.orderTotal}>{formatBDT(order.total)}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <BottomBar navigation={navigation} current="Customers" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a0b12' },
  content: { padding: 18, paddingBottom: 32 },
  title: { color: '#f4ece0', fontSize: 24, fontWeight: '800', marginBottom: 14 },
  muted: { color: '#a8899b', marginTop: 16 },
  error: { color: '#ff9a9a', marginVertical: 10 },
  search: {
    backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d',
    borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14,
  },
  card: { backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 16, padding: 14, marginBottom: 10 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardName: { color: '#f4ece0', fontWeight: '800', fontSize: 15, flex: 1, marginRight: 10 },
  statusText: { fontWeight: '800', fontSize: 12 },
  cardLine: { color: '#cbb3c2', marginTop: 4 },
  cardMeta: { color: '#a8899b', fontSize: 12, marginTop: 2 },
  loadMore: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  loadMoreText: { color: '#f4ece0', fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#241019', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '92%' },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { color: '#f4ece0', fontSize: 19, fontWeight: '800' },
  modalClose: { color: '#d9c3a0', fontSize: 18, fontWeight: '800', paddingHorizontal: 6 },
  bodyText: { color: '#cbb3c2', fontSize: 14, lineHeight: 20 },
  sectionLabel: { color: '#d9c3a0', fontWeight: '800', fontSize: 13, marginTop: 18, marginBottom: 8 },
  orderRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#1a0b12', borderWidth: 1, borderColor: '#3a2230',
    borderRadius: 12, padding: 12, marginBottom: 8,
  },
  orderNo: { color: '#f4ece0', fontWeight: '700' },
  orderMeta: { color: '#a8899b', fontSize: 12, marginTop: 2, textTransform: 'capitalize' },
  orderTotal: { color: '#d9c3a0', fontWeight: '800' },
});
