'use client';

import React, { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { printBarcodeLabel } from '../../../lib/barcode';
import { 
  Search, Filter, ChevronLeft, ChevronRight, 
  AlertTriangle, TrendingUp, TrendingDown, 
  Minus, Plus, Package, Download,
  RefreshCw, Eye, MoreVertical,
  Loader2, BarChart2
} from 'lucide-react';
import toast from 'react-hot-toast';

const UPLOAD_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api').replace(/\/api\/?$/, '');

export default function AdminInventoryPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [sortBy, setSortBy] = useState('stock');
  const [sortOrder, setSortOrder] = useState('asc');
  const [stockFilter, setStockFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const CATEGORIES = ['men', 'women', 'dresses', 'fragrances', 'backpacks', 'new', 'popular', 'sale', 'featured'];

  useEffect(() => {
    loadInventory();
  }, [page, search, sortBy, sortOrder, stockFilter, categoryFilter]);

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

  const adjustStock = async (product, change) => {
    try {
      const newStock = Math.max(0, product.stock + change);
      const formData = new FormData();
      formData.append('stock', newStock.toString());
      formData.append('isActive', product.isActive.toString());
      
      await api.updateProduct(product._id, formData);
      toast.success(`Stock updated to ${newStock}`);
      loadInventory();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleBulkStockUpdate = async (updates) => {
    try {
      const promises = updates.map(({ id, stock }) => {
        const formData = new FormData();
        formData.append('stock', stock.toString());
        return api.updateProduct(id, formData);
      });
      await Promise.all(promises);
      toast.success('Bulk stock update completed');
      loadInventory();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const exportInventory = () => {
    const headers = ['SKU', 'Product Name', 'Category', 'Stock', 'Status', 'Price', 'Active'];
    const rows = products.map(p => [
      p.sku || '',
      p.name,
      p.category,
      p.stock,
      getStockStatus(p.stock).label,
      p.price,
      p.isActive ? 'Yes' : 'No'
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.map(v => `"${v}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventory-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <div className="flex justify-center">
                      <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
                    </div>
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
                            {product.images && product.images[0] ? (
                              <img src={product.images[0].startsWith('http') ? product.images[0] : `${UPLOAD_URL}${product.images[0]}`} alt="" className="w-full h-full object-cover" />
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
