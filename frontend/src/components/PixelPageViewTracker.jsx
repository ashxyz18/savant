'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { metaPixelTestOptions } from '../lib/metaPixelTest';

// Fires a Meta Pixel PageView on every client-side navigation (App Router
// page changes don't reload the document). The first load is covered by the
// base snippet's own PageView, so this skips exactly that first render —
// UNLESS the visit carries ?test_code=… (Test Events session): the base
// snippet's PageView can't carry the code, so this first render re-sends
// PageView with { test_code } in the options (4th fbq argument) so the
// event appears in Events Manager > Test Events.
export default function PixelPageViewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!pathname || typeof window === 'undefined' || typeof window.fbq !== 'function') return;
    const options = metaPixelTestOptions();
    if (!window.__metaPixelBootstrapped) {
      window.__metaPixelBootstrapped = true;
      if (options) window.fbq('track', 'PageView', {}, options);
    } else if (options) {
      window.fbq('track', 'PageView', {}, options);
    } else {
      window.fbq('track', 'PageView');
    }
    // Include the query string (product pages are /products/view?id=...).
    window.__metaPixelLastUrl = `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ''}`;
  }, [pathname, searchParams]);

  return null;
}
