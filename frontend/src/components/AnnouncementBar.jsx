'use client';

import React, { useState, useEffect } from 'react';
import { X, Truck, Gift, Percent } from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';

const DEFAULT_ANNOUNCEMENTS = [
  { icon: <Gift className="w-3.5 h-3.5" />, text: 'New Members Get 15% Off First Order', highlight: 'Sign Up' },
  { icon: <Percent className="w-3.5 h-3.5" />, text: 'Spring Sale — Up to 40% Off Select Items', highlight: 'View Deals' },
];

const AnnouncementBar = () => {
  const settings = useSiteSettings();
  const announcements = settings.announcement
    ? [{ icon: <Gift className="w-3.5 h-3.5" />, text: settings.announcement, highlight: '' }]
    : DEFAULT_ANNOUNCEMENTS;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    if (isDismissed || announcements.length < 2) return undefined;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % announcements.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [isDismissed, announcements.length]);

  if (isDismissed) return null;

  const current = announcements[currentIndex];

  return (
    <div className="bg-primary-950 text-cream relative overflow-hidden">
      <div className="container">
        <div className="flex items-center justify-center py-2 gap-3">
          <div className="flex items-center gap-2 text-champagne">
            {current.icon}
          </div>
          <p className="text-[11px] sm:text-xs font-medium tracking-wide text-cream/90">
            {current.text}
          </p>
          {current.highlight && (
            <a
              href="#"
              className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-champagne underline underline-offset-4 hover:text-cream transition-colors duration-200"
            >
              {current.highlight}
            </a>
          )}

          {/* Dot indicators */}
          <div className="hidden sm:flex items-center gap-1.5 ml-3">
            {announcements.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentIndex(i)}
                aria-label={`Show announcement ${i + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === currentIndex ? 'bg-champagne w-4' : 'bg-white/30 hover:bg-white/50'
                }`}
              />
            ))}
          </div>

          {/* Dismiss */}
          <button
            onClick={() => setIsDismissed(true)}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-cream/50 hover:text-cream transition-colors duration-200"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AnnouncementBar;
