'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '../../../lib/api';
import { primaryImageOf, availableStockForColor, availableStockForVariant, colorSizeVariants, productVariants } from '../../../lib/image';
import { printBarcodeLabel } from '../../../lib/barcode';
import { SkeletonRows } from '../../../components/admin/Skeleton';
import { 
  Search, Filter, ChevronLeft, ChevronRight, 
  AlertTriangle, TrendingUp, TrendingDown, 
  Minus, Plus, Package, Download,
  RefreshCw, Eye, MoreVertical,
  Loader2, BarChart2, Printer, X, History
} from 'lucide-react';

const initialParam = (key, fallback = '') => {
  if (typeof window === 'undefined') return fallback;
  return new URLSearchParams(window.location.search).get(key) || fallback;
};
import toast from 'react-hot-toast';

const UPLOAD_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api').replace(/\/api\/?$/, '');

export default function AdminInventoryPage() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => initialParam('search'));
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [sortBy, setSortBy] = useState('stock');
  const [sortOrder, setSortOrder] = useState('asc');
  const [stockFilter, setStockFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [showBulkPrint, setShowBulkPrint] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState({});
  const [bulkPrintLoading, setBulkPrintLoading] = useState(false);
  const [historyProduct, setHistoryProduct] = useState(null);
  const [historyLogs, setHistoryLogs] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const CATEGORIES = ['men', 'women', 'dresses', 'fragrances', 'backpacks', 'new', 'popular', 'sale', 'featured'];

  useEffect(() => {
    loadInventory();
  }, [page, search, sortBy, sortOrder, stockFilter, categoryFilter]);

  // Keep search in the URL (dashboard/global-search deep links ?search=<sku>).
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    const qs = params.toString();
    router.replace(`/admin/inventory${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [search, router]);

  const loadInventory = async () => {
    try {
      setLoading(true);
      const params = { 
        page, 
        limit: 50, 
        isActive: null,
        sort: sortBy,
        order: sortOrder
      };
      if (search) params.search = search;
      if (categoryFilter) params.category = categoryFilter;
      
      const data = await api.getProducts(params);
      let filteredProducts = data.products;

      if (stockFilter === 'low') {
        filteredProducts = filteredProducts.filter(p => p.stock <= 10 && p.stock > 0);
      } else if (stockFilter === 'out') {
        filteredProducts = filteredProducts.filter(p => p.stock <= 0);
      } else if (stockFilter === 'high') {
        filteredProducts = filteredProducts.filter(p => p.stock > 100);
      }

      setProducts(filteredProducts);
      setTotalPages(data.pagination.pages);
      setTotal(data.pagination.total);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const getStockStatus = (stock) => {
    if (stock <= 0) return { label: 'Out of Stock', class: 'bg-red-500/20 text-red-400', icon: <AlertTriangle className="w-3 h-3" /> };
    if (stock <= 5) return { label: 'Critical', class: 'bg-red-500/20 text-red-400', icon: <AlertTriangle className="w-3 h-3" /> };
    if (stock <= 10) return { label: 'Low Stock', class: 'bg-yellow-500/20 text-yellow-400', icon: <TrendingDown className="w-3 h-3" /> };
    if (stock <= 20) return { label: 'Medium', class: 'bg-blue-500/20 text-blue-400', icon: <Package className="w-3 h-3" /> };
    return { label: 'In Stock', class: 'bg-green-500/20 text-green-400', icon: <TrendingUp className="w-3 h-3" /> };
  };

  const getCategoryBadge = (cat) => {
    const styles = {
      men: 'bg-indigo-500/20 text-indigo-400',
      women: 'bg-pink-500/20 text-pink-400',
      dresses: 'bg-rose-500/20 text-rose-400',
      fragrances: 'bg-amber-500/20 text-amber-400',
      backpacks: 'bg-teal-500/20 text-teal-400',
      new: 'bg-green-500/20 text-green-400',
      popular: 'bg-blue-500/20 text-blue-400',
      sale: 'bg-red-500/20 text-red-400',
      featured: 'bg-purple-500/20 text-purple-400',
    };
    return styles[cat] || 'bg-neutral-500/20 text-neutral-400';
  };

  // Variant-aware stock adjust: pass color (+ size) to hit that exact
  // colour / colour x size inventory item; omit both for the product total.
  const adjustStock = async (product, change, color = null, size = null) => {
    try {
      const payload = { delta: change, reason: 'Inventory quick adjust' };
      if (color) payload.color = color;
      if (size) payload.size = size;
      const updated = await api.adjustProductStock(product._id, payload);
      const label = size
        ? `${color} / ${size}: ${availableStockForVariant(updated, color, size)}`
        : color
          ? `${color}: ${availableStockForColor(updated, color)}`
          : `${updated.stock}`;
      toast.success(`Stock updated to ${label}`);
      loadInventory();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openHistory = async (product) => {
    setHistoryProduct(product);
    setHistoryLogs([]);
    try {
      setHistoryLoading(true);
      const data = await api.getAuditLogs({ entityType: 'product', entityId: product._id, limit: 20 });
      setHistoryLogs(data.logs || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleBulkStockUpdate = async (updates) => {
    try {
      const results = await Promise.allSettled(
        updates.map(({ id, stock }) => api.adjustProductStock(id, { stock, reason: 'Bulk stock update' }))
      );
      const ok = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - ok;
      toast.success(`Bulk stock update completed (${ok} updated${failed ? `, ${failed} failed` : ''})`);
      loadInventory();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const exportInventory = async () => {
    try {
      await api.exportProductsCsv({
        search: search || undefined,
        category: categoryFilter || undefined,
      });
      toast.success('Inventory CSV downloaded');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const toggleProductSelection = (productId) => {
    setSelectedProducts(prev => {
      const next = { ...prev };
      if (next[productId]) delete next[productId];
      else next[productId] = 1;
      return next;
    });
  };

  const updateProductQuantity = (productId, quantity) => {
    const qty = Math.max(1, Math.min(parseInt(quantity) || 1, 100));
    setSelectedProducts(prev => ({ ...prev, [productId]: qty }));
  };

  const handleBulkPrint = async () => {
    // Selection keys are either a product id (old behaviour) or a variant
    // key `${productId}|${color}|${size}` when a variant row was ticked —
    // each variant prints its own unique barcode.
    const items = Object.entries(selectedProducts).flatMap(([key, quantity]) => {
      const [id, color, size] = key.split('|');
      const product = products.find(p => p._id === id);
      if (!product) return [];
      return [{ id, sku: product.sku, name: product.name, price: product.price, quantity, color: color || undefined, size: size || undefined }];
    });
    if (items.length === 0) {
      toast.error('No products selected');
      return;
    }
    setBulkPrintLoading(true);
    try {
      await api.printBulkBarcodes(items);
      setShowBulkPrint(false);
      setSelectedProducts({});
      toast.success('Bulk barcodes generated');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBulkPrintLoading(false);
    }
  };

  const stats = {
    totalProducts: products.length,
    outOfStock: products.filter(p => p.stock <= 0).length,
    lowStock: products.filter(p => p.stock > 0 && p.stock <= 10).length,
    totalValue: products.reduce((sum, p) => sum + (p.price * p.stock), 0),
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Inventory Management</h1>
          <p className="text-neutral-400 text-sm mt-1">Track stock levels and manage inventory</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => { setRefreshing(true); loadInventory(); }}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white font-medium rounded-xl transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={exportInventory}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white font-medium rounded-xl transition-colors"
          >
            <Download className="w-5 h-5" />
            Export CSV
          </button>
          <button
            onClick={() => setShowBulkPrint(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white font-medium rounded-xl transition-colors"
          >
            <Printer className="w-5 h-5" />
            Bulk Print Barcodes
            {Object.keys(selectedProducts).length > 0 && (
              <span className="ml-1 px-2 py-0.5 bg-primary-500 text-white text-xs rounded-full">
                {Object.keys(selectedProducts).length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-neutral-400 text-sm">Total Products</p>
              <p className="text-3xl font-bold text-white mt-1">{stats.totalProducts}</p>
            </div>
            <div className="w-12 h-12 bg-blue-500/20 rounded-xl flex items-center justify-center">
              <Package className="w-6 h-6 text-blue-400" />
            </div>
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-neutral-400 text-sm">Out of Stock</p>
              <p className="text-3xl font-bold text-red-400 mt-1">{stats.outOfStock}</p>
            </div>
            <div className="w-12 h-12 bg-red-500/20 rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-red-400" />
            </div>
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-neutral-400 text-sm">Low Stock (≤10)</p>
              <p className="text-3xl font-bold text-yellow-400 mt-1">{stats.lowStock}</p>
            </div>
            <div className="w-12 h-12 bg-yellow-500/20 rounded-xl flex items-center justify-center">
              <TrendingDown className="w-6 h-6 text-yellow-400" />
            </div>
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-neutral-400 text-sm">Total Inventory Value</p>
              <p className="text-3xl font-bold text-green-400 mt-1">৳{stats.totalValue.toLocaleString()}</p>
            </div>
            <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center">
              <BarChart2 className="w-6 h-6 text-green-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500" />
            <input
              type="text"
              placeholder="Search products by name, SKU..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="w-full pl-12 pr-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <select
            value={stockFilter}
            onChange={(e) => { setStockFilter(e.target.value); setPage(1); }}
            className="px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          >
            <option value="all">All Stock Levels</option>
            <option value="out">Out of Stock</option>
            <option value="low">Low Stock (≤10)</option>
            <option value="high">High Stock (&gt;100)</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
            className="px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map(cat => (
              <option key={cat} value={cat}>{cat.charAt(0).toUpperCase() + cat.slice(1)}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Product</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">SKU</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Category</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400 cursor-pointer hover:text-white"
                    onClick={() => handleSort('stock')}>
                  Stock
                  {sortBy === 'stock' && (sortOrder === 'asc' ? <ChevronUp className="w-4 h-4 inline" /> : <ChevronDown className="w-4 h-4 inline" />)}
                </th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Status</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400 cursor-pointer hover:text-white"
                    onClick={() => handleSort('price')}>
                  Price
                  {sortBy === 'price' && (sortOrder === 'asc' ? <ChevronUp className="w-4 h-4 inline" /> : <ChevronDown className="w-4 h-4 inline" />)}
                </th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Active</th>
                <th className="text-right px-6 py-4 text-sm font-medium text-neutral-400">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-6">
                    <SkeletonRows rows={6} />
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-neutral-500">
                    <Package className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>No products found</p>
                  </td>
                </tr>
              ) : (
                products.map((product) => {
                  const status = getStockStatus(product.stock);
                  return (
                    <tr key={product._id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 bg-neutral-800 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden">
                            {primaryImageOf(product) ? (
                              <img src={primaryImageOf(product).startsWith('http') ? primaryImageOf(product) : `${UPLOAD_URL}${primaryImageOf(product)}`} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-lg font-bold text-neutral-500">{product.name?.charAt(0) || 'R'}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-white font-medium truncate">{product.name}</p>
                            <p className="text-neutral-500 text-sm truncate">{product.material}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-neutral-300 font-mono text-sm">{product.sku || '—'}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium w-fit ${getCategoryBadge(product.category)}`}>
                          {product.category}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-3">
                            <span className={`font-mono font-bold text-lg ${product.stock <= 0 ? 'text-red-400' : product.stock <= 10 ? 'text-yellow-400' : 'text-white'}`}>
                              {product.stock}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => adjustStock(product, -1)}
                                disabled={product.stock <= 0}
                                className="p-1.5 text-neutral-400 hover:text-red-400 hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Decrease stock"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => adjustStock(product, 1)}
                                className="p-1.5 text-neutral-400 hover:text-green-400 hover:bg-neutral-800 rounded-lg transition-colors"
                                title="Increase stock"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          {/* Every colour x size variant is its own inventory
                              item: own stock + own barcode, adjustable here. */}
                          {productVariants(product).length > 0 && (
                            <div className="flex flex-col gap-1.5 min-w-[220px]">
                              {productVariants(product).map((v, vi) => {
                                const vStock = v.stock;
                                const vLabel = [v.color, v.size].filter(Boolean).join(' / ') || 'Default';
                                const variantKey = `${product._id}|${v.color}|${v.size}`;
                                const vSelected = !!selectedProducts[variantKey];
                                return (
                                  <div key={`${vLabel}-${vi}`} className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs ${vSelected ? 'bg-primary-500/10 border-primary-500/50' : 'bg-neutral-800/70 border-neutral-700'}`}>
                                    <input
                                      type="checkbox"
                                      checked={vSelected}
                                      onChange={() => toggleProductSelection(variantKey)}
                                      className="w-3.5 h-3.5 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500 cursor-pointer flex-shrink-0"
                                      title="Select this variant for bulk barcode printing"
                                    />
                                    <span
                                      className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 text-[10px] font-semibold whitespace-nowrap"
                                      title={v.color ? `${v.color}${v.size ? ` / ${v.size}` : ''}` : 'No colour/size'}
                                    >
                                      {vLabel}
                                    </span>
                                    <span className="font-mono text-[10px] text-neutral-500 truncate max-w-[130px]" title={v.barcode}>{v.barcode}</span>
                                    <span className={`font-bold ml-auto ${vStock === 0 ? 'text-red-400' : vStock <= 10 ? 'text-yellow-400' : 'text-white'}`}>{vStock}</span>
                                    <button type="button" onClick={() => adjustStock(product, -1, v.color || null, v.size || null)} disabled={vStock <= 0} className="p-0.5 text-neutral-400 hover:text-red-400 disabled:opacity-30" title={`Decrease ${vLabel} stock`}><Minus size={12} /></button>
                                    <button type="button" onClick={() => adjustStock(product, 1, v.color || null, v.size || null)} className="p-0.5 text-neutral-400 hover:text-green-400" title={`Increase ${vLabel} stock`}><Plus size={12} /></button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!printBarcodeLabel(product, v.color && v.size ? { color: v.color, size: v.size } : null)) toast.error('Allow pop-ups to print a barcode label');
                                      }}
                                      className="p-0.5 text-neutral-400 hover:text-blue-400"
                                      title={`Print barcode for ${vLabel}`}
                                    >
                                      <Printer size={12} />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${status.class}`}>
                          {status.icon}
                          {status.label}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-white font-medium">৳{product.price}</p>
                        {product.originalPrice && (
                          <p className="text-neutral-500 text-sm line-through">৳{product.originalPrice}</p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={product.isActive ? 'text-green-400' : 'text-neutral-600'}>
                          {product.isActive ? '● Active' : '○ Inactive'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!printBarcodeLabel(product)) toast.error('Allow pop-ups to print a barcode label');
                            }}
                            className="p-2 text-neutral-400 hover:text-blue-400 hover:bg-neutral-800 rounded-lg transition-colors"
                            title="Print barcode label"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v12M4 4h12M4 4l4 4" />
                              <rect x="8" y="8" width="12" height="12" stroke="currentColor" strokeWidth={2} />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={() => openHistory(product)}
                            className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                            title="Stock history"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => window.location.href = `/admin/products?edit=${product._id}`}
                            className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                            title="Edit Product"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-neutral-800">
            <p className="text-sm text-neutral-400">
              Page {page} of {totalPages} · {total} total products
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 text-neutral-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-2 text-neutral-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Print Barcodes Modal */}
      {showBulkPrint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => { setShowBulkPrint(false); setSelectedProducts({}); }} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-2xl p-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-white">Bulk Print Barcodes</h2>
              <button onClick={() => { setShowBulkPrint(false); setSelectedProducts({}); }} className="text-neutral-400 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <p className="text-sm text-neutral-400 mb-4">
              Tick products and set quantities. 48 barcodes with price per A4 page (12 rows × 4 columns).
            </p>
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {products.map((product) => {
                const selected = !!selectedProducts[product._id];
                return (
                  <div key={product._id} className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${selected ? 'bg-neutral-800 border-primary-500/60' : 'bg-neutral-800/50 border-neutral-700'}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleProductSelection(product._id)}
                        className="w-4 h-4 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500 cursor-pointer flex-shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-white font-medium truncate">{product.name}</p>
                        <p className="text-neutral-500 text-xs font-mono">{product.sku || '—'} · ৳{Number(product.price || 0).toLocaleString('en-BD')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <label className="text-neutral-300 text-sm w-20">Quantity:</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        disabled={!selected}
                        value={selectedProducts[product._id] || 1}
                        onChange={(e) => updateProductQuantity(product._id, e.target.value)}
                        className="w-20 px-3 py-2 bg-neutral-700 border border-neutral-600 rounded-lg text-white text-center focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-40"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            {products.length === 0 && (
              <div className="text-center py-8 text-neutral-500">
                <Package className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No products found</p>
              </div>
            )}
            <div className="flex items-center justify-between mt-6 pt-4 border-t border-neutral-800">
              <div className="text-sm text-neutral-400">
                {Object.keys(selectedProducts).length} product(s) selected, {Object.values(selectedProducts).reduce((a, b) => a + b, 0)} total barcode(s)
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => { setShowBulkPrint(false); setSelectedProducts({}); }}
                  className="px-6 py-2.5 text-neutral-400 hover:text-white font-medium rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleBulkPrint}
                  disabled={bulkPrintLoading || Object.keys(selectedProducts).length === 0}
                  className="px-6 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors disabled:opacity-50"
                >
                  {bulkPrintLoading ? 'Generating...' : 'Generate & Print'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stock history drawer */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setHistoryProduct(null)} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto p-6">
            <div className="flex items-start justify-between mb-1">
              <h2 className="text-lg font-bold text-white">Stock history</h2>
              <button type="button" onClick={() => setHistoryProduct(null)} className="text-neutral-400 hover:text-white" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-neutral-400 text-sm mb-4">
              {historyProduct.name} <span className="font-mono text-xs">{historyProduct.sku || ''}</span>
            </p>
            {historyLoading ? (
              <SkeletonRows rows={4} />
            ) : historyLogs.length === 0 ? (
              <p className="text-neutral-500 text-sm py-6 text-center">No recorded changes yet. Future stock edits will appear here.</p>
            ) : (
              <div className="space-y-3">
                {historyLogs.map((log) => (
                  <div key={log._id} className="p-3 rounded-xl bg-neutral-800/60 border border-neutral-700/60">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{log.action}</p>
                      <span className="text-[11px] text-neutral-500">{new Date(log.createdAt).toLocaleString('en-BD')}</span>
                    </div>
                    <p className="text-xs text-neutral-400 mt-0.5">by {log.actorName || 'System'}</p>
                    {log.changes && Object.keys(log.changes).length > 0 && (
                      <p className="text-xs text-neutral-400 font-mono mt-1 break-words">
                        {Object.entries(log.changes)
                          .slice(0, 4)
                          .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Helper icons for sort direction
function ChevronUp({ className }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>;
}

function ChevronDown({ className }) {
  return <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>;
}
