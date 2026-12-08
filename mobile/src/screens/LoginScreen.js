import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Image,
} from 'react-native';
import { useAuth } from '../AuthContext';

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const onLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Login', 'Enter your admin email and password.');
      return;
    }
    setBusy(true);
    try {
      await login(email, password);
    } catch (e) {
      Alert.alert('Login failed', e.message || 'Could not login. Check your internet and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.card}>
        <Image source={require('../../assets/icon.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>SAVANT Admin</Text>
        <Text style={styles.sub}>Manage products, stock and barcodes from your phone.</Text>

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="admin@example.com"
          placeholderTextColor="#7a5f6e"
        />
        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••••"
          placeholderTextColor="#7a5f6e"
        />
        <TouchableOpacity style={styles.button} onPress={onLogin} disabled={busy} activeOpacity={0.85}>
          {busy ? <ActivityIndicator color="#241019" /> : <Text style={styles.buttonText}>Login</Text>}
        </TouchableOpacity>
        <Text style={styles.note}>Use the same admin account as the website admin panel.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a0b12', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: '#241019', borderRadius: 20, padding: 24, borderWidth: 1, borderColor: '#3a2230' },
  logo: { width: 72, height: 72, alignSelf: 'center', marginBottom: 12 },
  title: { color: '#f4ece0', fontSize: 24, fontWeight: '800', textAlign: 'center' },
  sub: { color: '#a8899b', textAlign: 'center', marginTop: 6, marginBottom: 20 },
  label: { color: '#d9c3a0', fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 12,
    color: '#fff', paddingHorizontal: 14, paddingVertical: 12, fontSize: 15,
  },
  button: {
    backgroundColor: '#f4ece0', borderRadius: 12, paddingVertical: 14,
    alignItems: 'center', marginTop: 22,
  },
  buttonText: { color: '#241019', fontWeight: '800', fontSize: 16 },
  note: { color: '#7a5f6e', fontSize: 12, textAlign: 'center', marginTop: 14 },
});
