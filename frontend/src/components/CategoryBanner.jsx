'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import api from '../lib/api';
import { liveBanners } from '../lib/image';
import BannerMedia from './BannerMedia';
import { useBannerRotation } from '../hooks/useBannerRotation';

// Banner strip shown above the product grid while a category filter is
// active. Managed in Admin → Banners (position: Category Page).
export default function CategoryBanner({ activeFilter }) {
  const router = useRouter();
  const [banners, setBanners] = useState([]);
  // Multiple category banners rotate every 4 seconds.
  const [bannerIndex, setBannerIndex] = useBannerRotation(banners.length);
  const banner = banners[bannerIndex] || null;

  useEffect(() => {
    (async () => {
      try {
        const data = await api.getBanners({ position: 'category', isActive: 'true' });
        const live = liveBanners(data);
        if (live.length) setBanners(live);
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
          {(banner.image || banner.videoUrl) && (
            <BannerMedia key={banner._id || bannerIndex} banner={banner} sizes="(max-width: 1280px) 100vw, 1280px" className="object-cover h-full w-full" />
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
            {banners.length > 1 && (
              <div className="absolute bottom-4 right-5 sm:bottom-5 sm:right-8 flex items-center gap-1.5">
                {banners.map((b, i) => (
                  <button
                    key={b._id || i}
                    type="button"
                    aria-label={`Show banner ${i + 1}: ${b.title || ''}`}
                    onClick={() => setBannerIndex(i)}
                    className={`h-1.5 rounded-full transition-all ${i === bannerIndex ? 'w-7 bg-[#d9c3a0]' : 'w-3 bg-white/40 hover:bg-white/70'}`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
