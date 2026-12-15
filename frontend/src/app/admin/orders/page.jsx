'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import api from '../../../lib/api';
import {
  Eye, Truck, X, Package, Clock, CheckCircle, XCircle, AlertCircle, Printer, Download, RotateCcw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import PageHeader from '../../../components/admin/PageHeader';
import SearchInput from '../../../components/admin/SearchInput';
import AdminPagination from '../../../components/admin/AdminPagination';
import { SkeletonRows } from '../../../components/admin/Skeleton';
import EmptyState from '../../../components/admin/EmptyState';
import StatusBadge from '../../../components/admin/StatusBadge';
import { useConfirm } from '../../../components/admin/ConfirmDialog';

const STATUS_CONFIG = {
  pending: { color: 'bg-yellow-500/20 text-yellow-400', icon: Clock, label: 'Pending' },
  confirmed: { color: 'bg-blue-500/20 text-blue-400', icon: CheckCircle, label: 'Confirmed' },
  processing: { color: 'bg-purple-500/20 text-purple-400', icon: Package, label: 'Processing' },
  shipped: { color: 'bg-cyan-500/20 text-cyan-400', icon: Truck, label: 'Shipped' },
  delivered: { color: 'bg-green-500/20 text-green-400', icon: CheckCircle, label: 'Delivered' },
  cancelled: { color: 'bg-red-500/20 text-red-400', icon: XCircle, label: 'Cancelled' },
  refunded: { color: 'bg-neutral-500/20 text-neutral-400', icon: AlertCircle, label: 'Refunded' },
};

const PAYMENT_CONFIG = {
  pending: 'bg-yellow-500/20 text-yellow-400',
  paid: 'bg-green-500/20 text-green-400',
  failed: 'bg-red-500/20 text-red-400',
  refunded: 'bg-neutral-500/20 text-neutral-400',
};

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

const imgUrlOf = (item) => {
  const img = item.image || item.images?.[0] || item.productDetails?.images?.[0] || item.product?.images?.[0];
  return img ? (img.startsWith('http') ? img : (process.env.NEXT_PUBLIC_API_URL || 'https://api.savant.com/api').replace('/api', '') + (img.startsWith('/') ? img : `/${img}`)) : null;
};

const escapeHtml = (v) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function printInvoice(order) {
  const a = order.shippingAddress || {};
  const rows = (order.items || [])
    .map((item) => {
      const variant = [item.selectedSize || item.size, item.selectedColor || item.color].filter(Boolean).join(' / ');
      return `<tr><td>${escapeHtml(item.name || 'Item')}${variant ? `<div style="color:#777;font-size:11px;">${escapeHtml(variant)}</div>` : ''}</td><td style="text-align:center">${escapeHtml(item.quantity)}</td><td style="text-align:right">${escapeHtml(Number(item.price || 0).toFixed(2))}</td><td style="text-align:right">${escapeHtml(((Number(item.price) || 0) * (Number(item.quantity) || 0)).toFixed(2))}</td></tr>`;
    })
    .join('');
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Invoice ${escapeHtml(order.orderNumber || '')}</title>
<style>
  body { font-family: Arial, sans-serif; color: #111; margin: 24px; }
  .wrap { max-width: 640px; margin: 0 auto; }
  h1 { text-align: center; font-size: 22px; margin: 0; letter-spacing: 2px; }
  .sub { text-align: center; color: #555; font-size: 12px; margin-top: 4px; }
  hr { border: none; border-top: 1px dashed #999; margin: 14px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 5px 4px; }
  .total { font-size: 16px; font-weight: 700; }
  .meta { font-size: 13px; color: #333; line-height: 1.6; }
  .thanks { text-align: center; font-size: 12px; margin-top: 18px; color: #555; }
</style></head><body><div class="wrap">
  <h1>SAVANT</h1>
  <div class="sub">Premium Leather Goods · Bangladesh</div>
  <hr>
  <div class="meta">
    <div><strong>Invoice:</strong> ${escapeHtml(order.orderNumber || '')}</div>
    <div><strong>Date:</strong> ${escapeHtml(new Date(order.createdAt).toLocaleString('en-BD'))}</div>
    <div><strong>Customer:</strong> ${escapeHtml(`${a.firstName || ''} ${a.lastName || ''}`.trim())} · ${escapeHtml(a.phone || '')}</div>
    <div><strong>Deliver to:</strong> ${escapeHtml(`${a.address || ''}, ${a.city || ''} ${a.zipCode || ''}`.trim())}</div>
    <div><strong>Payment:</strong> ${escapeHtml(order.paymentMethod || '')} (${escapeHtml(order.paymentStatus || '')})</div>
    ${order.trackingNumber ? `<div><strong>Tracking:</strong> ${escapeHtml(order.trackingNumber)}</div>` : ''}
  </div>
  <hr>
  <table><thead><tr><th style="text-align:left">Item</th><th>Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Amount</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <hr>
  <table>
    <tr><td>Subtotal</td><td style="text-align:right">${escapeHtml(Number(order.subtotal || 0).toFixed(2))}</td></tr>
    <tr><td>Shipping</td><td style="text-align:right">${Number(order.shippingCost || 0) === 0 ? 'Free' : escapeHtml(Number(order.shippingCost || 0).toFixed(2))}</td></tr>
    <tr><td>Tax</td><td style="text-align:right">${escapeHtml(Number(order.tax || 0).toFixed(2))}</td></tr>
    <tr class="total"><td>Total (BDT)</td><td style="text-align:right">${escapeHtml(Number(order.total || 0).toFixed(2))}</td></tr>
  </table>
  <div class="thanks">Thank you for shopping at SAVANT</div>
</div>
<script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 500); });</script>
</body></html>`;
  const win = window.open('', '_blank');
  if (!win) {
    toast.error('Allow pop-ups to print the invoice');
    return;
  }
  win.document.write(html);
  win.document.close();
  win.focus();
}

const initialParam = (key, fallback = '') => {
  if (typeof window === 'undefined') return fallback;
  return new URLSearchParams(window.location.search).get(key) || fallback;
};

export default function AdminOrdersPage() {
  const router = useRouter();
  const confirm = useConfirm();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => initialParam('search'));
  const [statusFilter, setStatusFilter] = useState(() => initialParam('status'));
  const [paymentFilter, setPaymentFilter] = useState(() => initialParam('paymentStatus'));
  const [page, setPage] = useState(() => Math.max(1, parseInt(initialParam('page', '1'), 10) || 1));
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showDetail, setShowDetail] = useState(false);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [showTracking, setShowTracking] = useState(false);
  const [trackingOrderId, setTrackingOrderId] = useState(null);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState('confirmed');
  const [bulkApplying, setBulkApplying] = useState(false);

  const [showRefund, setShowRefund] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [refundRestock, setRefundRestock] = useState(true);
  const [refundSubmitting, setRefundSubmitting] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      const params = { page, limit: 15 };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (paymentFilter) params.paymentStatus = paymentFilter;
      const data = await api.getOrders(params);
      setOrders(data.orders || []);
      setTotalPages(data.pagination?.pages || 1);
      setTotal(data.pagination?.total || 0);
      setSelectedIds([]);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, paymentFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // Keep filters in the URL (shareable links, back-button friendly).
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (statusFilter) params.set('status', statusFilter);
    if (paymentFilter) params.set('paymentStatus', paymentFilter);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    router.replace(`/admin/orders${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [search, statusFilter, paymentFilter, page, router]);

  // Deep link: /admin/orders?open=<id> (dashboard/global search)
  useEffect(() => {
    const openId = initialParam('open');
    if (!openId) return;
    api.getOrder(openId)
      .then((full) => {
        setSelectedOrder(full);
        setShowDetail(true);
      })
      .catch(() => {});
  }, []);

  const openDetail = async (order) => {
    try {
      const full = await api.getOrder(order._id);
      setSelectedOrder(full);
      setShowDetail(true);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const refreshSelected = async (orderId) => {
    if (selectedOrder?._id === orderId) {
      try {
        setSelectedOrder(await api.getOrder(orderId));
      } catch {}
    }
  };

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      await api.updateOrderStatus(orderId, newStatus);
      toast.success('Order status updated');
      loadOrders();
      refreshSelected(orderId);
    } catch (error) {
      toast.error(error.message);
      loadOrders();
    }
  };

  const handlePaymentStatus = async (orderId, paymentStatus) => {
    try {
      await api.updatePaymentStatus(orderId, paymentStatus);
      toast.success('Payment status updated');
      loadOrders();
      refreshSelected(orderId);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const openTracking = (orderId) => {
    setTrackingOrderId(orderId);
    setTrackingNumber('');
    setShowTracking(true);
  };

  const handleAddTracking = async () => {
    try {
      await api.addTrackingNumber(trackingOrderId, trackingNumber);
      toast.success('Tracking number added');
      setShowTracking(false);
      loadOrders();
      refreshSelected(trackingOrderId);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleDelete = async (order) => {
    const ok = await confirm({
      title: `Delete order ${order.orderNumber}?`,
      message: 'This permanently deletes the order record. This cannot be undone.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteOrder(order._id);
      toast.success('Order deleted');
      setShowDetail(false);
      loadOrders();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleRefund = async () => {
    if (!selectedOrder) return;
    try {
      setRefundSubmitting(true);
      await api.refundOrder(selectedOrder._id, { reason: refundReason.trim(), restock: refundRestock });
      toast.success(`Order ${selectedOrder.orderNumber} refunded`);
      setShowRefund(false);
      setRefundReason('');
      setRefundRestock(true);
      loadOrders();
      refreshSelected(selectedOrder._id);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRefundSubmitting(false);
    }
  };

  const toggleSelect = (id) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleSelectAll = () => {
    const ids = orders.map((o) => o._id);
    setSelectedIds((prev) => (prev.length === ids.length && ids.every((id) => prev.includes(id)) ? [] : ids));
  };

  const applyBulkStatus = async () => {
    if (selectedIds.length === 0) return;
    try {
      setBulkApplying(true);
      const result = await api.bulkUpdateOrderStatus(selectedIds, bulkStatus);
      const skipped = result.skipped?.length || 0;
      toast.success(`${result.updated?.length || 0} order(s) moved to ${bulkStatus}${skipped ? ` · ${skipped} skipped (invalid move or missing)` : ''}`);
      setSelectedIds([]);
      loadOrders();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBulkApplying(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      await api.exportOrdersCsv({
        search: search || undefined,
        status: statusFilter || undefined,
        paymentStatus: paymentFilter || undefined,
      });
      toast.success('Orders CSV downloaded');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const statusOptionsFor = (order) => {
    const allowed = TRANSITIONS[order.status] || [];
    return [order.status, ...allowed.filter((s) => s !== order.status)];
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        subtitle={`${total} total orders`}
        actions={(
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold rounded-xl border border-neutral-700 transition-all"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        )}
      />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <SearchInput
          className="flex-1"
          placeholder="Search by order #, name, email, or phone..."
          value={search}
          onChange={(v) => { setSearch(v); setPage(1); }}
        />
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-4 py-3 bg-neutral-900 border border-neutral-800 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="">All Statuses</option>
          {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
            <option key={key} value={key}>{cfg.label}</option>
          ))}
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => { setPaymentFilter(e.target.value); setPage(1); }}
          className="px-4 py-3 bg-neutral-900 border border-neutral-800 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
        >
          <option value="">All Payments</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>

      {/* Bulk actions bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 bg-primary-500/10 border border-primary-500/30 rounded-2xl px-5 py-3.5">
          <p className="text-sm font-semibold text-white">
            {selectedIds.length} selected
          </p>
          <select
            value={bulkStatus}
            onChange={(e) => setBulkStatus(e.target.value)}
            className="px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            {Object.entries(STATUS_CONFIG)
              .filter(([key]) => key !== 'refunded')
              .map(([key, cfg]) => (
                <option key={key} value={key}>{cfg.label}</option>
              ))}
          </select>
          <button
            type="button"
            onClick={applyBulkStatus}
            disabled={bulkApplying}
            className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white text-sm font-bold rounded-lg transition-colors disabled:opacity-50"
          >
            {bulkApplying ? 'Applying…' : 'Apply status'}
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white text-sm font-medium rounded-lg transition-colors"
          >
            Clear
          </button>
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="px-4 py-4 w-10">
                  <input
                    type="checkbox"
                    checked={orders.length > 0 && selectedIds.length === orders.length}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 accent-[#7B1E3B]"
                    aria-label="Select all orders on this page"
                  />
                </th>
                <th className="text-left px-4 py-4 text-sm font-medium text-neutral-400">Order</th>
                <th className="text-left px-4 py-4 text-sm font-medium text-neutral-400">Customer</th>
                <th className="text-left px-4 py-4 text-sm font-medium text-neutral-400">Items</th>
                <th className="text-left px-4 py-4 text-sm font-medium text-neutral-400">Total</th>
                <th className="text-left px-4 py-4 text-sm font-medium text-neutral-400">Status</th>
                <th className="text-left px-4 py-4 text-sm font-medium text-neutral-400">Payment</th>
                <th className="text-left px-4 py-4 text-sm font-medium text-neutral-400">Date</th>
                <th className="text-right px-4 py-4 text-sm font-medium text-neutral-400">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-6">
                    <SkeletonRows rows={6} />
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      icon={Package}
                      title="No orders found"
                      message="Try a different search or clear the filters."
                      action={(
                        <button
                          type="button"
                          onClick={() => { setSearch(''); setStatusFilter(''); setPaymentFilter(''); setPage(1); }}
                          className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white text-sm font-medium rounded-lg transition-colors"
                        >
                          Clear filters
                        </button>
                      )}
                    />
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const statusCfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
                  return (
                    <tr key={order._id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                      <td className="px-4 py-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(order._id)}
                          onChange={() => toggleSelect(order._id)}
                          className="w-4 h-4 accent-[#7B1E3B]"
                          aria-label={`Select order ${order.orderNumber}`}
                        />
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-white font-mono text-sm">{order.orderNumber}</span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="max-w-[240px]">
                          <p className="text-white text-sm">{order.shippingAddress?.firstName} {order.shippingAddress?.lastName}</p>
                          <p className="text-neutral-500 text-xs truncate">{order.shippingAddress?.email}</p>
                          {order.shippingAddress?.phone && (
                            <a href={`tel:${String(order.shippingAddress.phone).replace(/[^\d+]/g, '')}`} className="text-neutral-400 hover:text-primary-400 text-xs transition-colors">
                              {order.shippingAddress.phone}
                            </a>
                          )}
                          {(order.shippingAddress?.address || order.shippingAddress?.city) && (
                            <p className="text-neutral-500 text-xs line-clamp-2 mt-0.5" title={[order.shippingAddress?.address, order.shippingAddress?.city, order.shippingAddress?.zipCode].filter(Boolean).join(', ')}>
                              {[order.shippingAddress?.address, order.shippingAddress?.city, order.shippingAddress?.zipCode].filter(Boolean).join(', ')}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col gap-2 max-w-xs">
                          {order.items?.map((item, idx) => {
                            const imgUrl = imgUrlOf(item);
                            const sku = item.sku || item.productDetails?.sku || item.product?.sku;
                            const size = item.selectedSize || item.size;
                            return (
                              <div key={idx} className="flex items-center gap-2.5">
                                <div className="w-9 h-9 bg-neutral-800 border border-neutral-700 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0">
                                  {imgUrl ? (
                                    <img src={imgUrl} alt={item.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="text-xs font-bold text-neutral-500">{item.name?.charAt(0) || 'P'}</span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-white text-xs truncate max-w-[130px]">{item.name || 'Product'}</span>
                                    <span className="text-neutral-400 text-xs">×{item.quantity}</span>
                                  </div>
                                  <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                    {sku && (
                                      <span className="text-[10px] font-mono text-primary-400 font-medium">SKU: {sku}</span>
                                    )}
                                    {size && (
                                      <span className="px-1.5 py-0.2 rounded bg-neutral-800 text-neutral-400 border border-neutral-700 text-[10px]">
                                        {size}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          <span className="text-[11px] text-neutral-500 font-medium mt-0.5">
                            {order.items?.length} item{order.items?.length !== 1 ? 's' : ''} total
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-white font-medium">৳{order.total?.toFixed(2)}</span>
                      </td>
                      <td className="px-4 py-4">
                        <select
                          value={order.status}
                          onChange={(e) => handleStatusChange(order._id, e.target.value)}
                          className={`text-xs font-medium px-2.5 py-1.5 rounded-full border-0 cursor-pointer ${statusCfg.color}`}
                        >
                          {statusOptionsFor(order).map((key) => (
                            <option key={key} value={key}>{STATUS_CONFIG[key]?.label || key}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-4">
                        <select
                          value={order.paymentStatus}
                          onChange={(e) => handlePaymentStatus(order._id, e.target.value)}
                          className={`text-xs font-medium px-2.5 py-1.5 rounded-full border-0 cursor-pointer ${PAYMENT_CONFIG[order.paymentStatus] || ''}`}
                        >
                          <option value="pending">Pending</option>
                          <option value="paid">Paid</option>
                          <option value="failed">Failed</option>
                          <option value="refunded">Refunded</option>
                        </select>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-neutral-400 text-sm">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openDetail(order)}
                            className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => printInvoice(order)}
                            className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                            title="Print invoice"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openTracking(order._id)}
                            className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                            title="Add Tracking"
                          >
                            <Truck className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(order)}
                            className="p-2 text-neutral-400 hover:text-red-400 hover:bg-neutral-800 rounded-lg transition-colors"
                            title="Delete"
                          >
                            <XCircle className="w-4 h-4" />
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

        <div className="px-6 pb-5">
          <AdminPagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
      </div>

      {/* Order Detail Modal */}
      {showDetail && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowDetail(false)} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-neutral-900 border-b border-neutral-800 px-6 py-4 flex items-center justify-between z-10">
              <h2 className="text-xl font-bold text-white">Order {selectedOrder.orderNumber}</h2>
              <button type="button" onClick={() => setShowDetail(false)} className="text-neutral-400 hover:text-white" aria-label="Close">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="flex flex-wrap gap-4">
                <div className="flex-1 min-w-[200px] bg-neutral-800 rounded-xl p-4">
                  <p className="text-neutral-400 text-sm mb-1">Order Status</p>
                  <StatusBadge status={selectedOrder.status} />
                </div>
                <div className="flex-1 min-w-[200px] bg-neutral-800 rounded-xl p-4">
                  <p className="text-neutral-400 text-sm mb-1">Payment Status</p>
                  <StatusBadge status={selectedOrder.paymentStatus} />
                </div>
                <div className="flex-1 min-w-[200px] bg-neutral-800 rounded-xl p-4">
                  <p className="text-neutral-400 text-sm mb-1">Payment Method</p>
                  <p className="text-white capitalize">{selectedOrder.paymentMethod}</p>
                </div>
              </div>

              {selectedOrder.trackingNumber && (
                <div className="bg-neutral-800 rounded-xl p-4">
                  <p className="text-neutral-400 text-sm mb-1">Tracking Number</p>
                  <p className="text-white font-mono">{selectedOrder.trackingNumber}</p>
                </div>
              )}

              {selectedOrder.status === 'refunded' && (
                <div className="bg-neutral-800 rounded-xl p-4">
                  <p className="text-neutral-400 text-sm mb-1">Refund</p>
                  <p className="text-white text-sm">
                    {selectedOrder.refundedAt ? `${new Date(selectedOrder.refundedAt).toLocaleString('en-BD')} · ` : ''}
                    {selectedOrder.refundReason || 'No reason recorded'}
                  </p>
                </div>
              )}

              <div className="bg-neutral-800 rounded-xl p-4">
                <h3 className="text-white font-semibold mb-3">Customer & Shipping</h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-neutral-400">Name</p>
                    <p className="text-white">{selectedOrder.shippingAddress?.firstName} {selectedOrder.shippingAddress?.lastName}</p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Email</p>
                    <p className="text-white">{selectedOrder.shippingAddress?.email}</p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Phone</p>
                    <p className="text-white">{selectedOrder.shippingAddress?.phone}</p>
                  </div>
                  <div>
                    <p className="text-neutral-400">Address</p>
                    <p className="text-white">{selectedOrder.shippingAddress?.address}, {selectedOrder.shippingAddress?.city}{selectedOrder.shippingAddress?.state ? `, ${selectedOrder.shippingAddress.state}` : ''} {selectedOrder.shippingAddress?.zipCode}{selectedOrder.shippingAddress?.country ? `, ${selectedOrder.shippingAddress.country}` : ''}</p>
                  </div>
                </div>
              </div>

              <div className="bg-neutral-800 rounded-xl p-4">
                <h3 className="text-white font-semibold mb-3">Ordered Products ({selectedOrder.items?.length || 0})</h3>
                <div className="space-y-3">
                  {selectedOrder.items?.map((item, i) => {
                    const imgUrl = imgUrlOf(item);
                    const sku = item.sku || item.productDetails?.sku || item.product?.sku;
                    const size = item.selectedSize || item.size;
                    const color = item.selectedColor || item.color;
                    return (
                      <div key={i} className="flex items-center justify-between py-3 border-b border-neutral-700/60 last:border-0">
                        <div className="flex items-center gap-3">
                          <div className="w-14 h-14 bg-neutral-900 border border-neutral-700 rounded-xl flex items-center justify-center overflow-hidden flex-shrink-0">
                            {imgUrl ? (
                              <img src={imgUrl} alt={item.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-base font-bold text-neutral-400">{item.name?.charAt(0) || 'P'}</span>
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-white text-sm font-semibold">{item.name || 'Product'}</p>
                              {sku && (
                                <span className="px-2 py-0.5 rounded bg-primary-500/10 text-primary-400 border border-primary-500/20 text-xs font-mono font-medium">
                                  SKU: {sku}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <span className="text-neutral-400 text-xs font-mono">Qty: {item.quantity}</span>
                              {size && (
                                <span className="px-2 py-0.5 rounded-md bg-neutral-700 text-neutral-200 text-xs font-medium border border-neutral-600">
                                  Size: {size}
                                </span>
                              )}
                              {color && (
                                <span className="px-2 py-0.5 rounded-md bg-neutral-700 text-neutral-200 text-xs font-medium border border-neutral-600">
                                  Color: {color}
                                </span>
                              )}
                              <span className="text-neutral-400 text-xs">@ ৳{item.price?.toFixed(2)} each</span>
                            </div>
                          </div>
                        </div>
                        <p className="text-white font-bold text-base">৳{((item.price || 0) * item.quantity).toFixed(2)}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-neutral-800 rounded-xl p-4">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-neutral-400">Subtotal</span>
                    <span className="text-white">৳{selectedOrder.subtotal?.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-400">Shipping</span>
                    <span className="text-white">{selectedOrder.shippingCost === 0 ? 'Free' : `৳${selectedOrder.shippingCost?.toFixed(2)}`}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-400">Tax</span>
                    <span className="text-white">৳{selectedOrder.tax?.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-neutral-700">
                    <span className="text-white font-semibold">Total</span>
                    <span className="text-white font-bold text-lg">৳{selectedOrder.total?.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {selectedOrder.notes && (
                <div className="bg-neutral-800 rounded-xl p-4">
                  <h3 className="text-white font-semibold mb-2">Notes</h3>
                  <p className="text-neutral-300 text-sm">{selectedOrder.notes}</p>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                {selectedOrder.status === 'delivered' && (
                  <button
                    type="button"
                    onClick={() => setShowRefund(true)}
                    className="px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-2"
                  >
                    <RotateCcw size={14} /> Refund / Return
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => printInvoice(selectedOrder)}
                  className="px-5 py-2.5 bg-[#7B1E3B] hover:bg-[#651828] text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-2"
                >
                  <Printer size={14} /> Print Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {showRefund && selectedOrder && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowRefund(false)} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-white mb-1">Refund order {selectedOrder.orderNumber}</h2>
            <p className="text-neutral-400 text-sm mb-4">
              Marks the order refunded (৳{selectedOrder.total?.toFixed(2)}). The customer is emailed automatically.
            </p>
            <label className="block text-xs font-medium text-neutral-400 mb-1.5">Reason (optional)</label>
            <input
              type="text"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="e.g. Damaged item returned"
              className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 mb-4"
            />
            <label className="flex items-center gap-2.5 text-sm text-neutral-300 cursor-pointer mb-5">
              <input
                type="checkbox"
                checked={refundRestock}
                onChange={(e) => setRefundRestock(e.target.checked)}
                className="w-4 h-4 accent-[#7B1E3B]"
              />
              Put items back in stock
            </label>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setShowRefund(false)} className="px-4 py-2 text-neutral-400 hover:text-white transition-colors">Cancel</button>
              <button
                type="button"
                onClick={handleRefund}
                disabled={refundSubmitting}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl transition-colors disabled:opacity-50"
              >
                {refundSubmitting ? 'Refunding…' : 'Refund order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tracking Modal */}
      {showTracking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowTracking(false)} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-white mb-4">Add Tracking Number</h2>
            <input
              type="text"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAddTracking(); }}
              placeholder="Enter tracking number..."
              className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 mb-4"
            />
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setShowTracking(false)} className="px-4 py-2 text-neutral-400 hover:text-white transition-colors">Cancel</button>
              <button type="button" onClick={handleAddTracking} className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-xl transition-colors">Save & Mark Shipped</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
