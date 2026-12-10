import 'react-native-gesture-handler';
import React, { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';

// Keep the splash up only until auth state resolves, then dismiss it
// explicitly (with a hard fallback so it can never hang forever).
try {
  SplashScreen.preventAutoHideAsync().catch(() => {});
} catch {}

const hideSplash = () => {
  SplashScreen.hideAsync().catch(() => {});
};
import { View, ActivityIndicator } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/AuthContext';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import ProductsScreen from './src/screens/ProductsScreen';
import InventoryScreen from './src/screens/InventoryScreen';
import ProductFormScreen from './src/screens/ProductFormScreen';
import BarcodeScreen from './src/screens/BarcodeScreen';
import SellScreen from './src/screens/SellScreen';
import OrdersScreen from './src/screens/OrdersScreen';
import CustomersScreen from './src/screens/CustomersScreen';

const Stack = createNativeStackNavigator();

const headerOptions = {
  headerStyle: { backgroundColor: '#241019' },
  headerTintColor: '#f4ece0',
  headerTitleStyle: { fontWeight: '700' },
  contentStyle: { backgroundColor: '#1a0b12' },
};

function RootNavigator() {
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading) hideSplash();
  }, [loading]);

  useEffect(() => {
    const timer = setTimeout(hideSplash, 6000);
    return () => clearTimeout(timer);
  }, []);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: '#1a0b12', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#d9c3a0" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <StatusBar style="light" />
      {user ? (
        <Stack.Navigator screenOptions={headerOptions}>
          <Stack.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'SAVANT Admin' }} />
          <Stack.Screen name="Products" component={ProductsScreen} options={{ title: 'Products' }} />
          <Stack.Screen name="Inventory" component={InventoryScreen} options={{ title: 'Inventory' }} />
          <Stack.Screen name="Sell" component={SellScreen} options={{ title: 'Sell Generator' }} />
          <Stack.Screen name="Orders" component={OrdersScreen} options={{ title: 'Orders' }} />
          <Stack.Screen name="Customers" component={CustomersScreen} options={{ title: 'Customers' }} />
          <Stack.Screen
            name="ProductForm"
            component={ProductFormScreen}
            options={({ route }) => ({ title: route.params?.product ? 'Edit product' : 'Add product' })}
          />
          <Stack.Screen name="Barcode" component={BarcodeScreen} options={{ title: 'Barcode' }} />
        </Stack.Navigator>
      ) : (
        <Stack.Navigator screenOptions={{ ...headerOptions, headerShown: false }}>
          <Stack.Screen name="Login" component={LoginScreen} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
