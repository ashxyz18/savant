'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import api from '../../lib/api';
import { ConfirmProvider } from '../../components/admin/ConfirmDialog';
import {
  LayoutDashboard,
  Package,
  Package2,
  ShoppingCart,
  Tags,
  Image,
  Award,
  MessageSquare,
  Mail,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Bell,
  Settings,
  Receipt,
  Search,
  CheckCheck,
  AlertTriangle,
  Users,
  BadgePercent,
  ScrollText,
  Megaphone,
} from 'lucide-react';
import toast from 'react-hot-toast';

const NAV_GROUPS = [
  {
    label: 'Manage',
    items: [
      { label: 'Dashboard', icon: LayoutDashboard, href: '/admin' },
      { label: 'Products', icon: Package, href: '/admin/products' },
      { label: 'Inventory', icon: Package2, href: '/admin/inventory', badgeKey: 'lowStock' },
      { label: 'Orders', icon: ShoppingCart, href: '/admin/orders', badgeKey: 'pendingOrders' },
      { label: 'Customers', icon: Users, href: '/admin/customers' },
    ],
  },
  {
    label: 'Sell',
    items: [
      { label: 'Sell Generator', icon: Receipt, href: '/admin/sell' },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { label: 'Banners', icon: Image, href: '/admin/banners' },
      { label: 'Brands', icon: Award, href: '/admin/brands' },
      { label: 'Categories', icon: Tags, href: '/admin/categories' },
      { label: 'Coupons', icon: BadgePercent, href: '/admin/coupons' },
      { label: 'Ads Manager', icon: Megaphone, href: '/admin/ads' },
    ],
  },
  {
    label: 'Support',
    items: [
      { label: 'Chats', icon: MessageSquare, href: '/admin/chats', badgeKey: 'unreadChats' },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Email', icon: Mail, href: '/admin/email' },
      { label: 'Settings', icon: Settings, href: '/admin/settings' },
      { label: 'Audit Log', icon: ScrollText, href: '/admin/audit-log' },
    ],
  },
];

const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items);

const NOTIFICATION_ICONS = {
  order: ShoppingCart,
  chat: MessageSquare,
  lowstock: AlertTriangle,
  system: Bell,
};

