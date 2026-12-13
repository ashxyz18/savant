'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Megaphone, X, Send, Pause, Play, DollarSign, Eye, ShoppingBag, TrendingUp } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../lib/api';
import PageHeader from '../../../components/admin/PageHeader';
import SearchInput from '../../../components/admin/SearchInput';
import { SkeletonRows } from '../../../components/admin/Skeleton';
import EmptyState from '../../../components/admin/EmptyState';
import StatusBadge from '../../../components/admin/StatusBadge';
import { useConfirm } from '../../../components/admin/ConfirmDialog';

const CHANNEL_OPTIONS = [
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'both', label: 'Facebook + Instagram' },
  { value: 'google', label: 'Google Ads' },
  { value: 'other', label: 'Other' },
];

const OBJECTIVE_OPTIONS = [
  { value: 'sales', label: 'Sales' },
  { value: 'traffic', label: 'Traffic' },
  { value: 'awareness', label: 'Brand awareness' },
  { value: 'engagement', label: 'Engagement' },
  { value: 'leads', label: 'Leads' },
  { value: 'other', label: 'Other' },
];

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'ended', label: 'Ended' },
];

const STATUS_META = {
  draft: { color: '#6b7280', text: 'Draft' },
  active: { color: '#10b981', text: 'Active' },
  paused: { color: '#f59e0b', text: 'Paused' },
  ended: { color: '#ef4444', text: 'Ended' },
};

const CHANNEL_LABEL = Object.fromEntries(CHANNEL_OPTIONS.map((o) => [o.value, o.label]));
const OBJECTIVE_LABEL = Object.fromEntries(OBJECTIVE_OPTIONS.map((o) => [o.value, o.label]));

const EMPTY_FORM = {
  name: '',
  channel: 'facebook',
  objective: 'sales',
  status: 'draft',
  budget: '',
  productId: '',
  couponCode: '',
  headline: '',
  description: '',
  startDate: '',
  endDate: '',
  notes: '',
  spent: '',
  impressions: '',
  clicks: '',
  conversions: '',
  revenue: '',
};

const taka = (v) => `৳${Number(v || 0).toLocaleString('en-BD', { maximumFractionDigits: 2 })}`;
const num = (v) => Number(v || 0).toLocaleString('en-BD');

