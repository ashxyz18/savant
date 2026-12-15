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

  // Variant-aware adjust: { delta, color?, size? } — hits that exact
  // colour x size inventory item (or the colour / product total).
  adjustVariantStock: (id, body) => request(`/products/${id}/stock`, { method: 'PATCH', body }),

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

  barcodeUrl: (id, variant = null) => {
    const base = `${BASE_URL}/products/${id}/barcode`;
    if (variant?.color && variant?.size) {
      return `${base}?color=${encodeURIComponent(variant.color)}&size=${encodeURIComponent(variant.size)}`;
    }
    return base;
  },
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

// --- Per-colour size variants (mirror of the web/backend helpers) ------------
// Each colour may carry its own sizes [{name, stock, sku, barcode?}]; every
// colour x size is an independent inventory item with a unique barcode code
// <productSKU>-<colour>-<size>.
const codePart = (v) =>
  String(v ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 16);

export const colorNameOf = (c) => (typeof c === 'string' ? c : c?.name || '');

export const normalizeInchValue = (v) => {
  if (v === undefined || v === null || v === '') return '';
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && String(v).trim() !== '' ? String(n) : '';
};

export const splitVariantLabel = (raw) => {
  const text = String(raw || '').trim();
  if (!text) return { size: '', inch: '' };
  const inchMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:"|in\b|inch)?\s*$/i);
  const inchVal = inchMatch && /(?:\"|in\b|inch)/i.test(text.slice(inchMatch.index))
    ? normalizeInchValue(inchMatch[1])
    : '';
  if (!inchVal) return { size: text.replace(/\s*·\s*$/, '').trim(), inch: '' };
  const sizePart = text.slice(0, inchMatch.index).replace(/[·\s-]+$/, '').trim();
  return { size: sizePart, inch: inchVal };
};

export const variantLabelOf = (sizeOrInch, inch) => {
  const parsed = splitVariantLabel(sizeOrInch);
  const size = parsed.size;
  const inchVal = normalizeInchValue(inch) || parsed.inch;
  if (size && inchVal) return `${size} · ${inchVal}"`;
  if (size) return size;
  if (inchVal) return `${inchVal}"`;
  return '';
};

export const colorSizeVariants = (c) =>
  (Array.isArray(c?.sizes) ? c.sizes : [])
    .map((s) => {
      if (typeof s === 'string') {
        return { name: s, size: '', inch: '', type: 'size', stock: null, sku: '', barcode: '' };
      }
      const sizeName = String(s?.size ?? '').trim();
      const inchVal = normalizeInchValue(s?.inch);
      const label = variantLabelOf(sizeName || s?.name || '', inchVal) || String(s?.name || '').trim();
      return {
        name: label,
        size: sizeName,
        inch: inchVal,
        type: s?.type === 'inch' ? 'inch' : 'size',
        stock: s?.stock ?? null,
        sku: s?.sku || '',
        barcode: s?.barcode || '',
      };
    })
    .filter((s) => s.name);

const ownStock = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
};

export const variantCodeFor = (productSku, colorName, sizeName) => {
  const parsed = splitVariantLabel(sizeName);
  const parts = [codePart(productSku), codePart(colorName)];
  if (parsed.size) parts.push(codePart(parsed.size));
  // Decimal inch keeps its dot (15.6" -> "15.6IN"), matching the web/backend.
  if (parsed.inch) parts.push(`${parsed.inch}IN`);
  return parts.filter(Boolean).join('-');
};

export const findColorVariant = (product, colorName) => {
  if (!product || !Array.isArray(product.colors) || !colorName) return null;
  return product.colors.find((c) => colorNameOf(c) === colorName) || null;
};

export const findSizeVariant = (product, colorName, sizeName) => {
  if (!sizeName) return null;
  const color = findColorVariant(product, colorName);
  return colorSizeVariants(color).find((s) => s.name === String(sizeName)) || null;
};

export const variantBarcodeOf = (product, colorName, sizeName) => {
  const size = findSizeVariant(product, colorName, sizeName);
  if (size?.barcode) return size.barcode;
  if (size?.sku) return size.sku;
  return variantCodeFor(product?.sku, colorName, sizeName) || product?.sku || product?._id || '';
};

export const availableStockForVariant = (product, colorName, sizeName) => {
  if (!product) return 0;
  const size = ownStock(findSizeVariant(product, colorName, sizeName)?.stock);
  if (size !== null) return size;
  const color = findColorVariant(product, colorName);
  if (color) {
    const sized = colorSizeVariants(color);
    const sum = sized.length
      ? sized.reduce((acc, s) => acc + (ownStock(s.stock) ?? 0), 0)
      : null;
    const hasSizedQty = sized.some((s) => ownStock(s.stock) !== null);
    if (hasSizedQty && sum !== null) return sum;
    const own = ownStock(color?.stock);
    if (own !== null) return own;
  }
  return Number(product.stock) || 0;
};

export const productVariants = (product) => {
  if (!product) return [];
  const colors = Array.isArray(product.colors) ? product.colors : [];
  if (!colors.length) {
    return [{ color: '', size: '', barcode: product.sku || product._id || '', sku: product.sku || '', stock: Number(product.stock) || 0 }];
  }
  const out = [];
  for (const c of colors) {
    const colorName = colorNameOf(c);
    const sizes = colorSizeVariants(c);
    if (sizes.length) {
      for (const s of sizes) {
        out.push({
          color: colorName,
          size: s.name,
          barcode: variantBarcodeOf(product, colorName, s.name),
          sku: s.sku || variantBarcodeOf(product, colorName, s.name),
          stock: availableStockForVariant(product, colorName, s.name),
        });
      }
    } else {
      out.push({
        color: colorName,
        size: '',
        barcode: product.sku || product._id || '',
        sku: product.sku || '',
        stock: availableStockForVariant(product, colorName, ''),
      });
    }
  }
  return out;
};
