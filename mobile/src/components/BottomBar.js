import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TABS = [
  { key: 'Dashboard', label: 'Home', icon: '⌂' },
  { key: 'Products', label: 'Products', icon: '▦' },
  { key: 'Sell', label: 'Sell', icon: '৳' },
  { key: 'Orders', label: 'Orders', icon: '▤' },
  { key: 'Inventory', label: 'Stock', icon: '≣' },
];

export default function BottomBar({ navigation, current }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((tab) => {
        const active = current === tab.key;
        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tab}
            onPress={() => navigation.navigate(tab.key)}
            activeOpacity={0.7}
          >
            <Text style={[styles.icon, active && styles.active]}>{tab.icon}</Text>
            <Text style={[styles.label, active && styles.active]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: '#241019',
    borderTopWidth: 1,
    borderTopColor: '#3a2230',
    paddingTop: 8,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  icon: { fontSize: 20, color: '#a8899b' },
  label: { fontSize: 11, color: '#a8899b' },
  active: { color: '#f4ece0', fontWeight: '700' },
});
