'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, BadgePercent, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../lib/api';
import PageHeader from '../../../components/admin/PageHeader';
import { SkeletonRows } from '../../../components/admin/Skeleton';
import EmptyState from '../../../components/admin/EmptyState';
import StatusBadge from '../../../components/admin/StatusBadge';
import { useConfirm } from '../../../components/admin/ConfirmDialog';

const EMPTY_FORM = {
  code: '',
  description: '',
  type: 'percent',
  value: '',
  minOrder: '',
  expiresAt: '',
  usageLimit: '',
  isActive: true,
};

const taka = (v) =>
  `৳${Number(v || 0).toLocaleString('en-BD', { maximumFractionDigits: 2 })}`;

export default function AdminCouponsPage() {
  const confirm = useConfirm();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadCoupons = async () => {
    try {
      setLoading(true);
      const data = await api.getCoupons();
      setCoupons(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCoupons();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (coupon) => {
    setEditing(coupon);
    setForm({
      code: coupon.code || '',
      description: coupon.description || '',
      type: coupon.type || 'percent',
      value: coupon.value ?? '',
      minOrder: coupon.minOrder ?? '',
      expiresAt: coupon.expiresAt ? new Date(coupon.expiresAt).toISOString().slice(0, 10) : '',
      usageLimit: coupon.usageLimit || '',
      isActive: coupon.isActive !== false,
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        code: form.code,
        description: form.description,
        type: form.type,
        value: Number(form.value),
        minOrder: form.minOrder === '' ? 0 : Number(form.minOrder),
        expiresAt: form.expiresAt || null,
        usageLimit: form.usageLimit === '' ? 0 : Number(form.usageLimit),
        isActive: form.isActive,
      };
      if (editing) {
        await api.updateCoupon(editing._id, payload);
        toast.success('Coupon updated');
      } else {
        await api.createCoupon(payload);
        toast.success('Coupon created');
      }
      setShowModal(false);
      loadCoupons();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (coupon) => {
    try {
      await api.toggleCoupon(coupon._id);
      setCoupons((prev) =>
        prev.map((c) => (c._id === coupon._id ? { ...c, isActive: c.isActive === false ? true : false } : c))
      );
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleDelete = async (coupon) => {
    const ok = await confirm({
      title: `Delete coupon ${coupon.code}?`,
      message: 'Customers will no longer be able to use this code. This cannot be undone.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteCoupon(coupon._id);
      toast.success('Coupon deleted');
      loadCoupons();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const inputClass =
    'w-full px-4 py-2.5 bg-neutral-800 border border-neutral-700 rounded-lg text-white text-sm placeholder-neutral-500 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coupons"
        subtitle={`${coupons.length} discount code${coupons.length === 1 ? '' : 's'}`}
        actions={(
          <button
            type="button"
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-medium text-sm transition-colors"
          >
            <Plus className="w-4 h-4" /> New Coupon
          </button>
        )}
      />

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Code</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Discount</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Min. order</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Usage</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Expires</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Status</th>
                <th className="text-right px-6 py-4 text-sm font-medium text-neutral-400">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-6">
                    <SkeletonRows rows={5} />
                  </td>
                </tr>
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon={BadgePercent}
                      title="No coupons yet"
                      message="Create a code like EID20 for 20% off, then share it with customers."
                      action={(
                        <button type="button" onClick={openCreate} className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white text-sm font-bold rounded-lg transition-colors">
                          New Coupon
                        </button>
                      )}
                    />
                  </td>
                </tr>
              ) : (
                coupons.map((coupon) => {
                  const expired = coupon.expiresAt && new Date(coupon.expiresAt) < new Date();
                  const limit = Number(coupon.usageLimit) || 0;
                  const used = Number(coupon.usedCount) || 0;
                  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
                  return (
                    <tr key={coupon._id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                      <td className="px-6 py-4">
                        <span className="font-mono font-bold text-white">{coupon.code}</span>
                        {coupon.description && <p className="text-neutral-500 text-xs mt-0.5">{coupon.description}</p>}
                      </td>
                      <td className="px-6 py-4 text-white font-medium">
                        {coupon.type === 'percent' ? `${coupon.value}% off` : `${taka(coupon.value)} off`}
                      </td>
                      <td className="px-6 py-4 text-neutral-300">
                        {Number(coupon.minOrder) > 0 ? taka(coupon.minOrder) : '—'}
                      </td>
                      <td className="px-6 py-4 min-w-[140px]">
                        <p className="text-sm text-neutral-300">{used}{limit > 0 ? ` / ${limit}` : ' · unlimited'}</p>
                        {limit > 0 && (
                          <div className="h-1.5 mt-1.5 rounded-full bg-neutral-800 overflow-hidden">
                            <div className={`h-full rounded-full ${pct >= 100 ? 'bg-red-500' : 'bg-primary-500'}`} style={{ width: `${pct}%` }} />
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {coupon.expiresAt ? (
                          <span className={expired ? 'text-red-400' : 'text-neutral-300'}>
                            {new Date(coupon.expiresAt).toLocaleDateString('en-BD')}{expired ? ' (expired)' : ''}
                          </span>
                        ) : (
                          <span className="text-neutral-500">Never</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge
                          status={coupon.isActive === false ? 'inactive' : 'active'}
                          color={coupon.isActive === false ? '#6b7280' : '#10b981'}
                          text={coupon.isActive === false ? 'Inactive' : 'Active'}
                        />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => handleToggle(coupon)} className="px-2.5 py-1.5 text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors">
                            {coupon.isActive === false ? 'Activate' : 'Deactivate'}
                          </button>
                          <button type="button" onClick={() => openEdit(coupon)} className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors" title="Edit coupon">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => handleDelete(coupon)} className="p-2 text-neutral-400 hover:text-red-400 hover:bg-neutral-800 rounded-lg transition-colors" title="Delete coupon">
                            <Trash2 className="w-4 h-4" />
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
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowModal(false)} />
          <form onSubmit={handleSubmit} className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold text-white">{editing ? 'Edit Coupon' : 'New Coupon'}</h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-neutral-400 hover:text-white" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">Code</label>
                <input
                  type="text"
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="EID20"
                  className={`${inputClass} uppercase font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-400 mb-1.5">Description (optional)</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Eid campaign"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1.5">Type</label>
                  <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={inputClass}>
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Fixed amount (৳)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1.5">Value</label>
                  <input type="number" required min="0" step="any" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className={inputClass} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1.5">Min. order (৳, 0 = none)</label>
                  <input type="number" min="0" step="any" value={form.minOrder} onChange={(e) => setForm({ ...form, minOrder: e.target.value })} className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1.5">Usage limit (0 = unlimited)</label>
                  <input type="number" min="0" value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value })} className={inputClass} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1.5">Expires (optional)</label>
                  <input type="date" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} className={inputClass} />
                </div>
                <label className="flex items-center gap-2.5 text-sm text-neutral-300 pb-2.5 cursor-pointer">
                  <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="w-4 h-4 accent-[#7B1E3B]" />
                  Active (usable at checkout)
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-neutral-400 hover:text-white transition-colors">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-xl transition-colors disabled:opacity-50">
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Coupon'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
