'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Search, X, ArrowRight, Loader2 } from 'lucide-react';
import api from '../lib/api';
import { trackSearch } from '../lib/metaPixelEvents';
import { getImageUrl } from '../lib/image';
import { productUrl } from '../lib/routes';
import { formatBDT } from '../lib/format';

export default function SearchOverlay({ open, onClose }) {
  const router = useRouter();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setSearched(false);
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      const onKey = (e) => { if (e.key === 'Escape') onClose(); };
      document.addEventListener('keydown', onKey);
      document.body.style.overflow = 'hidden';
      return () => {
        clearTimeout(t);
        document.removeEventListener('keydown', onKey);
        document.body.style.overflow = '';
      };
    }
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    // Meta Pixel: Search once per distinct debounced query.
    trackSearch(q);
    const t = setTimeout(async () => {
      try {
        const data = await api.getProducts({ search: q, limit: 6, sort: 'featured' });
        // Public API already excludes hidden categories (e.g. fragrances);
        // filter defensively for older cached responses.
        setResults((data.products || []).filter((p) => p.category !== 'fragrances'));
        setSearched(true);
      } catch {
        setResults([]);
        setSearched(true);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, open]);

  if (!open) return null;

  const goToProduct = (id) => {
    onClose();
    router.push(productUrl(id));
  };

  const seeAll = () => {
    const q = query.trim();
    if (!q) return;
    onClose();
    router.push(`/?search=${encodeURIComponent(q)}`);
    setTimeout(() => {
      document.getElementById('product-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 350);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="mx-auto mt-20 sm:mt-28 w-[calc(100%-2rem)] max-w-2xl bg-white  border border-neutral-200  rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-down"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-neutral-200 ">
          <Search className="w-5 h-5 text-neutral-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') seeAll(); }}
            placeholder="Search bags, belts, wallets…"
            className="flex-1 bg-transparent text-neutral-900  placeholder-neutral-400 focus:outline-none text-base"
          />
          {loading && <Loader2 className="w-5 h-5 text-neutral-400 animate-spin" />}
          <button onClick={onClose} aria-label="Close search" className="p-1 rounded-lg hover:bg-neutral-100  transition-colors">
            <X className="w-5 h-5 text-neutral-500" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto">
          {results.map((p) => (
            <button
              key={p._id}
              onClick={() => goToProduct(p._id)}
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-neutral-50  transition-colors text-left"
            >
              <div className="w-12 h-12 rounded-lg bg-neutral-100  overflow-hidden shrink-0">
                {p.images?.[0] ? (
                  <Image src={getImageUrl(p.images[0])} alt="" width={48} height={48} className="w-full h-full object-contain" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-neutral-400 font-bold">{p.name?.charAt(0) || 'S'}</div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-neutral-900  truncate">{p.name}</p>
                <p className="text-xs text-neutral-500 truncate">{p.sku || p.category}</p>
              </div>
              <span className="text-sm font-bold text-primary-900 ">{formatBDT(p.price)}</span>
            </button>
          ))}

          {searched && !loading && results.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-neutral-500">
              Nothing found for “{query.trim()}”. Try “bag”, “belt” or “leather”.
            </p>
          )}
          {!searched && !loading && (
            <p className="px-4 py-6 text-center text-sm text-neutral-400">Start typing to search the shop…</p>
          )}
        </div>

        {results.length > 0 && (
          <button
            onClick={seeAll}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 border-t border-neutral-200  text-sm font-semibold text-primary-900  hover:bg-neutral-50  transition-colors"
          >
            See all results for “{query.trim()}” <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
