'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { productVariants, primaryImageOf, colorSwatchOf } from '../../lib/image';

// Bulk barcode printing with per-colour x size choice. Each product expands
// into one row per colour x size variant (its own unique barcode); tick the
// exact variants and set labels per variant (default = its stock, 1-100).
// Selection map: `${productId}|${color}|${size}` -> quantity.
const clampQty = (v) => Math.max(1, Math.min(parseInt(v, 10) || 1, 100));
const stockQty = (v) => clampQty(v.stock > 0 ? v.stock : 1);
const variantKey = (product, variant) => `${product._id}|${variant.color || ''}|${variant.size || ''}`;
const variantLabel = (variant) => [variant.color, variant.size].filter(Boolean).join(' / ') || 'Default';

export default function BulkPrintModal({
  products = [],
  selectedProducts = {},
  onSelectionChange,
  onClose,
  onPrint,
  loading = false,
  imageBaseUrl = '',
}) {
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState(() => new Set());

  // Expand products that already have a selection, else the first product.
  useEffect(() => {
    const preselected = products
      .filter((p) => Object.keys(selectedProducts).some((k) => k === p._id || k.startsWith(`${p._id}|`)))
      .map((p) => p._id);
    setExpanded(new Set(preselected.length ? preselected : products.slice(0, 1).map((p) => p._id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setSelection = (updater) => {
    onSelectionChange(typeof updater === 'function' ? updater(selectedProducts) : updater);
  };

  const toggleKey = (key, qty) => {
    setSelection((prev) => {
      const next = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = qty;
      return next;
    });
  };

  const toggleMany = (entries) => {
    setSelection((prev) => {
      const next = { ...prev };
      const allSelected = entries.every((e) => next[e.key]);
      entries.forEach((e) => {
        if (allSelected) delete next[e.key];
        else if (!next[e.key]) next[e.key] = e.qty;
      });
      return next;
    });
  };

  const setQty = (key, qty) => {
    setSelection((prev) => ({ ...prev, [key]: clampQty(qty) }));
  };

  const totalLabels = useMemo(
    () => Object.values(selectedProducts).reduce((a, b) => a + clampQty(b), 0),
    [selectedProducts]
  );
  const selectedCount = Object.keys(selectedProducts).length;
  const pages = Math.ceil(totalLabels / 48);
  const q = filter.trim().toLowerCase();

  const visibleProducts = useMemo(() => {
    if (!q) return products;
    return products.filter((p) => {
      if (p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q)) return true;
      return productVariants(p).some(
        (v) => (v.barcode || '').toLowerCase().includes(q) || variantLabel(v).toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, q]);

  const toggleExpanded = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const groupCheck = (entries) => {
    const sel = entries.filter((e) => selectedProducts[e.key]).length;
    return { checked: sel === entries.length && entries.length > 0, indeterminate: sel > 0 && sel < entries.length };
  };

  const thumb = (product) => {
    const img = primaryImageOf(product);
    if (!img) return null;
    return <img src={img.startsWith('http') ? img : `${imageBaseUrl}${img}`} alt="" className="w-full h-full object-cover" />;
  };

  const renderVariantRow = (product, variant) => {
    const key = variantKey(product, variant);
    const selected = !!selectedProducts[key];
    const qty = selectedProducts[key] ?? stockQty(variant);
    const label = variantLabel(variant);
    return (
      <div
        key={key}
        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg border transition-colors ${selected ? 'bg-primary-500/10 border-primary-500/50' : 'bg-neutral-800/40 border-neutral-800'}`}
      >
        <input
          type="checkbox"
          checked={selected}
          onChange={() => toggleKey(key, stockQty(variant))}
          className="w-4 h-4 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500 cursor-pointer flex-shrink-0"
          title={`Print ${label} barcodes`}
        />
        {(variant.color || variant.size) && (
          <span
            className="w-3.5 h-3.5 rounded-full border border-neutral-600 flex-shrink-0"
            style={{ backgroundColor: colorSwatchOf(variant.color || '') }}
            title={variant.color || ''}
          />
        )}
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium truncate ${selected ? 'text-white' : 'text-neutral-300'}`}>
            {label}
            {variant.stock === 0 && <span className="ml-2 text-[10px] font-bold text-red-400">OUT OF STOCK</span>}
          </p>
          <p className="text-neutral-500 text-[11px] font-mono truncate" title={variant.barcode}>
            {variant.barcode || '—'}
          </p>
        </div>
        <span
          className={`text-xs font-bold flex-shrink-0 ${variant.stock === 0 ? 'text-red-400' : variant.stock <= 10 ? 'text-yellow-400' : 'text-green-400'}`}
          title="In stock"
        >
          {variant.stock} in stock
        </span>
        <input
          type="number"
          min="1"
          max="100"
          disabled={!selected}
          value={qty}
          onChange={(e) => setQty(key, e.target.value)}
          className="w-[70px] px-2 py-1.5 bg-neutral-700 border border-neutral-600 rounded-lg text-white text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-40 flex-shrink-0"
          title="Labels to print for this variant"
        />
        <button
          type="button"
          disabled={!selected || variant.stock <= 0}
          onClick={() => setQty(key, stockQty(variant))}
          className="text-[11px] font-medium text-neutral-400 hover:text-primary-300 disabled:opacity-30 flex-shrink-0"
          title="Print one label per piece in stock"
        >
          ×stock
        </button>
      </div>
    );
  };


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-3xl p-6 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Printer className="w-5 h-5 text-primary-400" />
            Bulk Print Barcodes
          </h2>
          <button onClick={onClose} className="text-neutral-400 hover:text-white transition-colors" aria-label="Close">
            <X className="w-6 h-6" />
          </button>
        </div>

        <p className="text-sm text-neutral-400 mb-4">
          Expand a product and tick the exact <span className="text-neutral-200 font-medium">colour × size</span> variants to
          print — each variant has its own unique barcode. Quantity defaults to that variant&apos;s stock.
          48 barcodes with price per A4 page.
        </p>

        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by product, colour, size or barcode…"
            className="flex-1 px-3.5 py-2.5 bg-neutral-800 border border-neutral-700 rounded-xl text-white text-sm placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
          <button
            type="button"
            onClick={() => onSelectionChange({})}
            disabled={selectedCount === 0}
            className="px-3.5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white text-sm font-medium rounded-xl disabled:opacity-40"
          >
            Clear
          </button>
        </div>

        <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
          {visibleProducts.map((product) => {
            const variants = productVariants(product);
            const entries = variants.map((v) => ({ key: variantKey(product, v), qty: stockQty(v) }));
            const groups = [];
            variants.forEach((v) => {
              let g = groups.find((x) => x.color === (v.color || ''));
              if (!g) {
                g = { color: v.color || '', variants: [] };
                groups.push(g);
              }
              g.variants.push(v);
            });
            const hasVariants = variants.some((v) => v.color || v.size);
            const productCheck = groupCheck(entries);
            const isOpen = !!q || expanded.has(product._id);
            return (
              <div
                key={product._id}
                className={`rounded-xl border transition-colors ${productCheck.checked || productCheck.indeterminate ? 'bg-neutral-800 border-primary-500/60' : 'bg-neutral-800/50 border-neutral-700'}`}
              >
                <div className="flex items-center gap-3 p-3">
                  <input
                    type="checkbox"
                    ref={(el) => { if (el) el.indeterminate = productCheck.indeterminate; }}
                    checked={productCheck.checked}
                    onChange={() => toggleMany(entries)}
                    className="w-4 h-4 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500 cursor-pointer flex-shrink-0"
                    title={hasVariants ? 'Select all colour × size variants of this product' : 'Select this product'}
                  />
                  <div className="w-10 h-10 bg-neutral-700 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden">
                    {thumb(product) || <span className="text-sm font-bold text-neutral-500">{product.name?.charAt(0) || 'P'}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-white font-medium truncate">{product.name}</p>
                    <p className="text-neutral-500 text-xs font-mono truncate">
                      {product.sku || '—'} · ৳{Number(product.price || 0).toLocaleString('en-BD')}
                      {hasVariants && ` · ${variants.length} variant(s)`}
                    </p>
                  </div>
                  {hasVariants && (
                    <button
                      type="button"
                      onClick={() => toggleExpanded(product._id)}
                      className="flex items-center gap-1 text-xs font-medium text-neutral-400 hover:text-white flex-shrink-0"
                    >
                      {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      {isOpen ? 'Hide sizes' : 'Choose colour & size'}
                    </button>
                  )}
                </div>


                {isOpen && (
                  <div className="px-3 pb-3 space-y-3">
                    {groups.map((group) => {
                      const groupEntries = group.variants.map((v) => ({ key: variantKey(product, v), qty: stockQty(v) }));
                      const gc = groupCheck(groupEntries);
                      const sized = group.variants.some((v) => v.size);
                      // Show a colour header when there are several colours, or a
                      // single sized colour (so "Black" labels its sizes).
                      const showHeader = hasVariants && (groups.length > 1 || sized);
                      const productMatches = !q || product.name?.toLowerCase().includes(q) || (product.sku || '').toLowerCase().includes(q);
                      return (
                        <div key={group.color || '__default'}>
                          {showHeader && (
                            <div className="flex items-center gap-2 mb-1.5 px-0.5">
                              <input
                                type="checkbox"
                                ref={(el) => { if (el) el.indeterminate = gc.indeterminate; }}
                                checked={gc.checked}
                                onChange={() => toggleMany(groupEntries)}
                                className="w-3.5 h-3.5 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500 cursor-pointer"
                                title={group.color ? `Select all sizes for ${group.color}` : 'Select all'}
                              />
                              {group.color && (
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-neutral-600"
                                  style={{ backgroundColor: colorSwatchOf(group.color) }}
                                />
                              )}
                              <span className="text-xs font-bold uppercase tracking-wide text-neutral-300">
                                {group.color || 'Default'}
                              </span>
                              <span className="text-[11px] text-neutral-500">
                                ({group.variants.reduce((a, v) => a + (Number(v.stock) || 0), 0)} in stock)
                              </span>
                            </div>
                          )}
                          <div className="space-y-1.5">
                            {group.variants
                              .filter((v) => productMatches || variantLabel(v).toLowerCase().includes(q) || (v.barcode || '').toLowerCase().includes(q))
                              .map((v) => renderVariantRow(product, v))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {visibleProducts.length === 0 && (
          <div className="text-center py-8 text-neutral-500">
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>{q ? `No products or variants match “${filter}”.` : 'No products on this page — add a product first, then print its barcode here.'}</p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 mt-6 pt-4 border-t border-neutral-800">
          <div className="text-sm text-neutral-400">
            <span className="text-white font-semibold">{selectedCount}</span> variant(s) selected ·{' '}
            <span className="text-white font-semibold">{totalLabels}</span> total barcode(s)
            {totalLabels > 0 && <span className="text-neutral-500"> ({pages} A4 page{pages > 1 ? 's' : ''})</span>}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 text-neutral-400 hover:text-white font-medium rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading || selectedCount === 0}
              onClick={() => {
                const items = Object.entries(selectedProducts).flatMap(([key, quantity]) => {
                  const [id, color, size] = key.split('|');
                  const product = products.find((p) => p._id === id);
                  if (!product) return [];
                  const item = { id, sku: product.sku, name: product.name, price: product.price, quantity: clampQty(quantity) };
                  if (color) item.color = color;
                  if (size) item.size = size;
                  return [item];
                });
                if (items.length) onPrint(items);
              }}
              className="px-6 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              {loading ? 'Generating...' : 'Generate & Print'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

