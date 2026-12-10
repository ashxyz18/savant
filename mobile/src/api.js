// SAVANT backend API client (same REST API as the website admin panel).
// Change BASE_URL if the backend domain ever moves.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const BASE_URL = 'https://savant-backend-kgxl.onrender.com/api';

const TOKEN_KEY = 'savant_admin_token';
const USER_KEY = 'savant_admin_user';

export const storage = {
  getToken: () => AsyncStorage.getItem(TOKEN_KEY),
  setSession: async (token, user) => {
    await AsyncStorage.setItem(TOKEN_KEY, token);
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  getUser: async () => {
    const raw = await AsyncStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  },
  clear: async () => {
    await AsyncStorage.removeItem(TOKEN_KEY);
    await AsyncStorage.removeItem(USER_KEY);
  },
};

async function request(endpoint, options = {}) {
  const token = await storage.getToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && typeof options.body !== 'string' && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  const res = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { message: text }; }
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

const qs = (params = {}) => {
  const clean = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return clean.length ? `?${new URLSearchParams(clean).toString()}` : '';
};

export const api = {
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  getDashboardStats: () => request('/dashboard'),
  getProducts: (params = {}) => request(`/products${qs(params)}`),
  getProduct: (id) => request(`/products/${id}`),
  toggleProductStatus: (id, isActive) =>
    request(`/products/${id}/toggle-status`, { method: 'PATCH', body: { isActive } }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),

  // Accepts a plain values object + picked image assets [{uri, fileName?, type?}].
  createProduct: (values, images = []) => {
    const form = new FormData();
    Object.entries(values).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') form.append(k, String(v));
    });
    images.forEach((img) => {
      form.append('images', {
        uri: img.uri,
        name: img.fileName || `photo-${Date.now()}.jpg`,
        type: img.type || 'image/jpeg',
      });
    });
    return request('/products', { method: 'POST', body: form });
  },

  updateProduct: (id, values, images = []) => {
    const form = new FormData();
    Object.entries(values).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') form.append(k, String(v));
    });
    images.forEach((img) => {
      form.append('images', {
        uri: img.uri,
        name: img.fileName || `photo-${Date.now()}.jpg`,
        type: img.type || 'image/jpeg',
      });
    });
    return request(`/products/${id}`, { method: 'PUT', body: form });
  },

  adjustStock: (id, stock) =>
    request(`/products/${id}/stock`, { method: 'PATCH', body: { stock: Math.max(0, Math.floor(Number(stock) || 0)), reason: 'Mobile inventory adjust' } }),

  // Orders (admin)
  getOrders: (params = {}) => request(`/orders${qs(params)}`),
  getOrder: (id) => request(`/orders/${id}`),
  updateOrderStatus: (id, status) => request(`/orders/${id}/status`, { method: 'PATCH', body: { status } }),
  addTrackingNumber: (id, trackingNumber) => request(`/orders/${id}/tracking`, { method: 'PATCH', body: { trackingNumber } }),

  // Customers (admin, read-only on mobile)
  getCustomers: (params = {}) => request(`/customers${qs(params)}`),
  getCustomer: (id) => request(`/customers/${id}`),

  // Notifications + audit (dashboard alerts/activity)
  getNotificationSummary: () => request('/notifications/summary'),
  getAuditLogs: (params = {}) => request(`/audit-logs${qs(params)}`),

  barcodeUrl: (id) => `${BASE_URL}/products/${id}/barcode`,
  getProductByBarcode: (code) => request(`/products/barcode/${encodeURIComponent(code)}`),

  // Offline shop sales (Sell Generator) — creating deducts website stock,
  // deleting (undo) restores it.
  createSale: (data) => request('/sales', { method: 'POST', body: data }),
  getSales: (params = {}) => request(`/sales${qs(params)}`),
  deleteSale: (id) => request(`/sales/${id}`, { method: 'DELETE' }),
};

export const formatBDT = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '৳0';
  return `৳${n.toLocaleString('en-BD')}`;
};

export const CATEGORIES = ['men', 'women', 'dresses', 'fragrances', 'backpacks', 'new', 'popular', 'sale', 'featured'];
