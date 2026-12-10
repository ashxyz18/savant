import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, TextInput, ScrollView, StyleSheet,
  TouchableOpacity, RefreshControl, Alert, ActivityIndicator, Modal,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatBDT } from '../api';
import BottomBar from '../components/BottomBar';

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

// Mirrors the backend STATUS_TRANSITIONS guard.
const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};

const STATUS_COLORS = {
  pending: '#ffd27a',
  confirmed: '#7ab5ff',
  processing: '#c4a7ff',
  shipped: '#7ae0ff',
  delivered: '#9ee6a8',
  cancelled: '#ff9a9a',
  refunded: '#a8899b',
};

export default function OrdersScreen({ navigation, route }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [trackingInput, setTrackingInput] = useState('');
  const [savingTracking, setSavingTracking] = useState(false);

  const load = useCallback(async (pageNum = 1, append = false) => {
    try {
      if (!append) setLoading(true);
      setError('');
      const data = await api.getOrders({
        page: pageNum,
        limit: 15,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const list = data.orders || [];
      setOrders((prev) => (append ? [...prev, ...list] : list));
      setTotalPages(data.pagination?.pages || 1);
      setPage(pageNum);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [statusFilter, search]);

  useFocusEffect(useCallback(() => {
    load(1);
    // Deep link from Customers detail: open a specific order once.
    const openId = route?.params?.openId;
    if (openId) {
      navigation.setParams({ openId: undefined });
      openDetail(openId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]));

  const openDetail = async (id) => {
    try {
      setDetailLoading(true);
      const full = await api.getOrder(typeof id === 'string' ? id : id._id);
      setSelected(full);
      setTrackingInput(full.trackingNumber || '');
    } catch (e) {
      Alert.alert('Could not load order', e.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshSelected = async () => {
    if (!selected?._id) return;
    try {
      setSelected(await api.getOrder(selected._id));
    } catch {}
  };

  const changeStatus = async (nextStatus) => {
    if (!selected) return;
    try {
      const updated = await api.updateOrderStatus(selected._id, nextStatus);
      setSelected(updated);
      setOrders((prev) => prev.map((o) => (o._id === updated._id ? { ...o, status: updated.status, paymentStatus: updated.paymentStatus } : o)));
      Alert.alert('Done', `Order moved to ${updated.status}`);
    } catch (e) {
      Alert.alert('Status not updated', e.message);
    }
  };

  const saveTracking = async () => {
    if (!selected || !trackingInput.trim()) return;
    try {
      setSavingTracking(true);
      const updated = await api.addTrackingNumber(selected._id, trackingInput.trim());
      setSelected(updated);
      setOrders((prev) => prev.map((o) => (o._id === updated._id ? { ...o, status: updated.status, trackingNumber: updated.trackingNumber } : o)));
      Alert.alert('Done', 'Tracking saved — order marked as shipped.');
    } catch (e) {
      Alert.alert('Tracking not saved', e.message);
    } finally {
      setSavingTracking(false);
    }
  };

  const orderName = (o) =>
    `${o.shippingAddress?.firstName || ''} ${o.shippingAddress?.lastName || ''}`.trim() || o.shippingAddress?.email || 'Customer';

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(1); }} tintColor="#d9c3a0" />}
      >
        <Text style={styles.title}>Orders</Text>

        <TextInput
          style={styles.search}
          placeholder="Search order #, name, email…"
          placeholderTextColor="#7a5f6e"
          value={search}
          onChangeText={(t) => setSearch(t)}
          onSubmitEditing={() => load(1)}
          returnKeyType="search"
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={styles.chipsContent}>
          {FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <TouchableOpacity
                key={f.value || 'all'}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setStatusFilter(f.value)}
                activeOpacity={0.8}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {error ? <Text style={styles.error}>{error} — pull down to retry.</Text> : null}
        {loading ? (
          <ActivityIndicator color="#d9c3a0" style={{ marginVertical: 28 }} />
        ) : orders.length === 0 ? (
          <Text style={styles.muted}>No orders found.</Text>
        ) : (
          <>
            {orders.map((order) => (
              <TouchableOpacity key={order._id} style={styles.card} onPress={() => openDetail(order)} activeOpacity={0.85}>
                <View style={styles.cardHead}>
                  <Text style={styles.orderNo}>{order.orderNumber}</Text>
                  <Text style={[styles.statusPill, { color: STATUS_COLORS[order.status] || '#a8899b' }]}>
                    {order.status}
                  </Text>
                </View>
                <Text style={styles.cardLine}>{orderName(order)} · {order.items?.length || 0} item(s)</Text>
                <Text style={styles.cardMeta}>
                  {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-BD') : ''} · {order.paymentMethod || ''} · {order.paymentStatus}
                </Text>
                <Text style={styles.cardTotal}>{formatBDT(order.total)}</Text>
              </TouchableOpacity>
            ))}
            {page < totalPages && (
              <TouchableOpacity
                style={styles.loadMore}
                disabled={loadingMore}
                onPress={() => { setLoadingMore(true); load(page + 1, true); }}
                activeOpacity={0.85}
              >
                <Text style={styles.loadMoreText}>{loadingMore ? 'Loading…' : 'Load more orders'}</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={!!selected || detailLoading} animationType="slide" onRequestClose={() => setSelected(null)} transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{selected?.orderNumber || 'Order'}</Text>
              <TouchableOpacity onPress={() => setSelected(null)} hitSlop={8}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            {detailLoading || !selected ? (
              <ActivityIndicator color="#d9c3a0" style={{ marginVertical: 24 }} />
            ) : (
              <ScrollView>
                <Text style={[styles.statusPill, { color: STATUS_COLORS[selected.status] || '#a8899b', alignSelf: 'flex-start' }]}>
                  {selected.status} · {selected.paymentStatus}
                </Text>
                <Text style={styles.sectionLabel}>Customer</Text>
                <Text style={styles.bodyText}>{orderName(selected)}</Text>
                <Text style={styles.bodyText}>{selected.shippingAddress?.email}</Text>
                <Text style={styles.bodyText}>{selected.shippingAddress?.phone}</Text>
                <Text style={styles.bodyText}>
                  {[selected.shippingAddress?.address, selected.shippingAddress?.city, selected.shippingAddress?.zipCode].filter(Boolean).join(', ')}
                </Text>

                <Text style={styles.sectionLabel}>Items</Text>
                {(selected.items || []).map((item, i) => (
                  <View key={i} style={styles.itemRow}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {item.name} ×{item.quantity}
                      {item.selectedSize ? ` · ${item.selectedSize}` : ''}
                      {item.sku ? ` · ${item.sku}` : ''}
                    </Text>
                    <Text style={styles.itemPrice}>{formatBDT((Number(item.price) || 0) * (Number(item.quantity) || 0))}</Text>
                  </View>
                ))}

                <View style={styles.totals}>
                  <View style={styles.totalRow}><Text style={styles.totalLabel}>Subtotal</Text><Text style={styles.totalValue}>{formatBDT(selected.subtotal)}</Text></View>
                  <View style={styles.totalRow}><Text style={styles.totalLabel}>Shipping</Text><Text style={styles.totalValue}>{Number(selected.shippingCost) === 0 ? 'Free' : formatBDT(selected.shippingCost)}</Text></View>
                  <View style={styles.totalRow}><Text style={styles.totalLabel}>Tax</Text><Text style={styles.totalValue}>{formatBDT(selected.tax)}</Text></View>
                  {!!selected.discount && (
                    <View style={styles.totalRow}><Text style={styles.totalLabel}>Coupon {selected.couponCode}</Text><Text style={[styles.totalValue, { color: '#9ee6a8' }]}>−{formatBDT(selected.discount)}</Text></View>
                  )}
                  <View style={[styles.totalRow, styles.grandRow]}><Text style={styles.grandLabel}>Total</Text><Text style={styles.grandValue}>{formatBDT(selected.total)}</Text></View>
                </View>

                {(TRANSITIONS[selected.status] || []).length > 0 && (
                  <>
                    <Text style={styles.sectionLabel}>Move to</Text>
                    <View style={styles.statusActions}>
                      {(TRANSITIONS[selected.status] || []).map((s) => (
                        <TouchableOpacity key={s} style={[styles.statusBtn, { borderColor: STATUS_COLORS[s] }]} onPress={() => changeStatus(s)} activeOpacity={0.85}>
                          <Text style={[styles.statusBtnText, { color: STATUS_COLORS[s] }]}>{s}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}

                {!['delivered', 'cancelled', 'refunded'].includes(selected.status) && (
                  <>
                    <Text style={styles.sectionLabel}>Tracking number</Text>
                    <View style={styles.trackingRow}>
                      <TextInput
                        style={styles.trackingInput}
                        placeholder="Enter tracking number"
                        placeholderTextColor="#7a5f6e"
                        value={trackingInput}
                        onChangeText={setTrackingInput}
                        autoCorrect={false}
                      />
                      <TouchableOpacity style={styles.trackingBtn} onPress={saveTracking} disabled={savingTracking || !trackingInput.trim()} activeOpacity={0.85}>
                        <Text style={styles.trackingBtnText}>{savingTracking ? '…' : 'Save'}</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.hint}>Saving marks the order as shipped and emails the customer.</Text>
                  </>
                )}
                {!!selected.trackingNumber && (
                  <Text style={styles.bodyText}>Tracking: <Text style={{ fontWeight: '700', color: '#f4ece0' }}>{selected.trackingNumber}</Text></Text>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <BottomBar navigation={navigation} current="Orders" />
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
    borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12,
  },
  chipsRow: { marginBottom: 14 },
  chipsContent: { gap: 8, paddingRight: 4 },
  chip: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { backgroundColor: '#7B1E3B', borderColor: '#7B1E3B' },
  chipText: { color: '#a8899b', fontWeight: '700', fontSize: 13 },
  chipTextActive: { color: '#fff' },
  card: { backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 16, padding: 14, marginBottom: 10 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNo: { color: '#f4ece0', fontWeight: '800', fontSize: 15 },
  statusPill: { fontWeight: '800', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
  cardLine: { color: '#cbb3c2', marginTop: 6 },
  cardMeta: { color: '#a8899b', fontSize: 12, marginTop: 2 },
  cardTotal: { color: '#d9c3a0', fontWeight: '800', marginTop: 6 },
  loadMore: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  loadMoreText: { color: '#f4ece0', fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#241019', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '92%' },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { color: '#f4ece0', fontSize: 19, fontWeight: '800' },
  modalClose: { color: '#d9c3a0', fontSize: 18, fontWeight: '800', paddingHorizontal: 6 },
  sectionLabel: { color: '#d9c3a0', fontWeight: '800', fontSize: 13, marginTop: 18, marginBottom: 6 },
  bodyText: { color: '#cbb3c2', fontSize: 14, lineHeight: 20 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#3a2230' },
  itemName: { color: '#f4ece0', flex: 1, marginRight: 10 },
  itemPrice: { color: '#f4ece0', fontWeight: '700' },
  totals: { marginTop: 16, backgroundColor: '#1a0b12', borderWidth: 1, borderColor: '#3a2230', borderRadius: 14, padding: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  totalLabel: { color: '#a8899b' },
  totalValue: { color: '#f4ece0', fontWeight: '700' },
  grandRow: { borderTopWidth: 1, borderTopColor: '#3a2230', paddingTop: 8, marginBottom: 0 },
  grandLabel: { color: '#f4ece0', fontWeight: '800' },
  grandValue: { color: '#f4ece0', fontWeight: '800' },
  statusActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: '#2e1622' },
  statusBtnText: { fontWeight: '800', textTransform: 'capitalize' },
  trackingRow: { flexDirection: 'row', gap: 8 },
  trackingInput: {
    flex: 1, backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d',
    borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 11,
  },
  trackingBtn: { backgroundColor: '#7B1E3B', borderRadius: 12, paddingHorizontal: 18, justifyContent: 'center' },
  trackingBtnText: { color: '#fff', fontWeight: '800' },
  hint: { color: '#7a5f6e', fontSize: 12, marginTop: 6 },
});
