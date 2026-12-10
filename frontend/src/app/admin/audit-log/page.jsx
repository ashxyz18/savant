'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ScrollText } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../lib/api';
import PageHeader from '../../../components/admin/PageHeader';
import SearchInput from '../../../components/admin/SearchInput';
import AdminPagination from '../../../components/admin/AdminPagination';
import { SkeletonRows } from '../../../components/admin/Skeleton';
import EmptyState from '../../../components/admin/EmptyState';

const ENTITY_TYPES = [
  { value: '', label: 'All types' },
  { value: 'product', label: 'Products' },
  { value: 'order', label: 'Orders' },
  { value: 'sale', label: 'Offline sales' },
  { value: 'banner', label: 'Banners' },
  { value: 'brand', label: 'Brands' },
  { value: 'category', label: 'Categories' },
  { value: 'coupon', label: 'Coupons' },
  { value: 'customer', label: 'Customers' },
  { value: 'settings', label: 'Settings' },
];

const initialParam = (key, fallback = '') => {
  if (typeof window === 'undefined') return fallback;
  return new URLSearchParams(window.location.search).get(key) || fallback;
};

const formatChangeValue = (v) => {
  if (v === null || v === undefined) return '—';
  if (Array.isArray(v)) return `${v.length} item(s)`;
  if (typeof v === 'object') {
    const s = JSON.stringify(v);
    return s.length > 60 ? `${s.slice(0, 57)}…` : s;
  }
  return String(v);
};

export default function AdminAuditLogPage() {
  const router = useRouter();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => initialParam('search'));
  const [entityType, setEntityType] = useState(() => initialParam('type'));
  const [page, setPage] = useState(() => Math.max(1, parseInt(initialParam('page', '1'), 10) || 1));
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.getAuditLogs({
        page,
        limit: 25,
        ...(search ? { search } : {}),
        ...(entityType ? { entityType } : {}),
      });
      setLogs(data.logs || []);
      setTotalPages(data.pagination?.pages || 1);
      setTotal(data.pagination?.total || 0);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [page, search, entityType]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (entityType) params.set('type', entityType);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    router.replace(`/admin/audit-log${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [search, entityType, page, router]);

  return (
    <div className="space-y-6">
      <PageHeader title="Audit Log" subtitle={`${total} recorded actions`} />

      <div className="flex flex-col sm:flex-row gap-4">
        <SearchInput
          className="flex-1"
          placeholder="Search actions, items, or admins…"
          value={search}
          onChange={(v) => { setSearch(v); setPage(1); }}
        />
        <select
          value={entityType}
          onChange={(e) => { setEntityType(e.target.value); setPage(1); }}
          className="px-4 py-3 bg-neutral-900 border border-neutral-800 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
          aria-label="Filter by type"
        >
          {ENTITY_TYPES.map((t) => (
            <option key={t.value || 'all'} value={t.value}>{t.label}</option>
          ))}
        </select>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Time</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Actor</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Action</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Item</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-6">
                    <SkeletonRows rows={6} />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      icon={ScrollText}
                      title="No audit entries found"
                      message="Actions like stock changes, order updates, and deletions will be recorded here."
                    />
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                    <td className="px-6 py-4 text-sm text-neutral-400 whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString('en-BD') : '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-neutral-300">{log.actorName || 'System'}</td>
                    <td className="px-6 py-4">
                      <span className="text-xs font-mono px-2 py-1 rounded-md bg-neutral-800 border border-neutral-700 text-primary-300">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-white">{log.entityLabel || log.entityType}</p>
                      <p className="text-[11px] text-neutral-500 uppercase tracking-wide">{log.entityType}</p>
                    </td>
                    <td className="px-6 py-4 text-xs text-neutral-400 font-mono max-w-[260px]">
                      {log.changes && Object.keys(log.changes).length > 0
                        ? Object.entries(log.changes)
                            .slice(0, 4)
                            .map(([k, v]) => `${k}: ${formatChangeValue(v)}`)
                            .join(' · ')
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-6 pb-5">
          <AdminPagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
      </div>
    </div>
  );
}
