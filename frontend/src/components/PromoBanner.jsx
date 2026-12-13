'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import api from '../lib/api';
import { liveBanners } from '../lib/image';
import BannerMedia from './BannerMedia';
import { useBannerRotation } from '../hooks/useBannerRotation';

// The mid-page promo band. Content is managed in Admin → Banners with
// position "Promo Banner"; when none is configured the original
// Sale Archive artwork remains as the fallback.
export default function PromoBanner({ onShopSale }) {
  const router = useRouter();
  const [banners, setBanners] = useState([]);
  // Multiple promo banners rotate every 4 seconds.
  const [bannerIndex, setBannerIndex] = useBannerRotation(banners.length);
  const banner = banners[bannerIndex] || null;

  useEffect(() => {
    (async () => {
      try {
        const data = await api.getBanners({ position: 'promo', isActive: 'true' });
        const live = liveBanners(data);
        if (live.length) setBanners(live);
      } catch {
        // Keep the fallback promo if the API is unreachable.
      }
    })();
  }, []);

  const hasMedia = banner?.image || banner?.videoUrl;

  const handleClick = () => {
    if (banner?.link) {
      if (/^https?:\/\//i.test(banner.link)) {
        window.open(banner.link, '_blank', 'noopener,noreferrer');
      } else {
        router.push(banner.link);
      }
      return;
    }
    onShopSale?.();
  };

  // Text is optional per banner: only fields the admin actually filled in are
  // shown — no invented copy layered over an uploaded banner image.
  const eyebrow = banner?.subtitle || '';
  const title = banner?.title || '';
  const body = banner?.description || '';
  const buttonText = banner?.buttonText || '';
  const hasText = Boolean(eyebrow || title || body || buttonText);

  return (
    <section className="bg-white pb-8 sm:pb-10">
      <div className="container">
        {hasMedia ? (
          <div
            className={`group relative overflow-hidden rounded-3xl aspect-[4/3] sm:aspect-auto sm:h-96 bg-primary-950 ${banner.link ? 'cursor-pointer' : ''}`}
            onClick={banner.link ? handleClick : undefined}
            role={banner.link ? 'link' : undefined}
            aria-label={banner.link ? (title || 'Promotion') : undefined}
          >
            <BannerMedia key={banner._id || bannerIndex} banner={banner} sizes="(max-width: 1280px) 100vw, 1280px" className="object-cover h-full w-full" mobileClassName="object-cover object-center h-full w-full" />
            {/* No gradient/blur over uploaded banner media — text (only when
                the admin filled it in) sits directly on the image. */}
            {hasText && (
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 max-w-xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)]">
                {eyebrow && <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#d9c3a0]">{eyebrow}</p>}
                {title && (
                  <h3 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white mt-3 leading-[1.05]">
                    {title}
                  </h3>
                )}
                {body && <p className="text-white/85 mt-3 text-sm sm:text-base leading-relaxed">{body}</p>}
                {buttonText && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleClick(); }}
                    className="mt-6 inline-flex items-center gap-3 bg-[#f4ece0] text-primary-950 px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.22em] hover:bg-white transition-colors duration-200"
                  >
                    {buttonText}
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            )}
            {banners.length > 1 && (
              <div className="absolute bottom-4 right-5 sm:bottom-6 sm:right-8 flex items-center gap-1.5">
                {banners.map((b, i) => (
                  <button
                    key={b._id || i}
                    type="button"
                    aria-label={`Show promo ${i + 1}: ${b.title || ''}`}
                    onClick={(e) => { e.stopPropagation(); setBannerIndex(i); }}
                    className={`h-1.5 rounded-full transition-all ${i === bannerIndex ? 'w-7 bg-[#d9c3a0]' : 'w-3 bg-white/40 hover:bg-white/70'}`}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-800 via-primary-900 to-primary-950 px-6 py-12 sm:px-12 sm:py-16">
            <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#d9c3a0]/10 blur-2xl" />
            <div className="absolute -left-10 -bottom-20 w-56 h-56 rounded-full bg-white/5 blur-2xl" />
            <div className="relative max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#d9c3a0]">{eyebrow}</p>
              <h3 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white mt-3 leading-[1.05]">
                {title}
              </h3>
              <p className="text-white/70 mt-3 text-sm sm:text-base leading-relaxed">
                {body}
              </p>
              <button
                onClick={handleClick}
                className="group mt-7 inline-flex items-center gap-3 bg-[#f4ece0] text-primary-950 px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.22em] hover:bg-white transition-colors duration-200"
              >
                {buttonText}
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
