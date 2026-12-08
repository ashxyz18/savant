'use client';

import React, { useRef, useState, useEffect } from 'react';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { getImageUrl } from '../lib/image';

const TILES = [
  { slug: 'men', label: "Men's", blurb: 'Wallets · Belts · Bags' },
  { slug: 'women', label: "Women's", blurb: 'Handbags · Clutches' },
  { slug: 'dresses', label: 'Dresses', blurb: 'Everyday & occasion' },
  { slug: 'fragrances', label: 'Fragrances', blurb: 'Signature scents' },
  { slug: 'backpacks', label: 'Backpacks', blurb: 'Commute & travel' },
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

  return (
    <section ref={ref} className="py-14 sm:py-20 bg-neutral-50 dark:bg-neutral-950">
      <div className="container">
        <div className={`mb-8 sm:mb-10 transition-all duration-500 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="flex items-center gap-3 mb-2">
            <span className="block h-px w-8 bg-[#b98a44]" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#b98a44]">Shop by category</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900 dark:text-white">
            Find your piece
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          {TILES.map((tile, i) => {
            const img = categoryImages[tile.slug];
            return (
              <button
                key={tile.slug}
                onClick={() => onSelect?.(tile.slug)}
                className={`group relative overflow-hidden rounded-2xl text-left aspect-[4/3] lg:aspect-[3/4] bg-primary-950 transition-all duration-500 ${
                  i === TILES.length - 1 ? 'col-span-2 lg:col-span-1 aspect-[8/3] lg:aspect-[3/4]' : ''
                } ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
                style={{ transitionDelay: `${i * 70}ms` }}
              >
                {img ? (
                  <Image
                    src={getImageUrl(img)}
                    alt={tile.label}
                    fill
                    sizes="(max-width: 1024px) 50vw, 20vw"
                    className="object-cover opacity-90 transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-primary-900 via-primary-950 to-black" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4">
                  <p className="font-display text-lg sm:text-xl font-bold text-white leading-tight">{tile.label}</p>
                  <p className="text-[11px] text-white/70 mt-0.5">{tile.blurb}</p>
                  <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#e8d5b5] opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    Explore <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
