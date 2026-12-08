import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, formatBDT } from '../api';
import { useAuth } from '../AuthContext';
import BottomBar from '../components/BottomBar';

function StatCard({ label, value, accent }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, accent ? { color: accent } : null]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function DashboardScreen({ navigation }) {
  const { user, logout } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError('');
      setStats(await api.getDashboardStats());
    } catch (e) {
      setError(e.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onLogout = () => {
    Alert.alert('Logout', 'Log out of SAVANT Admin?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#d9c3a0" />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.hello}>Hello,</Text>
            <Text style={styles.name}>{user?.name || 'Admin'} 👋</Text>
          </View>
          <TouchableOpacity onPress={onLogout} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>

        {error ? <Text style={styles.error}>{error} — pull down to retry.</Text> : null}
        {!stats && !error ? <Text style={styles.muted}>Loading stats…</Text> : null}

        {stats && (
          <>
            <View style={styles.grid}>
              <StatCard label="Revenue (this month)" value={formatBDT(stats.revenue?.monthly)} accent="#9ee6a8" />
              <StatCard label="Total revenue" value={formatBDT(stats.revenue?.total)} />
              <StatCard label="Pending orders" value={String(stats.orders?.pending ?? 0)} accent="#ffd27a" />
              <StatCard label="Orders (this month)" value={String(stats.orders?.monthly ?? 0)} />
              <StatCard label="Live products" value={String(stats.products?.total ?? 0)} />
              <StatCard label="Low stock (≤10)" value={String(stats.products?.lowStock ?? 0)} accent="#ffd27a" />
              <StatCard label="Out of stock" value={String(stats.products?.outOfStock ?? 0)} accent="#ff9a9a" />
              <StatCard label="Customers" value={String(stats.customers?.total ?? 0)} />
              <StatCard label="Offline sales today" value={formatBDT(stats.offlineSales?.today)} accent="#9ee6a8" />
              <StatCard label="Offline sales (total)" value={formatBDT(stats.offlineSales?.total)} />
            </View>

            <Text style={styles.section}>Quick actions</Text>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('Sell')}>
                <Text style={styles.actionIcon}>৳</Text>
                <Text style={styles.actionText}>Sell in shop</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('Products')}>
                <Text style={styles.actionIcon}>▦</Text>
                <Text style={styles.actionText}>Manage products</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('Inventory')}>
                <Text style={styles.actionIcon}>≣</Text>
                <Text style={styles.actionText}>Adjust stock</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.action} onPress={() => navigation.navigate('ProductForm', {})}>
                <Text style={styles.actionIcon}>＋</Text>
                <Text style={styles.actionText}>Add product</Text>
              </TouchableOpacity>
            </View>

            {!!stats.topProducts?.length && (
              <>
                <Text style={styles.section}>Top selling</Text>
                {stats.topProducts.map((p, i) => (
                  <View key={p._id || i} style={styles.row}>
                    <Text style={styles.rowRank}>{i + 1}. {p.name || 'Product'}</Text>
                    <Text style={styles.rowMeta}>{p.totalSold} sold · {formatBDT(p.revenue)}</Text>
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>
      <BottomBar navigation={navigation} current="Dashboard" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a0b12' },
  content: { padding: 18, paddingBottom: 28 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  hello: { color: '#a8899b', fontSize: 14 },
  name: { color: '#f4ece0', fontSize: 22, fontWeight: '800' },
  logoutBtn: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  logoutText: { color: '#f4ece0', fontWeight: '700' },
  error: { color: '#ff9a9a', marginBottom: 12 },
  muted: { color: '#a8899b' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  stat: { width: '48%', backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 16, padding: 16 },
  statValue: { color: '#f4ece0', fontSize: 20, fontWeight: '800' },
  statLabel: { color: '#a8899b', fontSize: 12, marginTop: 4 },
  section: { color: '#d9c3a0', fontWeight: '800', fontSize: 15, marginTop: 24, marginBottom: 10, letterSpacing: 0.5 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, backgroundColor: '#7B1E3B', borderRadius: 16, padding: 14, alignItems: 'center' },
  actionIcon: { color: '#fff', fontSize: 22 },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 12, marginTop: 6, textAlign: 'center' },
  row: { backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 12, padding: 12, marginBottom: 8 },
  rowRank: { color: '#f4ece0', fontWeight: '700' },
  rowMeta: { color: '#a8899b', fontSize: 12, marginTop: 2 },
});