function KpiCard({ title, value, subtitle, icon: Icon, color }) {
  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-neutral-400">{title}</p>
          <p className="text-2xl font-bold text-white mt-1">{value}</p>
          {subtitle && <p className="text-xs text-neutral-500 mt-1">{subtitle}</p>}
        </div>
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${color}`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
      </div>
    </div>
  );
}

export default function AdminAdsPage() {
  const confirm = useConfirm();
  const [campaigns, setCampaigns] = useState([]);
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [postingId, setPostingId] = useState(null);

  const loadAll = async () => {
    try {
      setLoading(true);
      const [list, sum] = await Promise.all([
        api.getCampaigns(statusFilter ? { status: statusFilter } : {}),
        api.getCampaignSummary().catch(() => null),
      ]);
      setCampaigns(Array.isArray(list) ? list : []);
      setSummary(sum);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const loadProducts = async () => {
    try {
      const data = await api.getProducts({ limit: 100, isActive: null });
      setProducts(data.products || []);
    } catch {
      setProducts([]);
    }
  };

  useEffect(() => {
    loadAll();
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return campaigns;
    return campaigns.filter((c) =>
      [c.name, c.headline, c.couponCode, c.productName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [campaigns, search]);

  const kpis = useMemo(() => {
    if (summary) return summary;
    const sum = (f) => campaigns.reduce((a, c) => a + (Number(c[f]) || 0), 0);
    return {
      total: campaigns.length,
      active: campaigns.filter((c) => c.status === 'active').length,
      budget: sum('budget'),
      spent: sum('spent'),
      revenue: sum('revenue'),
      impressions: sum('impressions'),
      clicks: sum('clicks'),
      conversions: sum('conversions'),
    };
  }, [summary, campaigns]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      name: c.name || '',
      channel: c.channel || 'facebook',
      objective: c.objective || 'sales',
      status: c.status || 'draft',
      budget: c.budget ?? '',
      productId: c.productId || '',
      couponCode: c.couponCode || '',
      headline: c.headline || '',
      description: c.description || '',
      startDate: c.startDate ? new Date(c.startDate).toISOString().slice(0, 10) : '',
      endDate: c.endDate ? new Date(c.endDate).toISOString().slice(0, 10) : '',
      notes: c.notes || '',
      spent: c.spent ?? '',
      impressions: c.impressions ?? '',
      clicks: c.clicks ?? '',
      conversions: c.conversions ?? '',
      revenue: c.revenue ?? '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const selectedProduct = products.find((p) => p._id === form.productId);
      const numOr0 = (v) => (v === '' ? 0 : Number(v));
      const payload = {
        name: form.name,
        channel: form.channel,
        objective: form.objective,
        status: form.status,
        budget: numOr0(form.budget),
        productId: form.productId || '',
        productName: selectedProduct?.name || '',
        couponCode: form.couponCode,
        headline: form.headline,
        description: form.description,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        notes: form.notes,
        spent: numOr0(form.spent),
        impressions: numOr0(form.impressions),
        clicks: numOr0(form.clicks),
        conversions: numOr0(form.conversions),
        revenue: numOr0(form.revenue),
      };
      if (editing) {
        await api.updateCampaign(editing._id, payload);
        toast.success('Campaign updated');
      } else {
        await api.createCampaign(payload);
        toast.success('Campaign created');
      }
      setShowModal(false);
      loadAll();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (campaign, status) => {
    try {
      await api.setCampaignStatus(campaign._id, status);
      toast.success(`Campaign ${status}`);
      loadAll();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handlePost = async (campaign) => {
    try {
      setPostingId(campaign._id);
      const res = await api.postCampaign(campaign._id);
      const ok = (res.results || []).filter((r) => r.ok);
      const failed = (res.results || []).filter((r) => !r.ok);
      if (ok.length) toast.success(`Posted to ${ok.map((r) => r.channel).join(', ')}`);
      failed.forEach((r) => toast.error(`${r.channel}: ${r.error || 'failed'}`));
      if (!ok.length && !failed.length) toast.error('Nothing posted — check Settings social tokens');
      loadAll();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPostingId(null);
    }
  };

  const handleDelete = async (campaign) => {
    const ok = await confirm({
      title: `Delete campaign "${campaign.name}"?`,
      message: 'This removes the campaign and its recorded performance from the Ads Manager. This cannot be undone.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteCampaign(campaign._id);
      toast.success('Campaign deleted');
      loadAll();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const inputClass =
    'w-full px-4 py-2.5 bg-neutral-800 border border-neutral-700 rounded-lg text-white text-sm placeholder-neutral-500 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500';
  const labelClass = 'block text-xs font-medium text-neutral-400 mb-1.5';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ads Manager"
        subtitle="Marketing campaigns, budgets and performance — like Shopify Marketing"
        actions={(
          <button
            type="button"
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary-500 hover:bg-primary-600 text-white rounded-lg font-medium text-sm transition-colors"
          >
            <Plus className="w-4 h-4" /> New Campaign
          </button>
        )}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total budget" value={taka(kpis.budget)} subtitle={`${kpis.active || 0} active · ${kpis.total || 0} campaigns`} icon={DollarSign} color="bg-[#7B1E3B]" />
        <KpiCard title="Spent" value={taka(kpis.spent)} subtitle={kpis.budget > 0 ? `${Math.round(((kpis.spent || 0) / kpis.budget) * 100)}% of budget used` : 'No budget set yet'} icon={TrendingUp} color="bg-blue-600" />
        <KpiCard title="Impressions / Clicks" value={`${num(kpis.impressions)} / ${num(kpis.clicks)}`} subtitle={kpis.impressions > 0 ? `CTR ${(((kpis.clicks || 0) / (kpis.impressions || 1)) * 100).toFixed(2)}%` : 'Record stats from Ads Manager'} icon={Eye} color="bg-purple-600" />
        <KpiCard title="Revenue / ROAS" value={taka(kpis.revenue)} subtitle={`ROAS ${kpis.roas || 0}x · ${num(kpis.conversions)} conversions`} icon={ShoppingBag} color="bg-emerald-600" />
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <SearchInput placeholder="Search campaigns, products, coupon codes…" value={search} onChange={setSearch} />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2.5 bg-neutral-800 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:border-primary-500"
        >
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Campaign</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Channel</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Budget / Spent</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Performance</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Status</th>
                <th className="text-right px-6 py-4 text-sm font-medium text-neutral-400">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-6"><SkeletonRows rows={5} /></td></tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      icon={Megaphone}
                      title="No campaigns yet"
                      message="Create your first campaign — link a product, set a budget, then post it to Facebook/Instagram in one click."
                      action={(
                        <button type="button" onClick={openCreate} className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white text-sm font-bold rounded-lg transition-colors">
                          New Campaign
                        </button>
                      )}
                    />
                  </td>
                </tr>
              ) : (
                visible.map((c) => {
                  const meta = STATUS_META[c.status] || STATUS_META.draft;
                  const canPost = c.productId && (c.channel === 'facebook' || c.channel === 'instagram' || c.channel === 'both');
                  return (
                    <tr key={c._id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                      <td className="px-6 py-4 min-w-[220px]">
                        <p className="text-white font-medium">{c.name}</p>
                        <p className="text-neutral-500 text-xs mt-0.5">
                          {OBJECTIVE_LABEL[c.objective] || c.objective}
                          {c.productName ? ` · ${c.productName}` : ''}
                          {c.couponCode ? ` · Code ${c.couponCode}` : ''}
                        </p>
                        {c.lastPostedAt && <p className="text-neutral-500 text-[11px] mt-0.5">Last posted {new Date(c.lastPostedAt).toLocaleString('en-BD')}</p>}
                      </td>
                      <td className="px-6 py-4 text-neutral-300 text-sm">{CHANNEL_LABEL[c.channel] || c.channel}</td>
                      <td className="px-6 py-4 min-w-[150px]">
                        <p className="text-white font-medium">{taka(c.spent)} <span className="text-neutral-500 text-xs">/ {taka(c.budget)}</span></p>
                        <div className="h-1.5 mt-1.5 rounded-full bg-neutral-800 overflow-hidden">
                          <div className={`h-full rounded-full ${(c.budgetUsedPct || 0) >= 100 ? 'bg-red-500' : 'bg-primary-500'}`} style={{ width: `${c.budgetUsedPct || 0}%` }} />
                        </div>
                        <p className="text-neutral-500 text-[11px] mt-1">{c.budgetUsedPct || 0}% used</p>
                      </td>
                      <td className="px-6 py-4 text-sm text-neutral-300 min-w-[170px]">
                        <p>{num(c.impressions)} impr. · {num(c.clicks)} clicks</p>
                        <p className="text-neutral-500 text-xs mt-0.5">{num(c.conversions)} conv. · ROAS {c.roas || 0}x · {taka(c.revenue)}</p>
                      </td>
                      <td className="px-6 py-4"><StatusBadge status={c.status} color={meta.color} text={meta.text} /></td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-1">
                          {canPost && (
                            <button
                              type="button"
                              onClick={() => handlePost(c)}
                              disabled={postingId === c._id}
                              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-primary-500 hover:bg-primary-600 rounded-lg transition-colors disabled:opacity-50"
                              title="Post linked product to Facebook/Instagram"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {postingId === c._id ? 'Posting…' : 'Post now'}
                            </button>
                          )}
                          {c.status === 'active' ? (
                            <button type="button" onClick={() => handleStatus(c, 'paused')} className="p-2 text-neutral-400 hover:text-amber-400 hover:bg-neutral-800 rounded-lg transition-colors" title="Pause campaign">
                              <Pause className="w-4 h-4" />
                            </button>
                          ) : c.status === 'paused' || c.status === 'draft' ? (
                            <button type="button" onClick={() => handleStatus(c, 'active')} className="p-2 text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800 rounded-lg transition-colors" title="Activate campaign">
                              <Play className="w-4 h-4" />
                            </button>
                          ) : null}
                          <button type="button" onClick={() => openEdit(c)} className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors" title="Edit campaign">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => handleDelete(c)} className="p-2 text-neutral-400 hover:text-red-400 hover:bg-neutral-800 rounded-lg transition-colors" title="Delete campaign">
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

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowModal(false)} />
          <form onSubmit={handleSubmit} className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold text-white">{editing ? 'Edit Campaign' : 'New Campaign'}</h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-neutral-400 hover:text-white" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className={labelClass}>Campaign name *</label>
                <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Eid Sale — Tote Bags" className={inputClass} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Channel</label>
                  <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className={inputClass}>
                    {CHANNEL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Objective</label>
                  <select value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} className={inputClass}>
                    {OBJECTIVE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputClass}>
                    {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Budget (৳)</label>
                  <input type="number" min="0" step="any" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="5000" className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Promote product (optional)</label>
                  <select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} className={inputClass}>
                    <option value="">No product linked</option>
                    {products.map((p) => (
                      <option key={p._id} value={p._id}>{p.name}{p.sku ? ` (${p.sku})` : ''}</option>
                    ))}
                  </select>
                  <p className="text-[11px] text-neutral-500 mt-1">Linked products can be posted to Facebook/Instagram from the list.</p>
                </div>
                <div>
                  <label className={labelClass}>Coupon code (optional)</label>
                  <input type="text" value={form.couponCode} onChange={(e) => setForm({ ...form, couponCode: e.target.value.toUpperCase() })} placeholder="EID20" className={`${inputClass} uppercase font-mono`} />
                </div>
              </div>

              <div>
                <label className={labelClass}>Headline (optional — used as post title)</label>
                <input type="text" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder="Eid Collection — up to 20% off" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Description / ad copy (optional)</label>
                <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Handcrafted leather bags for Eid…" className={`${inputClass} resize-none`} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Start date</label>
                  <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>End date</label>
                  <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={inputClass} />
                </div>
              </div>
              <div className="pt-2 border-t border-neutral-800">
                <p className="text-sm font-semibold text-white mb-1">Performance (from Facebook/Instagram/Google Ads Manager)</p>
                <p className="text-[11px] text-neutral-500 mb-3">Copy the numbers from your ad platform here so ROAS and budget tracking stay accurate.</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div>
                    <label className={labelClass}>Amount spent (৳)</label>
                    <input type="number" min="0" step="any" value={form.spent} onChange={(e) => setForm({ ...form, spent: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>Impressions</label>
                    <input type="number" min="0" step="1" value={form.impressions} onChange={(e) => setForm({ ...form, impressions: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>Clicks</label>
                    <input type="number" min="0" step="1" value={form.clicks} onChange={(e) => setForm({ ...form, clicks: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>Conversions (orders)</label>
                    <input type="number" min="0" step="1" value={form.conversions} onChange={(e) => setForm({ ...form, conversions: e.target.value })} className={inputClass} />
                  </div>
                  <div>
                    <label className={labelClass}>Revenue (৳)</label>
                    <input type="number" min="0" step="any" value={form.revenue} onChange={(e) => setForm({ ...form, revenue: e.target.value })} className={inputClass} />
                  </div>
                </div>
              </div>

              <div>
                <label className={labelClass}>Internal notes (optional)</label>
                <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Audience, targeting, reminders…" className={`${inputClass} resize-none`} />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-neutral-400 hover:text-white transition-colors">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-xl transition-colors disabled:opacity-50">
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Campaign'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
