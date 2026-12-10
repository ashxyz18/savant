'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import api from '../lib/api';
import { getImageUrl } from '../lib/image';

const isBannerLive = (b) => {
  const now = Date.now();
  return (!b.startDate || new Date(b.startDate).getTime() <= now)
    && (!b.endDate || new Date(b.endDate).getTime() >= now);
};

// Banner strip shown above the product grid while a category filter is
// active. Managed in Admin → Banners (position: Category Page).
export default function CategoryBanner({ activeFilter }) {
  const router = useRouter();
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const banners = await api.getBanners({ position: 'category', isActive: 'true' });
        const live = (banners || []).find(isBannerLive);
        if (live) setBanner(live);
      } catch {
        // Decorative — stay quiet when the API is unreachable.
      }
    })();
  }, []);

  if (!banner || !activeFilter || activeFilter === 'all') return null;

  const handleClick = () => {
    const link = banner.link;
    if (!link) return;
    if (/^https?:\/\//i.test(link)) {
      window.open(link, '_blank', 'noopener,noreferrer');
    } else {
      router.push(link);
    }
  };

  const body = banner.description || banner.subtitle || '';

  return (
    <section className="bg-white pb-6">
      <div className="container">
        <div className="group relative overflow-hidden rounded-3xl h-44 sm:h-56 bg-primary-950">
          {banner.image && (
            <Image src={getImageUrl(banner.image)} alt={banner.title || ''} fill sizes="(max-width: 1280px) 100vw, 1280px" className="object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-primary-950/90 via-primary-950/50 to-transparent" />
          <div className="relative h-full flex flex-col justify-center px-6 sm:px-10 max-w-xl">
            {banner.subtitle && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#d9c3a0]">{banner.subtitle}</p>
            )}
            <h3 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white mt-2 leading-tight">
              {banner.title}
            </h3>
            {body && <p className="text-white/75 mt-2 text-sm leading-relaxed line-clamp-2">{body}</p>}
            {(banner.buttonText || banner.link) && (
              <button
                type="button"
                onClick={handleClick}
                className="mt-4 inline-flex w-fit items-center gap-2 bg-[#f4ece0] text-primary-950 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-white transition-colors"
              >
                {banner.buttonText || 'Shop now'}
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
