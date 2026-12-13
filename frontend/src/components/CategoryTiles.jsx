'use client';

import React, { useRef, useState, useEffect } from 'react';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { getImageUrl } from '../lib/image';

// Fragrances is hidden from the storefront (data/admin untouched) — see
// HIDDEN_CATEGORY_SLUGS in src/app/page.jsx. Re-add its tile to unhide.
const TILES = [
  { slug: 'women', label: "Women's", blurb: 'Handbags · Clutches', chips: ['Handbags', 'Totes', 'Clutches', 'Wallets'] },
  { slug: 'men', label: "Men's", blurb: 'Wallets · Belts · Bags', chips: ['Wallets', 'Belts', 'Bags', 'Accessories'] },
  { slug: 'dresses', label: 'Dresses', blurb: 'Everyday & occasion', chips: ['Casual', 'Party', 'Maxi'] },
  { slug: 'backpacks', label: 'Backpacks', blurb: 'Commute & travel', chips: ['Laptop', 'Travel', 'Casual'] },
];

export default function CategoryTiles({ categoryImages = {}, onSelect }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.unobserve(el);
  }, []);

  const renderTile = (tile, i, wide = false) => {
    const img = categoryImages[tile.slug];
    return (
      <button
        key={tile.slug}
        type="button"
        onClick={() => onSelect?.(tile.slug)}
        className={`group relative overflow-hidden rounded-2xl text-left bg-primary-950 transition-all duration-500 ${
          wide ? 'aspect-[16/10] sm:aspect-[16/9]' : 'aspect-[4/3]'
        } ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
        style={{ transitionDelay: `${i * 70}ms` }}
      >
        {img ? (
          <Image
            src={getImageUrl(img)}
            alt={tile.label}
            fill
            sizes={wide ? '(max-width: 1024px) 100vw, 50vw' : '(max-width: 1024px) 50vw, 33vw'}
            className="object-cover opacity-90 transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-primary-900 via-primary-950 to-black" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
          <p className={`font-display font-bold text-white leading-tight ${wide ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'}`}>
            {tile.label}
          </p>
          <p className="text-[11px] text-white/70 mt-0.5">{tile.blurb}</p>
          {tile.chips && (
            <div className="hidden sm:flex flex-wrap gap-1.5 mt-2.5">
              {tile.chips.map((chip) => (
                <span key={chip} className="text-[10px] font-medium px-2 py-1 rounded-full bg-white/15 text-white backdrop-blur-sm border border-white/20">
                  {chip}
                </span>
              ))}
            </div>
          )}
          <span className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider bg-[#f4ece0] text-primary-950 px-3.5 py-2 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            Buy Now <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>
      </button>
    );
  };

  return (
    <section ref={ref} className="py-12 sm:py-16 bg-neutral-50">
      <div className="container">
        <div className={`flex items-end justify-between gap-4 mb-6 sm:mb-8 transition-all duration-500 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className="block h-px w-8 bg-[#b98a44]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#b98a44]">Shop by collection</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900">
              Collections
            </h2>
          </div>
          <p className="hidden md:block text-sm text-neutral-500 max-w-xs text-right">
            Curated lines for her, for him, and every journey in between.
          </p>
        </div>

        {/* Wide Women / Men takeover cards (Gootipa-style), then the rest */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-3 sm:mb-4">
          {TILES.slice(0, 2).map((tile, i) => renderTile(tile, i, true))}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {TILES.slice(2).map((tile, i) => renderTile(tile, i + 2))}
        </div>
      </div>
    </section>
  );
}
