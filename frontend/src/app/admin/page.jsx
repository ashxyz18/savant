'use client';

import React, { useEffect, useState } from 'react';
import api from '../../lib/api';
import {
  DollarSign,
  ShoppingCart,
  Package,
  Users,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Eye,
  ArrowUpRight,
  Receipt,
  Banknote,
  RefreshCw,
  CalendarDays,
  Download,
} from 'lucide-react';
import { SkeletonCards, SkeletonRows, Skeleton } from '../../components/admin/Skeleton';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from 'recharts';

const STATUS_COLORS = {
  pending: '#f59e0b',
  confirmed: '#3b82f6',
  processing: '#8b5cf6',
  shipped: '#06b6d4',
  delivered: '#10b981',
  cancelled: '#ef4444',
  refunded: '#6b7280',
};

const CATEGORY_COLORS = ['#ef6c2e', '#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'];

function StatCard({ title, value, subtitle, icon: Icon, trend, trendValue, color }) {
  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 hover:border-neutral-700 transition-colors">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-neutral-400 mb-1">{title}</p>
          <p className="text-2xl font-bold text-white">{value}</p>
          {subtitle && <p className="text-xs text-neutral-500 mt-1">{subtitle}</p>}
        </div>
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
          <Icon className="w-6 h-6 text-white" />
        </div>
      </div>
      {trend !== undefined && (
        <div className="flex items-center gap-1 mt-3">
          {trend >= 0 ? (
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          ) : (
            <TrendingDown className="w-4 h-4 text-red-400" />
          )}
          <span className={`text-sm font-medium ${trend >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {trend >= 0 ? '+' : ''}{trend}%
          </span>
          <span className="text-xs text-neutral-500">vs last month</span>
        </div>
      )}
    </div>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-neutral-800 border border-neutral-700 rounded-lg p-3 shadow-xl">
      <p className="text-xs text-neutral-400 mb-1">{label}</p>
      {payload.map((entry, i) => (
        <p key={i} className="text-sm font-semibold text-white">
          {entry.name === 'revenue' || entry.name === 'offline' ? '৳' : ''}
          {entry.value.toLocaleString()}
        </p>
      ))}
    </div>
  );
}

const PAYMENT_LABELS = { cash: 'Cash', bkash: 'bKash', nagad: 'Nagad', card: 'Card', other: 'Other' };

const taka = (v) =>
  `৳${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recentSales, setRecentSales] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');
  const [rangeDays, setRangeDays] = useState(30);

  useEffect(() => {
    loadStats(30);
    loadRecentSales();
    loadLowStock();
    loadActivity();
  }, []);

  const loadStats = async (range = rangeDays) => {
    try {
      setLoading(true);
      const data = await api.getDashboardStats({ rangeDays: range });
      setStats(data);
    } catch (error) {
      console.error('Failed to load dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const changeRange = (days) => {
    setRangeDays(days);
    loadStats(days);
  };

  const loadRecentSales = async () => {
    try {
      const data = await api.getSales({ limit: 5 });
      setRecentSales(data.sales || []);
    } catch {
      // Older backend without /api/sales yet — panel just stays empty.
    }
  };

  const loadLowStock = async () => {
    try {
      const data = await api.getLowStockProducts(10);
      setLowStockItems(Array.isArray(data) ? data : data?.products || []);
    } catch {
      setLowStockItems([]);
    }
  };

  const loadActivity = async () => {
    try {
      const data = await api.getAuditLogs({ limit: 8 });
      setRecentActivity(data.logs || []);
    } catch {
      setRecentActivity([]);
    }
  };

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await Promise.all([loadStats(), loadRecentSales(), loadLowStock(), loadActivity()]);
      setLastUpdated(new Date().toLocaleTimeString('en-BD', { hour: '2-digit', minute: '2-digit' }));
    } finally {
      setRefreshing(false);
    }
  };

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 rounded-2xl" />
        <SkeletonCards count={4} />
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <SkeletonRows rows={6} />
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-10 text-center">
        <p className="text-white font-semibold mb-1">Couldn’t load dashboard data</p>
        <p className="text-neutral-400 text-sm mb-5">The server may be waking up — try again in a moment.</p>
        <button
          type="button"
          onClick={() => loadStats(rangeDays)}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-500 hover:bg-primary-600 text-white text-sm font-bold rounded-xl transition-colors"
        >
          <RefreshCw className="w-4 h-4" /> Retry
        </button>
      </div>
    );
  }

  const revenueChartData = stats.charts.revenue.map((item) => ({
    date: new Date(item._id).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    revenue: item.revenue,
    offline: item.offline || 0,
    orders: item.orders,
  }));

  const ordersByStatusData = stats.charts.ordersByStatus.map((item) => ({
    name: item._id ? item._id.charAt(0).toUpperCase() + item._id.slice(1) : 'Other',
    value: item.count,
    color: (item._id && STATUS_COLORS[item._id]) || '#6b7280',
  }));

  const categoryData = stats.charts.categoryDistribution.map((item, i) => ({
    name: item._id ? item._id.charAt(0).toUpperCase() + item._id.slice(1) : 'Uncategorized',
    count: item.count,
    fill: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
  }));

  return (
    <div className="space-y-6">
      {/* Quick Action Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-r from-neutral-900 via-neutral-900 to-[#7B1E3B]/20 p-6 rounded-2xl border border-neutral-800">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Admin Control Center</h1>
          <p className="text-xs text-neutral-400">
            Manage orders, product inventory, categories & system settings
            {lastUpdated && <span className="text-neutral-500"> · Updated {lastUpdated}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold rounded-xl border border-neutral-700 transition-all flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href="/admin/sell"
            className="px-4 py-2.5 bg-[#7B1E3B] hover:bg-[#651828] text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-2"
          >
            <Receipt className="w-4 h-4" />
            Sell Generator
          </a>
          <a
            href="/admin/products"
            className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold rounded-xl border border-neutral-700 transition-all flex items-center gap-2"
          >
            <Package className="w-4 h-4" />
            + Add Product
          </a>
          <a
            href="/admin/orders"
            className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold rounded-xl border border-neutral-700 transition-all flex items-center gap-2"
          >
            <ShoppingCart className="w-4 h-4" />
            Orders ({stats?.orders?.pending || 0} Pending)
          </a>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold rounded-xl border border-neutral-700 transition-all flex items-center gap-2"
          >
            <ArrowUpRight className="w-4 h-4" />
            View Store
          </a>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Revenue"
          value={`৳${stats.revenue.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          subtitle={`৳${stats.revenue.monthly.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} this month`}
          icon={DollarSign}
          trend={stats.revenue.growth}
          color="bg-[#7B1E3B]"
        />
        <StatCard
          title="Total Orders"
          value={stats.orders.total.toLocaleString()}
          subtitle={`${stats.orders.monthly} this month · ${stats.orders.pending} pending`}
          icon={ShoppingCart}
          color="bg-blue-600"
        />
        <StatCard
          title="Products"
          value={stats.products.total.toLocaleString()}
          subtitle={`${stats.products.lowStock} low stock · ${stats.products.outOfStock} out of stock`}
          icon={Package}
          color="bg-emerald-600"
        />
        <StatCard
          title="Customers"
          value={stats.customers.total.toLocaleString()}
          subtitle={`${stats.customers.new} new this month`}
          icon={Users}
          color="bg-purple-600"
        />
      </div>

      {/* Today at a glance */}
      <div>
        <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wide flex items-center gap-2 mb-3">
          <CalendarDays className="w-4 h-4 text-primary-400" /> Today
        </h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl px-5 py-4">
            <p className="text-xs text-neutral-400">Revenue today</p>
            <p className="text-xl font-bold text-white mt-1">
              {taka((stats.today?.revenue || 0) + (stats.offlineSales?.today || 0))}
            </p>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Online {taka(stats.today?.revenue)} · Shop {taka(stats.offlineSales?.today)}
            </p>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl px-5 py-4">
            <p className="text-xs text-neutral-400">Online orders today</p>
            <p className="text-xl font-bold text-white mt-1">{stats.today?.orders || 0}</p>
            <p className="text-[11px] text-neutral-500 mt-0.5">{stats.orders.monthly} this month</p>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl px-5 py-4">
            <p className="text-xs text-neutral-400">Shop sales today</p>
            <p className="text-xl font-bold text-emerald-400 mt-1">
              {stats.offlineSales?.todayCount || 0} sale{stats.offlineSales?.todayCount === 1 ? '' : 's'}
            </p>
            <p className="text-[11px] text-neutral-500 mt-0.5">{taka(stats.offlineSales?.today)} in shop</p>
          </div>
          <a
            href="/admin/orders"
            className={`rounded-2xl px-5 py-4 border transition-colors ${stats.orders.pending > 0 ? 'bg-amber-500/10 border-amber-500/30 hover:border-amber-500/50' : 'bg-neutral-900 border-neutral-800 hover:border-neutral-700'}`}
          >
            <p className="text-xs text-neutral-400">Pending orders</p>
            <p className={`text-xl font-bold mt-1 ${stats.orders.pending > 0 ? 'text-amber-400' : 'text-white'}`}>
              {stats.orders.pending}
            </p>
            <p className="text-[11px] text-neutral-500 mt-0.5">{stats.orders.pending > 0 ? 'Tap to review & ship' : 'All caught up'}</p>
          </a>
        </div>
      </div>

      {/* Offline Shop Sales */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-neutral-400 uppercase tracking-wide flex items-center gap-2">
            <Receipt className="w-4 h-4 text-primary-400" /> Offline Shop Sales
          </h3>
          <a href="/admin/sell" className="text-sm text-primary-400 hover:text-primary-300 flex items-center gap-1">
            Open Sell Generator <ArrowUpRight className="w-3 h-3" />
          </a>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            title="Offline Sales Today"
            value={taka(stats.offlineSales?.today)}
            subtitle={`${stats.offlineSales?.todayCount || 0} sale${stats.offlineSales?.todayCount === 1 ? '' : 's'} today`}
            icon={Banknote}
            color="bg-emerald-600"
          />
          <StatCard
            title="Offline Sales This Month"
            value={taka(stats.offlineSales?.monthly)}
            subtitle="Included in total revenue above"
            icon={Receipt}
            color="bg-teal-600"
          />
          <StatCard
            title="Offline Sales (All Time)"
            value={taka(stats.offlineSales?.total)}
            subtitle={`${stats.offlineSales?.totalCount || 0} total shop sales recorded`}
            icon={DollarSign}
            color="bg-[#7B1E3B]"
          />
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Chart */}
        <div className="lg:col-span-2 bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <h3 className="text-lg font-semibold text-white">Revenue Overview</h3>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-4 text-xs text-neutral-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ef6c2e]" /> Online revenue
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#14b8a6]" /> Shop sales
                </span>
              </div>
              <div className="flex items-center gap-1 bg-neutral-800 border border-neutral-700 rounded-lg p-1">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => changeRange(d)}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${rangeDays === d ? 'bg-[#7B1E3B] text-white' : 'text-neutral-400 hover:text-white'}`}
                  >
                    {d}D
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const rows = [
                    ['Date', 'Online revenue (BDT)', 'Shop sales (BDT)', 'Orders'],
                    ...revenueChartData.map((d) => [d.date, d.revenue, d.offline, d.orders]),
                  ];
                  const csv = rows.map((r) => r.join(',')).join('\n');
                  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `revenue-last-${rangeDays}-days.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg text-xs font-semibold text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            </div>
          </div>
          {revenueChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={revenueChartData}>
                <defs>
                  <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef6c2e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#ef6c2e" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="offlineGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                <XAxis dataKey="date" stroke="#525252" tick={{ fontSize: 12 }} />
                <YAxis stroke="#525252" tick={{ fontSize: 12 }} tickFormatter={(v) => `৳${v}`} />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#ef6c2e"
                  strokeWidth={2}
                  fill="url(#revenueGradient)"
                  name="revenue"
                />
                <Area
                  type="monotone"
                  dataKey="offline"
                  stroke="#14b8a6"
                  strokeWidth={2}
                  fill="url(#offlineGradient)"
                  name="offline"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[300px] text-neutral-500">
              No revenue data yet
            </div>
          )}
        </div>

        {/* Orders by Status */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <h3 className="text-lg font-semibold text-white mb-6">Orders by Status</h3>
          {ordersByStatusData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={ordersByStatusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {ordersByStatusData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#171717',
                      border: '1px solid #262626',
                      borderRadius: '8px',
                      color: '#fff',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-4">
                {ordersByStatusData.map((item, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="text-neutral-400">{item.name}</span>
                    </div>
                    <span className="text-white font-medium">{item.value}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-[300px] text-neutral-500">
              No orders yet
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Orders */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-white">Recent Orders</h3>
            <a href="/admin/orders" className="text-sm text-primary-400 hover:text-primary-300 flex items-center gap-1">
              View all <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
          {stats.recentOrders.length > 0 ? (
            <div className="space-y-3">
              {stats.recentOrders.map((order) => (
                <a
                  key={order._id}
                  href={`/admin/orders?open=${order._id}`}
                  className="flex items-center justify-between p-3 rounded-xl bg-neutral-800/50 hover:bg-neutral-800 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-neutral-700 flex items-center justify-center">
                      <ShoppingCart className="w-5 h-5 text-neutral-400" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">{order.orderNumber}</p>
                      <p className="text-xs text-neutral-500">
                        {order.user?.name || order.shippingAddress?.firstName || 'Guest'} ·{' '}
                        {new Date(order.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-white">
                      ৳{order.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </p>
                    <span
                      className="inline-block text-xs px-2 py-0.5 rounded-full font-medium"
                      style={{
                        backgroundColor: `${STATUS_COLORS[order.status]}20`,
                        color: STATUS_COLORS[order.status],
                      }}
                    >
                      {order.status}
                    </span>
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center h-48 text-neutral-500">
              No orders yet
            </div>
          )}
        </div>

        {/* Recent Offline Sales */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-white">Recent Offline Sales</h3>
            <a href="/admin/sell" className="text-sm text-primary-400 hover:text-primary-300 flex items-center gap-1">
              Sell Generator <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
          {recentSales.length > 0 ? (
            <div className="space-y-3">
              {recentSales.map((sale) => (
                <div
                  key={sale._id}
                  className="flex items-center justify-between p-3 rounded-xl bg-neutral-800/50 hover:bg-neutral-800 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-neutral-700 flex items-center justify-center flex-shrink-0">
                      <Receipt className="w-5 h-5 text-neutral-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">{sale.saleNumber}</p>
                      <p className="text-xs text-neutral-500 truncate">
                        {(sale.items || []).map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {sale.customer?.name ? `${sale.customer.name} · ` : ''}
                        {new Date(sale.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-semibold text-white">{taka(sale.total)}</p>
                    <span className="inline-block text-xs px-2 py-0.5 rounded-full font-medium bg-neutral-700 text-neutral-300">
                      {PAYMENT_LABELS[sale.paymentMethod] || sale.paymentMethod || 'Cash'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-48 text-neutral-500 gap-2">
              <p>No offline sales yet</p>
              <a href="/admin/sell" className="text-sm text-primary-400 hover:text-primary-300">
                Record your first shop sale
              </a>
            </div>
          )}
        </div>

        {/* Top Products + Category Distribution */}
        <div className="space-y-6">
          {/* Top Products */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Top Selling Products</h3>
            {stats.topProducts.length > 0 ? (
              <div className="space-y-3">
                {stats.topProducts.map((product, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-primary-500/10 text-primary-400 text-xs font-bold flex items-center justify-center">
                        {i + 1}
                      </span>
                      <span className="text-sm text-white truncate max-w-[200px]">{product.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-medium text-white">{product.totalSold} sold</span>
                      <span className="text-xs text-neutral-500 ml-2">
                        ৳{product.revenue.toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center h-32 text-neutral-500">
                No sales data yet
              </div>
            )}
          </div>

          {/* Category Distribution */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Category Distribution</h3>
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={categoryData} layout="vertical">
                  <XAxis type="number" stroke="#525252" tick={{ fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#525252"
                    tick={{ fontSize: 12 }}
                    width={80}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#171717',
                      border: '1px solid #262626',
                      borderRadius: '8px',
                      color: '#fff',
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={20}>
                    {categoryData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-32 text-neutral-500">
                No products yet
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Recent Activity</h3>
              <a href="/admin/audit-log" className="text-sm text-primary-400 hover:text-primary-300 flex items-center gap-1">
                View all <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
            {recentActivity.length > 0 ? (
              <div className="space-y-3">
                {recentActivity.map((log) => (
                  <div key={log._id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-white truncate">
                        <span className="font-mono text-xs text-primary-300">{log.action}</span>{' '}
                        <span className="truncate">{log.entityLabel || log.entityType}</span>
                      </p>
                      <p className="text-xs text-neutral-500">
                        {log.actorName || 'System'} · {log.createdAt ? new Date(log.createdAt).toLocaleString('en-BD') : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center h-24 text-neutral-500 text-sm">
                No recorded activity yet
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Low Stock Panel */}
      {stats.products.lowStock > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              <h3 className="text-lg font-semibold text-amber-400">
                Low Stock — {stats.products.lowStock} item{stats.products.lowStock > 1 ? 's' : ''}
                {stats.products.outOfStock > 0 && (
                  <span className="text-red-400"> · {stats.products.outOfStock} out of stock</span>
                )}
              </h3>
            </div>
            <a href="/admin/inventory" className="text-sm text-amber-300 hover:text-amber-200 flex items-center gap-1">
              Open inventory <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
          {lowStockItems.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {lowStockItems.slice(0, 9).map((item) => {
                const stock = Number(item.stock) || 0;
                const out = stock === 0;
                return (
                  <a
                    key={item._id}
                    href={`/admin/inventory?search=${encodeURIComponent(item.sku || item.name)}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-neutral-900/60 border border-amber-500/10 hover:border-amber-500/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{item.name}</p>
                      <p className="text-xs text-neutral-500 font-mono">{item.sku || '—'}</p>
                    </div>
                    <span
                      className={`flex-shrink-0 text-xs font-bold px-2.5 py-1 rounded-full ${out ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-300'}`}
                    >
                      {out ? 'Out of stock' : `${stock} left`}
                    </span>
                  </a>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-amber-200/70">
              Restock soon to avoid sold-out listings on the storefront.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
