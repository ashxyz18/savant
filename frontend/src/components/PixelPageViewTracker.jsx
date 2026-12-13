'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

// Fires a Meta Pixel PageView on every client-side navigation (App Router
// page changes don't reload the document). The first load is covered by the
// base snippet's own PageView, so this skips exactly that first render.
export default function PixelPageViewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!pathname || typeof window === 'undefined' || typeof window.fbq !== 'function') return;
    if (window.__metaPixelBootstrapped) {
      window.fbq('track', 'PageView');
    } else {
      window.__metaPixelBootstrapped = true;
    }
    // Include the query string (product pages are /products/view?id=...).
    window.__metaPixelLastUrl = `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ''}`;
  }, [pathname, searchParams]);

  return null;
}
