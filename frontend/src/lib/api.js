export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api';

class ApiClient {
  constructor() {
    this.baseUrl = API_URL;
  }

  getHeaders() {
    const headers = {
      'Content-Type': 'application/json',
    };
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('roseo_token');
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }
    return headers;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const config = {
      headers: this.getHeaders(),
      ...options,
    };

    if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
      config.body = JSON.stringify(config.body);
    }

    if (config.body instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    try {
      // Always revalidate GETs: browsers otherwise heuristically cache API
      // JSON, so a just-updated product can keep showing its previous data.
      const response = await fetch(url, {
        cache: 'no-store',
        ...config,
        headers: { ...(config.headers || {}), 'Cache-Control': 'no-cache' },
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Something went wrong');
      }

      return data;
    } catch (error) {
      throw error;
    }
  }

  get(endpoint, params = {}) {
    // URLSearchParams stringifies undefined to the literal "undefined",
    // which the backend then treats as a real search term (matching
    // nothing). Drop undefined params; keep null, which serializes to
    // "null" — the backend's convention for "do not filter on this".
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined)
    );
    const query = new URLSearchParams(clean).toString();
    const url = query ? `${endpoint}?${query}` : endpoint;
    return this.request(url, { method: 'GET' });
  }

  post(endpoint, body) {
    return this.request(endpoint, { method: 'POST', body });
  }

  put(endpoint, body) {
    return this.request(endpoint, { method: 'PUT', body });
  }

  patch(endpoint, body) {
    return this.request(endpoint, { method: 'PATCH', body });
  }

  delete(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  }

  // Authenticated file download (CSV exports): fetch as blob so the
  // Authorization header is sent, then trigger a browser download.
  async downloadFile(endpoint, filename = 'download.csv') {
    const headers = this.getHeaders();
    delete headers['Content-Type'];
    const response = await fetch(`${this.baseUrl}${endpoint}`, { headers });
    if (!response.ok) {
      let message = 'Download failed';
      try {
        const data = await response.json();
        message = data.message || message;
      } catch {}
      throw new Error(message);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Auth
  login(email, password) {
    return this.post('/auth/login', { email, password });
  }

  verifyEmail(token) {
    return this.post('/auth/verify-email', { token });
  }

  resendVerification(email) {
    return this.post('/auth/resend-verification', { email });
  }

  getProfile() {
    return this.get('/auth/profile');
  }

  updateProfile(data) {
    return this.put('/auth/profile', data);
  }

  forgotPassword(email) {
    return this.post('/auth/forgot-password', { email });
  }

  resetPassword(token, password) {
    return this.post('/auth/reset-password', { token, password });
  }

  // Products
  getProducts(params = {}) {
    return this.get('/products', params);
  }

  getProduct(id) {
    return this.get(`/products/${id}`);
  }

  createProduct(formData) {
    return this.request('/products', {
      method: 'POST',
      body: formData,
    });
  }

  bulkCreateProducts(products) {
    return this.post('/products/bulk', { products });
  }

  updateProduct(id, formData) {
    return this.request(`/products/${id}`, {
      method: 'PUT',
      body: formData,
    });
  }

  deleteProduct(id) {
    return this.delete(`/products/${id}`);
  }

  toggleProductStatus(id, data) {
    return this.patch(`/products/${id}/toggle-status`, data);
  }

  bulkToggleProducts(ids, isActive) {
    return this.patch('/products/bulk-status', { ids, isActive });
  }

  bulkDeleteProducts(ids) {
    return this.post('/products/bulk-delete', { ids });
  }

  adjustProductStock(id, data) {
    return this.patch(`/products/${id}/stock`, data);
  }

  exportProductsCsv(params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
    const query = new URLSearchParams(clean).toString();
    return this.downloadFile(`/products/export.csv${query ? `?${query}` : ''}`, 'products.csv');
  }

  getLowStockProducts(threshold = 10) {
    return this.get('/products/low-stock', { threshold });
  }

  getProductByBarcode(code) {
    return this.get(`/products/barcode/${encodeURIComponent(code)}`);
  }

  getBarcodeUrl(id, variant = null) {
    const base = `${this.baseUrl}/products/${encodeURIComponent(id)}/barcode`;
    if (variant?.color && variant?.size) {
      return `${base}?color=${encodeURIComponent(variant.color)}&size=${encodeURIComponent(variant.size)}`;
    }
    return base;
  }

  // Bulk barcode sheet (48/A4 page). Items may carry color+size to print
  // each variant's unique label. Returns the print HTML.
  async printBulkBarcodes(items) {
    const response = await fetch(`${this.baseUrl}/products/barcodes/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...this.getHeaders() },
      body: JSON.stringify({ products: items }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to generate barcodes');
    }
    const html = await response.text();
    if (!html.includes('<svg') || !html.includes('class="sheet"')) {
      throw new Error('Backend returned invalid barcode sheet - please redeploy the backend');
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) throw new Error('Allow pop-ups to print barcodes');
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    return html;
  }

  // Orders
  getMyOrders(params = {}) {
    return this.get('/orders/my-orders', params);
  }

  getOrders(params = {}) {
    return this.get('/orders', params);
  }

  getOrder(id) {
    return this.get(`/orders/${id}`);
  }

  createOrder(orderData) {
    return this.post('/orders', orderData);
  }

  updateOrderStatus(id, status) {
    return this.patch(`/orders/${id}/status`, { status });
  }

  updatePaymentStatus(id, paymentStatus) {
    return this.patch(`/orders/${id}/payment`, { paymentStatus });
  }

  addTrackingNumber(id, trackingNumber) {
    return this.patch(`/orders/${id}/tracking`, { trackingNumber });
  }

  deleteOrder(id) {
    return this.delete(`/orders/${id}`);
  }

  bulkUpdateOrderStatus(ids, status) {
    return this.patch('/orders/bulk-status', { ids, status });
  }

  refundOrder(id, data) {
    return this.post(`/orders/${id}/refund`, data);
  }

  exportOrdersCsv(params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
    const query = new URLSearchParams(clean).toString();
    return this.downloadFile(`/orders/export.csv${query ? `?${query}` : ''}`, 'orders.csv');
  }

  // Offline shop sales (Sell Generator) — creating a sale deducts website
  // stock; deleting (undoing) a sale restores it.
  createSale(data) {
    return this.post('/sales', data);
  }

  getSales(params = {}) {
    return this.get('/sales', params);
  }

  getSale(id) {
    return this.get(`/sales/${id}`);
  }

  deleteSale(id) {
    return this.delete(`/sales/${id}`);
  }

  // Admin notifications (bell + sidebar badges)
  getNotifications(params = {}) {
    return this.get('/notifications', params);
  }

  getNotificationSummary() {
    return this.get('/notifications/summary');
  }

  markNotificationRead(id) {
    return this.patch(`/notifications/${id}/read`);
  }

  markAllNotificationsRead() {
    return this.patch('/notifications/read-all');
  }

  // Audit log
  getAuditLogs(params = {}) {
    return this.get('/audit-logs', params);
  }

  // Customers (admin)
  getCustomers(params = {}) {
    return this.get('/customers', params);
  }

  getCustomer(id) {
    return this.get(`/customers/${id}`);
  }

  setCustomerStatus(id, isActive) {
    return this.patch(`/customers/${id}/status`, { isActive });
  }

  // Coupons
  getCoupons() {
    return this.get('/coupons');
  }

  createCoupon(data) {
    return this.post('/coupons', data);
  }

  updateCoupon(id, data) {
    return this.put(`/coupons/${id}`, data);
  }

  deleteCoupon(id) {
    return this.delete(`/coupons/${id}`);
  }

  toggleCoupon(id) {
    return this.patch(`/coupons/${id}/toggle`);
  }

  validateCoupon(data) {
    return this.post('/coupons/validate', data);
  }

  // Ads Manager (marketing campaigns)
  getCampaigns(params = {}) {
    return this.get('/ads', params);
  }

  getCampaignSummary() {
    return this.get('/ads/summary');
  }

  createCampaign(data) {
    return this.post('/ads', data);
  }

  updateCampaign(id, data) {
    return this.put(`/ads/${id}`, data);
  }

  deleteCampaign(id) {
    return this.delete(`/ads/${id}`);
  }

  setCampaignStatus(id, status) {
    return this.patch(`/ads/${id}/status`, { status });
  }

  postCampaign(id) {
    return this.post(`/ads/${id}/post`);
  }

  // Categories
  getCategories() {
    return this.get('/categories');
  }

  createCategory(formData) {
    return this.request('/categories', {
      method: 'POST',
      body: formData,
    });
  }

  updateCategory(id, formData) {
    return this.request(`/categories/${id}`, {
      method: 'PUT',
      body: formData,
    });
  }

  deleteCategory(id) {
    return this.delete(`/categories/${id}`);
  }

  // Banners
  getBanners(params = {}) {
    return this.get('/banners', params);
  }

  createBanner(formData) {
    return this.request('/banners', {
      method: 'POST',
      body: formData,
    });
  }

  updateBanner(id, formData) {
    return this.request(`/banners/${id}`, {
      method: 'PUT',
      body: formData,
    });
  }

  deleteBanner(id) {
    return this.delete(`/banners/${id}`);
  }

  toggleBannerStatus(id) {
    return this.patch(`/banners/${id}/toggle-status`);
  }

  // Brands
  getBrands(params = {}) {
    return this.get('/brands', params);
  }

  getBrand(id) {
    return this.get(`/brands/${id}`);
  }

  createBrand(formData) {
    return this.request('/brands', {
      method: 'POST',
      body: formData,
    });
  }

  updateBrand(id, formData) {
    return this.request(`/brands/${id}`, {
      method: 'PUT',
      body: formData,
    });
  }

  deleteBrand(id) {
    return this.delete(`/brands/${id}`);
  }

  toggleBrandStatus(id) {
    return this.patch(`/brands/${id}/toggle`);
  }

  // Dashboard
  getDashboardStats(params = {}) {
    return this.get('/dashboard', params);
  }

  // Chat
  getMyChat() {
    return this.get('/chat/mine');
  }

  createChat(subject, message) {
    return this.post('/chat', { subject, message });
  }

  getAllChats(params = {}) {
    return this.get('/chat', params);
  }

  getChat(id) {
    return this.get(`/chat/${id}`);
  }

  adminReply(id, message) {
    return this.post(`/chat/${id}/reply`, { message });
  }

  closeChat(id) {
    return this.patch(`/chat/${id}/close`);
  }

  reopenChat(id) {
    return this.patch(`/chat/${id}/reopen`);
  }

  // Auth - Register
  register(data) {
    return this.post('/auth/register', data);
  }

  // Auth - Social login (Google/Facebook id_token or access_token)
  socialLogin(provider, token) {
    return this.post('/auth/social', { provider, token });
  }

  // Site Settings
  getSettings() {
    return this.get('/settings');
  }

  updateSettings(data) {
    return this.put('/settings', data);
  }

  testSocialPost(data) {
    return this.post('/settings/test-social-post', data);
  }

  testEmail(data) {
    return this.post('/settings/test-email', data);
  }
}

const api = new ApiClient();
export default api;
