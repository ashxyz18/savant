'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../../lib/api';
import { getImageUrl } from '../../../lib/image';
import { formatBDT } from '../../../lib/format';
import {
  Search, Plus, Minus, X, Receipt, Printer, Undo2, CheckCircle2, Loader2, Package,
} from 'lucide-react';
import toast from 'react-hot-toast';

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bkash', label: 'bKash' },
  { value: 'nagad', label: 'Nagad' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
];

const paymentLabel = (value) =>
  PAYMENT_METHODS.find((m) => m.value === value)?.label || value || 'Cash';

export default function AdminSellPage() {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // cart: { [productId]: { product, quantity, price } } — price is the unit
  // price charged in the shop (defaults to the website price, editable here).
  const [cart, setCart] = useState({});
  const [discount, setDiscount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [lastSale, setLastSale] = useState(null);
  const [recentSales, setRecentSales] = useState([]);
  const [summary, setSummary] = useState(null);
  const [undoingId, setUndoingId] = useState(null);
  const searchTimer = useRef(null);

  const loadResults = useCallback(async (q) => {
    try {
      setSearching(true);
      const data = await api.getProducts({
        search: q || undefined,
        isActive: null,
        sort: 'name',
        order: 'asc',
        limit: 30,
      });
      // Only products that are actually on the shelf can be sold.
      setResults((data.products || []).filter((p) => Number(p.stock) > 0));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSearching(false);
    }
  }, []);

  const loadRecentSales = useCallback(async () => {
    try {
      const data = await api.getSales({ limit: 10 });
      setRecentSales(data.sales || []);
      setSummary(data.summary || null);
    } catch {
      // Recent sales are supplementary — the generator stays usable offline.
    }
  }, []);

  useEffect(() => {
    loadResults('');
    loadRecentSales();
  }, [loadResults, loadRecentSales]);

  useEffect(() => {
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => loadResults(search), 300);
    return () => clearTimeout(searchTimer.current);
  }, [search, loadResults]);

  const cartLines = useMemo(() => Object.values(cart), [cart]);
  const subtotal = useMemo(
    () => cartLines.reduce((sum, l) => sum + (Number(l.price) || 0) * l.quantity, 0),
    [cartLines]
  );
  const discountAmount = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const total = subtotal - discountAmount;

  const addToCart = (product) => {
    setCart((prev) => {
      const existing = prev[product._id];
      const quantity = Math.min((existing?.quantity || 0) + 1, Number(product.stock) || 0);
      return {
        ...prev,
        [product._id]: {
          product,
          quantity: Math.max(quantity, 1),
          price: existing?.price ?? Number(product.price) ?? 0,
        },
      };
    });
  };

  const updateQuantity = (id, quantity) => {
    const max = Number(cart[id]?.product.stock) || 0;
    const qty = Math.floor(Number(quantity));
    if (!Number.isFinite(qty) || qty < 1) {
      setCart((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], quantity: Math.min(qty, max) } }));
  };

  const updatePrice = (id, price) => {
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], price } }));
  };

  const removeLine = (id) => {
    setCart((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleGenerateSale = async () => {
    if (cartLines.length === 0) {
      toast.error('Add at least one product to the bill');
      return;
    }
    try {
      setSubmitting(true);
      const sale = await api.createSale({
        items: cartLines.map((l) => ({
          product: l.product._id,
          quantity: l.quantity,
          price: Number(l.price) || 0,
        })),
        discount: discountAmount,
        paymentMethod,
        customer: { name: customerName.trim(), phone: customerPhone.trim() },
        note: note.trim(),
      });
      setLastSale(sale);
      setCart({});
      setDiscount('');
      setCustomerName('');
      setCustomerPhone('');
      setNote('');
      toast.success(`Sale ${sale.saleNumber} generated — website stock updated`);
      loadResults(search);
      loadRecentSales();
    } catch (error) {
      toast.error(error.message);
      loadResults(search);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUndoSale = async (sale) => {
    if (!window.confirm(`Undo sale ${sale.saleNumber}? Stock will be put back on the website.`)) return;
    try {
      setUndoingId(sale._id);
      await api.deleteSale(sale._id);
      toast.success('Sale removed — stock restored');
      if (lastSale?._id === sale._id) setLastSale(null);
      loadResults(search);
      loadRecentSales();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUndoingId(null);
    }
  };

  const printReceipt = (sale) => {
    const escapeHtml = (v) =>
      String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const rows = (sale.items || [])
      .map(
        (item) =>
          `<tr><td>${escapeHtml(item.name)}</td><td style="text-align:center">${escapeHtml(item.quantity)}</td><td style="text-align:right">${escapeHtml(formatBDT(item.price))}</td><td style="text-align:right">${escapeHtml(formatBDT(item.subtotal))}</td></tr>`
      )
      .join('');
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Receipt ${escapeHtml(sale.saleNumber)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #111; margin: 24px; }
  .wrap { max-width: 420px; margin: 0 auto; }
  h1 { text-align: center; font-size: 20px; margin: 0; letter-spacing: 2px; }
  .sub { text-align: center; color: #555; font-size: 12px; margin-top: 4px; }
  hr { border: none; border-top: 1px dashed #999; margin: 14px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 4px 2px; }
  .total { font-size: 16px; font-weight: 700; }
  .meta { font-size: 12px; color: #444; }
  .thanks { text-align: center; font-size: 12px; margin-top: 16px; color: #555; }
</style></head><body><div class="wrap">
  <h1>SAVANT</h1>
  <div class="sub">Offline store receipt</div>
  <hr>
  <div class="meta">
    <div>Sale: <strong>${escapeHtml(sale.saleNumber)}</strong></div>
    <div>Date: ${escapeHtml(new Date(sale.createdAt).toLocaleString('en-BD'))}</div>
    ${sale.customer?.name ? `<div>Customer: ${escapeHtml(sale.customer.name)}${sale.customer?.phone ? ` (${escapeHtml(sale.customer.phone)})` : ''}</div>` : ''}
    <div>Payment: ${escapeHtml(paymentLabel(sale.paymentMethod))}</div>
  </div>
  <hr>
  <table><thead><tr><th style="text-align:left">Item</th><th>Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Amount</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <hr>
  <table>
    <tr><td>Subtotal</td><td style="text-align:right">${escapeHtml(formatBDT(sale.subtotal))}</td></tr>
    ${Number(sale.discount) > 0 ? `<tr><td>Discount</td><td style="text-align:right">−${escapeHtml(formatBDT(sale.discount))}</td></tr>` : ''}
    <tr class="total"><td>Total</td><td style="text-align:right">${escapeHtml(formatBDT(sale.total))}</td></tr>
  </table>
  <div class="thanks">Thank you for shopping at SAVANT</div>
</div>
<script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 500); });</script>
</body></html>`;
    const win = window.open('', '_blank');
    if (!win) {
      toast.error('Allow pop-ups to print the receipt');
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
  };

  const inputClass =
    'w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Receipt className="w-6 h-6 text-primary-400" />
            Sell Generator
          </h1>
          <p className="text-neutral-400 text-sm mt-1">
            Sold something in the shop? Enter it here — stock is deducted and the item is
            removed from the website when it runs out.
          </p>
        </div>
        {summary && (
          <div className="flex items-center gap-3">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl px-5 py-3 text-center">
              <p className="text-xs text-neutral-400">Offline sales today</p>
              <p className="text-lg font-bold text-green-400">{formatBDT(summary.todayTotal)}</p>
              <p className="text-[11px] text-neutral-500">{summary.todayCount} sale{summary.todayCount === 1 ? '' : 's'}</p>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl px-5 py-3 text-center">
              <p className="text-xs text-neutral-400">All offline sales</p>
              <p className="text-lg font-bold text-white">{formatBDT(summary.totalRevenue)}</p>
              <p className="text-[11px] text-neutral-500">{summary.totalCount} sale{summary.totalCount === 1 ? '' : 's'}</p>
            </div>
          </div>
        )}
      </div>

      {/* Success panel */}
      {lastSale && (
        <div className="bg-green-500/10 border border-green-500/40 rounded-2xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-green-400 font-bold">
                <CheckCircle2 className="w-5 h-5" />
                Sale {lastSale.saleNumber} generated — {formatBDT(lastSale.total)}
              </p>
              <p className="text-sm text-neutral-300 mt-1">
                Website stock has been updated. {paymentLabel(lastSale.paymentMethod)}
                {lastSale.customer?.name ? ` · Customer: ${lastSale.customer.name}` : ''}
              </p>
              <ul className="mt-2 space-y-1 text-sm text-neutral-300">
                {(lastSale.items || []).map((item) => (
                  <li key={item.product} className="flex flex-wrap items-center gap-2">
                    <span>{item.name} × {item.quantity}</span>
                    <span className="text-neutral-500">({item.remainingStock} left on website)</span>
                    {item.removedFromStore && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500/20 text-red-400">
                        Removed from website
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => printReceipt(lastSale)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white text-sm font-medium rounded-xl transition-colors"
              >
                <Printer className="w-4 h-4" /> Print receipt
              </button>
              <button
                type="button"
                onClick={() => setLastSale(null)}
                className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Product picker */}
        <div className="lg:col-span-3 bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <div className="relative mb-4">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500" />
            <input
              type="text"
              placeholder="Search products by name or SKU…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} pl-12`}
            />
            {searching && <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500 animate-spin" />}
          </div>
          <p className="text-xs text-neutral-500 mb-3">Only in-stock products are listed. Tap + to add to the bill.</p>
          <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
            {results.length === 0 && !searching && (
              <div className="text-center py-10 text-neutral-500">
                <Package className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <p>No in-stock products found</p>
              </div>
            )}
            {results.map((product) => {
              const inCart = cart[product._id];
              return (
                <div
                  key={product._id}
                  className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${inCart ? 'bg-neutral-800 border-primary-500/60' : 'bg-neutral-800/50 border-neutral-700'}`}
                >
                  <div className="w-12 h-12 bg-neutral-800 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden">
                    {product.images?.[0] ? (
                      <img src={getImageUrl(product.images[0])} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-lg font-bold text-neutral-500">{product.name?.charAt(0) || 'R'}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-medium truncate">{product.name}</p>
                    <p className="text-neutral-500 text-xs font-mono">
                      {product.sku || '—'} · {formatBDT(product.price)} · {product.stock} in stock
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToCart(product)}
                    className="inline-flex items-center gap-1 px-3 py-2 bg-primary-500 hover:bg-primary-600 text-white text-sm font-medium rounded-lg transition-colors flex-shrink-0"
                  >
                    <Plus className="w-4 h-4" /> Add
                    {inCart ? <span className="text-xs opacity-80">×{inCart.quantity}</span> : null}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bill */}
        <div className="lg:col-span-2 bg-neutral-900 border border-neutral-800 rounded-2xl p-5 lg:sticky lg:top-6">
          <h2 className="text-white font-bold text-lg mb-4">Bill</h2>

          {cartLines.length === 0 ? (
            <p className="text-neutral-500 text-sm py-6 text-center">No items yet — add products from the list.</p>
          ) : (
            <div className="space-y-3 mb-4">
              {cartLines.map((line) => (
                <div key={line.product._id} className="p-3 rounded-xl bg-neutral-800/60 border border-neutral-700">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-white font-medium text-sm flex-1 min-w-0 truncate">{line.product.name}</p>
                    <button
                      type="button"
                      onClick={() => removeLine(line.product._id)}
                      className="text-neutral-500 hover:text-red-400 transition-colors flex-shrink-0"
                      title="Remove item"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-neutral-500 text-[11px] mt-0.5">
                    {formatBDT(line.product.price)} on website · {line.product.stock} in stock
                  </p>
                  <div className="flex items-center gap-3 mt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuantity(line.product._id, line.quantity - 1)}
                        className="p-1.5 bg-neutral-700 hover:bg-neutral-600 text-white rounded-lg transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={line.product.stock}
                        value={line.quantity}
                        onChange={(e) => updateQuantity(line.product._id, e.target.value)}
                        className="w-14 px-2 py-1.5 bg-neutral-700 border border-neutral-600 rounded-lg text-white text-center focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                      <button
                        type="button"
                        onClick={() => updateQuantity(line.product._id, line.quantity + 1)}
                        className="p-1.5 bg-neutral-700 hover:bg-neutral-600 text-white rounded-lg transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1 ml-auto">
                      <span className="text-neutral-400 text-xs">৳</span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={line.price}
                        onChange={(e) => updatePrice(line.product._id, e.target.value)}
                        className="w-24 px-2 py-1.5 bg-neutral-700 border border-neutral-600 rounded-lg text-white text-center focus:outline-none focus:ring-2 focus:ring-primary-500"
                        title="Price charged in the shop"
                      />
                    </div>
                    <span className="text-white font-bold text-sm min-w-[76px] text-right">
                      {formatBDT((Number(line.price) || 0) * line.quantity)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3 pt-4 border-t border-neutral-800">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1.5">Discount (৳)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1.5">Payment</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className={inputClass}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1.5">Customer name (optional)</label>
                <input
                  type="text"
                  placeholder="Walk-in"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1.5">Phone (optional)</label>
                <input
                  type="tel"
                  placeholder="01XXXXXXXXX"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1.5">Note (optional)</label>
              <input
                type="text"
                placeholder="e.g. Sold at shop counter 1"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-neutral-800 space-y-1 text-sm">
            <div className="flex justify-between text-neutral-400">
              <span>Subtotal</span><span>{formatBDT(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-neutral-400">
                <span>Discount</span><span>−{formatBDT(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-white text-lg font-bold pt-1">
              <span>Total</span><span>{formatBDT(total)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateSale}
            disabled={submitting || cartLines.length === 0}
            className="w-full mt-4 inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-primary-500 hover:bg-primary-600 text-white font-bold rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Receipt className="w-5 h-5" />}
            {submitting ? 'Generating…' : 'Generate Sale'}
          </button>
          <p className="text-[11px] text-neutral-500 text-center mt-2">
            This deducts stock from the website instantly. Items that sell out are removed from the storefront.
          </p>
        </div>
      </div>

      {/* Recent offline sales */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
        <h2 className="text-white font-bold text-lg mb-1">Recent offline sales</h2>
        <p className="text-neutral-500 text-xs mb-4">Undo puts the stock back on the website and deletes the sale record.</p>
        {recentSales.length === 0 ? (
          <p className="text-neutral-500 text-sm py-4">No offline sales recorded yet.</p>
        ) : (
          <div className="divide-y divide-neutral-800">
            {recentSales.map((sale) => (
              <div key={sale._id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="flex-1 min-w-[220px]">
                  <p className="text-white font-medium text-sm">
                    {sale.saleNumber}
                    <span className="text-neutral-500 font-normal"> · {new Date(sale.createdAt).toLocaleString('en-BD')}</span>
                  </p>
                  <p className="text-neutral-400 text-xs truncate">
                    {(sale.items || []).map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                    {sale.customer?.name ? ` · ${sale.customer.name}` : ''}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-neutral-800 text-neutral-300 border border-neutral-700">
                  {paymentLabel(sale.paymentMethod)}
                </span>
                <span className="text-white font-bold min-w-[90px] text-right">{formatBDT(sale.total)}</span>
                <button
                  type="button"
                  onClick={() => handleUndoSale(sale)}
                  disabled={undoingId === sale._id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/10 border border-red-500/30 rounded-lg transition-colors disabled:opacity-40"
                >
                  {undoingId === sale._id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Undo2 className="w-3.5 h-3.5" />}
                  Undo sale
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
