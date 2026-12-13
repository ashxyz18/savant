'use client';

import React, { useRef, useState, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import ProductCard from './ProductCard';

// Gootipa-style "Bestseller Products" block: a 4-column grid on desktop and a
// GrabGo-style drag-scroll row on mobile. "Show All products" jumps to the
// shop grid below.

export default function FeaturedRow({ products = [], onQuickView }) {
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
      { threshold: 0.08 }
    );
    observer.observe(el);
    return () => observer.unobserve(el);
  }, []);

  if (!products.length) return null;

  const showAll = () => {
    document.getElementById('product-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section ref={ref} className="py-12 sm:py-16 bg-white overflow-hidden">
      <div className="container">
        <div className={`flex items-end justify-between gap-4 mb-6 sm:mb-8 transition-all duration-500 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className="block h-px w-8 bg-[#b98a44]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#b98a44]">Customer favourites</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900">
              Bestseller Products
            </h2>
          </div>
          <button
            type="button"
            onClick={showAll}
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-primary-900 hover:gap-2.5 transition-all whitespace-nowrap"
          >
            Show All products <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Desktop grid (Gootipa-style) */}
        <div className={`hidden lg:grid lg:grid-cols-4 gap-5 transition-all duration-500 ${visible ? 'opacity-100' : 'opacity-0'}`}>
          {products.slice(0, 8).map((product) => (
            <ProductCard key={product._id} product={product} onQuickView={onQuickView} />
          ))}
        </div>

        {/* Mobile/tablet drag-scroll row (GrabGo-style) */}
        <div className={`lg:hidden transition-all duration-500 ${visible ? 'opacity-100' : 'opacity-0'}`}>
          <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 -mx-4 px-4 snap-x snap-mandatory scrollbar-hide cursor-grab active:cursor-grabbing select-none">
            {products.map((product) => (
              <div key={product._id} className="snap-start shrink-0 w-[220px] sm:w-[260px]">
                <ProductCard product={product} onQuickView={onQuickView} />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={showAll}
            className="mt-3 inline-flex sm:hidden items-center gap-1.5 text-sm font-semibold text-primary-900"
          >
            Show All products <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