function NotificationsBell({ summary, onSummaryChange }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.getNotifications({ limit: 15 });
      setItems(data.notifications || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const openNotification = async (n) => {
    if (!n.isRead) {
      try {
        await api.markNotificationRead(n._id);
        setItems((prev) => prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
        onSummaryChange?.();
      } catch {
        // Non-fatal: still navigate.
      }
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  const markAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
      onSummaryChange?.();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const unread = summary?.unread || 0;

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative p-2.5 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition-all"
        title="Notifications"
        aria-label="Notifications"
      >
        <Bell className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#7B1E3B] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-neutral-900">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-[min(92vw,380px)] bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl overflow-hidden z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800">
            <p className="text-white font-semibold text-sm">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs text-primary-400 hover:text-primary-300 flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[380px] overflow-y-auto">
            {loading ? (
              <p className="text-neutral-400 text-sm text-center py-8">Loading…</p>
            ) : items.length === 0 ? (
              <p className="text-neutral-500 text-sm text-center py-8">No notifications yet</p>
            ) : (
              items.map((n) => {
                const Icon = NOTIFICATION_ICONS[n.type] || Bell;
                return (
                  <button
                    key={n._id}
                    type="button"
                    onClick={() => openNotification(n)}
                    className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-neutral-800/70 transition-colors ${n.isRead ? 'opacity-60' : ''}`}
                  >
                    <span className="w-9 h-9 rounded-xl bg-neutral-800 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Icon className="w-4 h-4 text-primary-400" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">{n.title}</span>
                        {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#7B1E3B] flex-shrink-0" />}
                      </span>
                      <span className="block text-xs text-neutral-400 truncate mt-0.5">{n.message}</span>
                      <span className="block text-[11px] text-neutral-500 mt-1">
                        {new Date(n.createdAt).toLocaleString('en-BD')}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function GlobalSearch({ inputRef, autoFocus = false }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      const q = query.trim();
      const [productsRes, ordersRes, chatsRes] = await Promise.allSettled([
        api.getProducts({ search: q, isActive: null, limit: 5 }),
        api.getOrders({ search: q, limit: 5 }),
        api.getAllChats({ status: 'open', limit: 20 }),
      ]);
      const products = productsRes.status === 'fulfilled' ? (productsRes.value.products || []) : [];
      const orders = ordersRes.status === 'fulfilled' ? (ordersRes.value.orders || []) : [];
      let chats = [];
      if (chatsRes.status === 'fulfilled') {
        const list = chatsRes.value.chats || [];
        const lower = q.toLowerCase();
        chats = list.filter((c) =>
          (c.userName || '').toLowerCase().includes(lower)
          || (c.userEmail || '').toLowerCase().includes(lower)
          || (c.subject || '').toLowerCase().includes(lower)
        ).slice(0, 5);
      }
      setResults({ products, orders, chats });
      setOpen(true);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const go = (href) => {
    setOpen(false);
    setQuery('');
    router.push(href);
  };

  const hasResults = results && (results.products.length || results.orders.length || results.chats.length);

  return (
    <div className="relative w-full" ref={wrapRef}>
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        autoFocus={autoFocus}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => { if (results) setOpen(true); }}
        onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
        placeholder="Search products, orders, chats…  (Ctrl+K)"
        className="w-full pl-10 pr-4 py-2.5 bg-neutral-800/80 border border-neutral-700/60 rounded-xl text-sm text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
      />
      {open && query.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl overflow-hidden z-50 max-h-[420px] overflow-y-auto">
          {!results ? (
            <p className="text-neutral-400 text-sm text-center py-6">Searching…</p>
          ) : !hasResults ? (
            <p className="text-neutral-500 text-sm text-center py-6">No results for “{query.trim()}”</p>
          ) : (
            <>
              {results.products.length > 0 && (
                <div>
                  <p className="px-4 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-neutral-500">Products</p>
                  {results.products.map((p) => (
                    <button key={p._id} type="button" onClick={() => go(`/admin/products?search=${encodeURIComponent(p.sku || p.name)}`)} className="w-full text-left px-4 py-2 hover:bg-neutral-800 transition-colors">
                      <span className="block text-sm text-white truncate">{p.name}</span>
                      <span className="block text-xs text-neutral-500">{p.sku || '—'} · stock {p.stock ?? 0}</span>
                    </button>
                  ))}
                </div>
              )}
              {results.orders.length > 0 && (
                <div>
                  <p className="px-4 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-neutral-500">Orders</p>
                  {results.orders.map((o) => (
                    <button key={o._id} type="button" onClick={() => go(`/admin/orders?open=${o._id}`)} className="w-full text-left px-4 py-2 hover:bg-neutral-800 transition-colors">
                      <span className="block text-sm text-white">{o.orderNumber}</span>
                      <span className="block text-xs text-neutral-500">
                        {o.shippingAddress?.firstName || ''} {o.shippingAddress?.lastName || ''} · {o.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {results.chats.length > 0 && (
                <div className="pb-2">
                  <p className="px-4 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-neutral-500">Chats</p>
                  {results.chats.map((c) => (
                    <button key={c._id} type="button" onClick={() => go(`/admin/chats?open=${c._id}`)} className="w-full text-left px-4 py-2 hover:bg-neutral-800 transition-colors">
                      <span className="block text-sm text-white truncate">{c.userName}</span>
                      <span className="block text-xs text-neutral-500 truncate">{c.subject || c.lastMessage || ''}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminLayout({ children }) {
  const { user, isAdmin, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [summary, setSummary] = useState(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const desktopSearchRef = useRef(null);

  const isLoginPage = pathname === '/admin/login';

  useEffect(() => {
    if (!loading && !isLoginPage && (!user || !isAdmin)) {
      router.push('/admin/login');
    }
  }, [user, isAdmin, loading, isLoginPage, router]);

  const fetchSummary = useCallback(async () => {
    try {
      const data = await api.getNotificationSummary();
      setSummary(data);
    } catch {
      // Bell/badges are decorative when the API is unreachable.
    }
  }, []);

  useEffect(() => {
    if (!user || !isAdmin || isLoginPage) return undefined;
    fetchSummary();
    const id = setInterval(() => {
      if (!document.hidden) fetchSummary();
    }, 30000);
    return () => clearInterval(id);
  }, [user, isAdmin, isLoginPage, fetchSummary, pathname]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        desktopSearchRef.current?.focus();
        desktopSearchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return null;
  }

  const handleLogout = () => {
    logout();
    router.push('/admin/login');
    toast.success('Logged out successfully');
  };

  const badgeFor = (item) => (item.badgeKey ? summary?.[item.badgeKey] || 0 : 0);

  return (
    <div className="min-h-screen flex admin-light-mode bg-slate-50 text-slate-900">
      <ConfirmProvider>
        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/60 z-40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed lg:static inset-y-0 left-0 z-50 w-72 bg-neutral-900 border-r border-neutral-800 transform transition-transform duration-300 lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex flex-col h-full">
            {/* Logo */}
            <div className="flex items-center justify-between p-6 border-b border-neutral-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-[#7B1E3B] to-[#501224] rounded-xl flex items-center justify-center shadow-md shadow-[#7B1E3B]/30">
                  <span className="text-white font-bold text-xl">S</span>
                </div>
                <div>
                  <span className="font-display text-xl font-bold text-white tracking-wider">SAVANT</span>
                  <p className="text-xs text-neutral-400 font-medium">Admin Control Center</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden text-neutral-400 hover:text-white"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation */}
            <nav className="flex-1 p-4 space-y-4 overflow-y-auto">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">
                    {group.label}
                  </p>
                  <div className="space-y-1.5">
                    {group.items.map((item) => {
                      const isActive = pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href));
                      const badge = badgeFor(item);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setSidebarOpen(false)}
                          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all duration-200 ${
                            isActive
                              ? 'bg-[#7B1E3B] text-white shadow-lg shadow-[#7B1E3B]/25 font-semibold'
                              : 'text-neutral-400 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          <item.icon className="w-5 h-5 flex-shrink-0" />
                          <span className="flex-1">{item.label}</span>
                          {badge > 0 ? (
                            <span className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${isActive ? 'bg-white/25 text-white' : 'bg-[#7B1E3B] text-white'}`}>
                              {badge > 99 ? '99+' : badge}
                            </span>
                          ) : isActive ? (
                            <ChevronRight className="w-4 h-4 opacity-70" />
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            {/* User section */}
            <div className="p-4 border-t border-neutral-800">
              <div className="flex items-center gap-3 px-4 py-3 mb-2">
                <div className="w-10 h-10 bg-gradient-to-br from-[#7B1E3B] to-[#501224] rounded-full flex items-center justify-center text-white font-bold">
                  {user?.name?.charAt(0) || 'A'}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
                  <p className="text-xs text-neutral-500 truncate">{user?.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-red-400 hover:bg-red-500/10 transition-all duration-200"
              >
                <LogOut className="w-5 h-5" />
                <span className="font-medium">Sign Out</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main content */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top bar */}
          <header className="sticky top-0 z-30 bg-neutral-900/90 backdrop-blur-xl border-b border-neutral-800/80">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="lg:hidden text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 flex-shrink-0"
                  aria-label="Open menu"
                >
                  <Menu className="w-6 h-6" />
                </button>
                <h1 className="text-lg font-bold text-white hidden md:block flex-shrink-0">
                  {FLAT_NAV.find((item) => pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href)))?.label || 'Dashboard'}
                </h1>
                <div className="hidden md:block flex-1 max-w-md ml-2">
                  <GlobalSearch inputRef={desktopSearchRef} />
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((v) => !v)}
                  className="md:hidden p-2.5 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition-all"
                  aria-label="Search"
                >
                  <Search className="w-5 h-5" />
                </button>
                <a
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800/80 hover:bg-neutral-800 border border-neutral-700/60 transition-all shadow-sm"
                >
                  <span>Live Store</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                </a>

                <NotificationsBell summary={summary} onSummaryChange={fetchSummary} />

                <button
                  type="button"
                  onClick={() => router.push('/admin/settings')}
                  className="p-2.5 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition-all"
                  title="Admin Settings"
                  aria-label="Admin settings"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
            </div>
            {mobileSearchOpen && (
              <div className="md:hidden px-4 pb-3">
                <GlobalSearch autoFocus />
              </div>
            )}
          </header>

          {/* Page content */}
          <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
            {children}
          </main>
        </div>
      </ConfirmProvider>
    </div>
  );
}
