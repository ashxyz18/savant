'use client';

import React, { useRef, useState, useEffect } from 'react';
import ProductCard from './ProductCard';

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

  return (
    <section ref={ref} className="py-14 sm:py-20 bg-white dark:bg-neutral-950 overflow-hidden">
      <div className="container">
        <div className={`flex items-end justify-between gap-4 mb-8 transition-all duration-500 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className="block h-px w-8 bg-[#b98a44]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#b98a44]">Curated for you</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900 dark:text-white">
              Featured pieces
            </h2>
          </div>
          <p className="hidden md:block text-sm text-neutral-500 dark:text-neutral-400 max-w-xs text-right">
            Our most-loved leather goods — handpicked by the SAVANT studio.
          </p>
        </div>
      </div>

      <div className={`container transition-all duration-500 ${visible ? 'opacity-100' : 'opacity-0'}`}>
        <div className="flex gap-4 overflow-x-auto pb-4 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x snap-mandatory scrollbar-hide">
          {products.map((product) => (
            <div key={product._id} className="snap-start shrink-0 w-[240px] sm:w-[280px]">
              <ProductCard product={product} onQuickView={onQuickView} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
