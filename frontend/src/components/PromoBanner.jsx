'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';

export default function PromoBanner({ onShopSale }) {
  return (
    <section className="bg-white dark:bg-neutral-950 pb-14 sm:pb-20">
      <div className="container">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-800 via-primary-900 to-primary-950 px-6 py-12 sm:px-12 sm:py-16">
          <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#d9c3a0]/10 blur-2xl" />
          <div className="absolute -left-10 -bottom-20 w-56 h-56 rounded-full bg-white/5 blur-2xl" />
          <div className="relative max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#d9c3a0]">Limited time</p>
            <h3 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white mt-3 leading-[1.05]">
              The Sale Archive
            </h3>
            <p className="text-white/70 mt-3 text-sm sm:text-base leading-relaxed">
              Past-season leather icons at special prices — while stock lasts. Same craftsmanship, friendlier tags.
            </p>
            <button
              onClick={onShopSale}
              className="group mt-7 inline-flex items-center gap-3 bg-[#f4ece0] text-primary-950 px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.22em] hover:bg-white transition-colors duration-200"
            >
              Shop the sale
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
