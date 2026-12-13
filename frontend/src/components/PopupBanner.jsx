'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight, X } from 'lucide-react';
import api from '../lib/api';
import { getImageUrl, isBannerLive } from '../lib/image';
import BannerMedia from './BannerMedia';

// One-time-per-session promo popup, managed in Admin → Banners (position: Popup).
export default function PopupBanner() {
  const router = useRouter();
  const [banner, setBanner] = useState(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer;
    (async () => {
      try {
        const banners = await api.getBanners({ position: 'popup', isActive: 'true' });
        const live = (banners || []).find(isBannerLive);
        if (!live) return;
        if (sessionStorage.getItem(`savant-popup-${live._id}`)) return;
        setBanner(live);
        timer = setTimeout(() => setVisible(true), 1200);
      } catch {
        // Popup is decorative — stay quiet when the API is unreachable.
      }
    })();
    return () => clearTimeout(timer);
  }, []);

  const dismiss = () => {
    if (banner?._id) {
      try {
        sessionStorage.setItem(`savant-popup-${banner._id}`, '1');
      } catch {}
    }
    setVisible(false);
  };

  const handleClick = () => {
    const link = banner?.link;
    dismiss();
    if (!link) return;
    if (/^https?:\/\//i.test(link)) {
      window.open(link, '_blank', 'noopener,noreferrer');
    } else {
      router.push(link);
    }
  };

  if (!visible || !banner) return null;

  const body = banner.description || banner.subtitle || '';

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-primary-950/70 backdrop-blur-sm" onClick={dismiss} />
      <div className="relative bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl" role="dialog" aria-modal="true" aria-label={banner.title || 'Promotion'}>
        <button
          type="button"
          onClick={dismiss}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 transition-colors"
          aria-label="Close promotion"
        >
          <X className="w-5 h-5" />
        </button>
        {(banner.image || banner.videoUrl) && (
          <div
            className={`relative aspect-[16/9] sm:h-48 sm:aspect-auto ${banner.link ? 'cursor-pointer' : ''}`}
            onClick={banner.link ? handleClick : undefined}
            role={banner.link ? 'link' : undefined}
            aria-label={banner.link ? (banner.title || 'Promotion') : undefined}
            title={banner.link ? 'Open promotion' : undefined}
          >
            <BannerMedia banner={banner} sizes="(max-width: 640px) 100vw, 448px" className="object-cover h-full w-full" mobileClassName="object-cover object-center h-full w-full" />
          </div>
        )}
        <div className="p-6 sm:p-8 text-center">
          {banner.subtitle && (
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-primary-700">{banner.subtitle}</p>
          )}
          {banner.title && (
            <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 mt-2 leading-tight">
              {banner.title}
            </h3>
          )}
          {body && <p className="text-neutral-600 text-sm mt-3 leading-relaxed">{body}</p>}
          <div className="flex items-center justify-center gap-3 mt-6">
            <button
              type="button"
              onClick={handleClick}
              className="group inline-flex items-center gap-2 bg-primary-900 text-white px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] hover:bg-primary-800 transition-colors"
            >
              {banner.buttonText || 'Shop now'}
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="text-neutral-500 hover:text-neutral-800 text-sm font-medium transition-colors"
            >
              Maybe later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
