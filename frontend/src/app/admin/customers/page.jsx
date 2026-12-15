'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Users, Eye, Ban, CheckCircle, X, Phone, Mail, MapPin, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../lib/api';
import PageHeader from '../../../components/admin/PageHeader';
import SearchInput from '../../../components/admin/SearchInput';
import AdminPagination from '../../../components/admin/AdminPagination';
import { SkeletonRows } from '../../../components/admin/Skeleton';
import EmptyState from '../../../components/admin/EmptyState';
import StatusBadge from '../../../components/admin/StatusBadge';
import { useConfirm } from '../../../components/admin/ConfirmDialog';

const initialParam = (key, fallback = '') => {
  if (typeof window === 'undefined') return fallback;
  return new URLSearchParams(window.location.search).get(key) || fallback;
};

const taka = (v) =>
  `৳${Number(v || 0).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// The customer's number/address live on their orders' shippingAddress until
// checkout syncs them to the account — always read through both places.
const phoneOf = (c) => c?.phone || c?.shippingAddress?.phone || '';
const addressOf = (c) => c?.shippingAddress || null;
const formatAddress = (a) =>
  a
    ? [a.address, a.city, a.state, a.zipCode, a.country].filter(Boolean).join(', ')
    : '';

// One tap to copy a phone/address/email (falls back gracefully if the
// clipboard API is unavailable).
const copyText = async (text, label = 'Copied') => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      return;
    }
  }
  toast.success(`${label} to clipboard`);
};

export default function AdminCustomersPage() {
  const router = useRouter();
  const confirm = useConfirm();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => initialParam('search'));
  const [page, setPage] = useState(() => Math.max(1, parseInt(initialParam('page', '1'), 10) || 1));
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [selected, setSelected] = useState(null);
  const [detailOrders, setDetailOrders] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const loadCustomers = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.getCustomers({
        page,
        limit: 20,
        ...(search ? { search } : {}),
      });
      setCustomers(data.customers || []);
      setTotalPages(data.pagination?.pages || 1);
      setTotal(data.pagination?.total || 0);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    router.replace(`/admin/customers${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [search, page, router]);

  const openDetail = async (customer) => {
    setSelected(customer);
    setDetailOrders([]);
    try {
      setDetailLoading(true);
      const data = await api.getCustomer(customer._id);
      setSelected(data.customer);
      setDetailOrders(data.orders || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleBlock = async (customer) => {
    const blocking = customer.isActive !== false;
    const ok = await confirm({
      title: blocking ? `Block ${customer.name || customer.email}?` : `Unblock ${customer.name || customer.email}?`,
      message: blocking
        ? 'They will immediately lose access to their account and storefront ordering until unblocked.'
        : 'They will regain full account access right away.',
      confirmText: blocking ? 'Block customer' : 'Unblock',
      danger: blocking,
    });
    if (!ok) return;
    try {
      setTogglingId(customer._id);
      const updated = await api.setCustomerStatus(customer._id, !blocking);
      toast.success(blocking ? 'Customer blocked' : 'Customer unblocked');
      setCustomers((prev) => prev.map((c) => (c._id === updated._id ? { ...c, ...updated } : c)));
      if (selected?._id === updated._id) setSelected((prev) => (prev ? { ...prev, ...updated } : updated));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Customers" subtitle={`${total} registered customers`} />

      <SearchInput
        placeholder="Search by name, email, or phone…"
        value={search}
        onChange={(v) => { setSearch(v); setPage(1); }}
      />

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Customer</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Phone</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Address</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Joined</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Orders</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Spent (paid)</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Status</th>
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
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={Users}
                      title="No customers found"
                      message="Customers appear here after they register on the storefront."
                    />
                  </td>
                </tr>
              ) : (
                customers.map((customer) => {
                  const blocked = customer.isActive === false;
                  const phone = phoneOf(customer);
                  const addrText = formatAddress(addressOf(customer));
                  return (
                    <tr
                      key={customer._id}
                      onClick={() => openDetail(customer)}
                      className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors cursor-pointer"
                      title="Click to view full details"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#7B1E3B] to-[#501224] flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                            {(customer.name || customer.email || '?').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-white text-sm font-medium truncate">{customer.name || '—'}</p>
                            <p className="text-neutral-500 text-xs truncate">{customer.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {phone ? (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <a
                              href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-neutral-200 hover:text-primary-400 transition-colors"
                            >
                              {phone}
                            </a>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); copyText(phone, 'Phone copied'); }}
                              className="p-1 text-neutral-500 hover:text-white hover:bg-neutral-800 rounded transition-colors"
                              title="Copy phone number"
                              aria-label="Copy phone number"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ) : (
                          <span className="text-neutral-500">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm min-w-[260px] max-w-[360px]">
                        {addrText ? (
                          <div className="flex items-start gap-1.5">
                            <span className="text-neutral-300 break-words whitespace-pre-line leading-snug">{addrText}</span>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); copyText(addrText, 'Address copied'); }}
                              className="p-1 text-neutral-500 hover:text-white hover:bg-neutral-800 rounded transition-colors flex-shrink-0 mt-0.5"
                              title="Copy full address"
                              aria-label="Copy full address"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-neutral-500">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-neutral-400">
                        {customer.createdAt ? new Date(customer.createdAt).toLocaleDateString('en-BD') : '—'}
                      </td>
                      <td className="px-6 py-4 text-white font-medium">{customer.orderCount || 0}</td>
                      <td className="px-6 py-4 text-white font-medium">{taka(customer.totalSpent)}</td>
                      <td className="px-6 py-4">
                        <StatusBadge
                          status={blocked ? 'blocked' : 'active'}
                          color={blocked ? '#ef4444' : '#10b981'}
                          text={blocked ? 'Blocked' : 'Active'}
                        />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openDetail(customer)}
                            className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                            title="View customer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleBlock(customer)}
                            disabled={togglingId === customer._id}
                            className={`p-2 rounded-lg transition-colors disabled:opacity-40 ${blocked ? 'text-green-400 hover:bg-green-500/10' : 'text-neutral-400 hover:text-red-400 hover:bg-red-500/10'}`}
                            title={blocked ? 'Unblock customer' : 'Block customer'}
                          >
                            {blocked ? <CheckCircle className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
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

      {/* Customer detail drawer */}
      {selected && (() => {
        const selPhone = phoneOf(selected);
        const selAddr = addressOf(selected) || detailOrders.find((o) => o.shippingAddress?.address)?.shippingAddress || null;
        const selAddrText = formatAddress(selAddr);
        const selName = selAddr ? `${selAddr.firstName || ''} ${selAddr.lastName || ''}`.trim() : '';
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setSelected(null)} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#7B1E3B] to-[#501224] flex items-center justify-center text-white font-bold text-lg">
                  {(selected.name || selected.email || '?').charAt(0).toUpperCase()}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">{selected.name || 'Customer'}</h2>
                  <p className="text-neutral-400 text-sm">{selected.email}{selPhone ? ` · ${selPhone}` : ''}</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-neutral-400 hover:text-white" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-neutral-800/60 border border-neutral-700/60 rounded-xl p-4 mb-4 space-y-3">
              <h3 className="text-white font-semibold text-sm">Contact &amp; Address</h3>
              <div className="flex items-start gap-2.5 text-sm">
                <Mail className="w-4 h-4 text-neutral-500 mt-0.5 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-neutral-500 text-xs">Email</p>
                  <span className="inline-flex items-start gap-1.5">
                    <a href={`mailto:${selected.email}`} className="text-neutral-200 hover:text-primary-400 break-all transition-colors">{selected.email || '—'}</a>
                    {selected.email && (
                      <button
                        type="button"
                        onClick={() => copyText(selected.email, 'Email copied')}
                        className="p-1 text-neutral-500 hover:text-white hover:bg-neutral-700 rounded transition-colors flex-shrink-0 mt-0.5"
                        title="Copy email"
                        aria-label="Copy email"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-sm">
                <Phone className="w-4 h-4 text-neutral-500 mt-0.5 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-neutral-500 text-xs">Phone</p>
                  {selPhone ? (
                    <span className="inline-flex items-center gap-1.5">
                      <a href={`tel:${selPhone.replace(/[^\d+]/g, '')}`} className="text-neutral-200 hover:text-primary-400 transition-colors">{selPhone}</a>
                      <button
                        type="button"
                        onClick={() => copyText(selPhone, 'Phone copied')}
                        className="p-1 text-neutral-500 hover:text-white hover:bg-neutral-700 rounded transition-colors"
                        title="Copy phone number"
                        aria-label="Copy phone number"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ) : (
                    <p className="text-neutral-500">Not provided yet</p>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-sm">
                <MapPin className="w-4 h-4 text-neutral-500 mt-0.5 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-neutral-500 text-xs">Delivery address (latest order)</p>
                  {selAddrText ? (
                    <>
                      {selName && <p className="text-neutral-200">{selName}</p>}
                      <p className="text-neutral-200 break-words whitespace-pre-line leading-snug">{selAddrText}</p>
                      <button
                        type="button"
                        onClick={() => copyText(`${selName ? `${selName}\n` : ''}${selAddrText}`, 'Address copied')}
                        className="inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-300 bg-neutral-700/60 hover:bg-neutral-700 hover:text-white rounded-lg transition-colors"
                        title="Copy full address"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy full address
                      </button>
                    </>
                  ) : (
                    <p className="text-neutral-500">No orders yet — address appears after their first checkout.</p>
                  )}
                </div>
              </div>
              <p className="text-neutral-500 text-xs">
                Joined {selected.createdAt ? new Date(selected.createdAt).toLocaleDateString('en-BD') : '—'}
              </p>
            </div>

            <div className="flex items-center justify-between mb-4">
              <StatusBadge status={selected.isActive === false ? 'blocked' : 'active'} color={selected.isActive === false ? '#ef4444' : '#10b981'} text={selected.isActive === false ? 'Blocked' : 'Active'} />
              <button
                type="button"
                onClick={() => handleToggleBlock(selected)}
                disabled={togglingId === selected._id}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors disabled:opacity-40 ${selected.isActive === false ? 'bg-green-600 hover:bg-green-500 text-white' : 'bg-red-600 hover:bg-red-500 text-white'}`}
              >
                {selected.isActive === false ? <CheckCircle className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                {togglingId === selected._id ? 'Updating…' : selected.isActive === false ? 'Unblock' : 'Block'}
              </button>
            </div>

            <h3 className="text-white font-semibold mb-2">Recent orders</h3>
            {detailLoading ? (
              <SkeletonRows rows={4} />
            ) : detailOrders.length === 0 ? (
              <p className="text-neutral-500 text-sm py-4">No orders yet.</p>
            ) : (
              <div className="space-y-2">
                {detailOrders.map((order) => (
                  <a
                    key={order._id}
                    href={`/admin/orders?open=${order._id}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-neutral-800/60 border border-neutral-700/60 hover:border-primary-500/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-mono text-white">{order.orderNumber}</p>
                      <p className="text-xs text-neutral-500">
                        {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-BD') : ''} · {order.paymentMethod || ''}
                      </p>
                      {formatAddress(order.shippingAddress) && (
                        <p className="text-xs text-neutral-400 break-words whitespace-pre-line leading-snug mt-0.5">{formatAddress(order.shippingAddress)}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-sm font-semibold text-white">{taka(order.total)}</span>
                      <StatusBadge status={order.status} />
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
        );
      })()}
    </div>
  );
}
