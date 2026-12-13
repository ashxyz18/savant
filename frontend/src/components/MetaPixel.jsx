import React, { Suspense } from 'react';
import Script from 'next/script';
import PixelPageViewTracker from './PixelPageViewTracker';

// Meta Pixel (Facebook) — pixel ID below. Server component: the base
// snippet (fbevents.js + fbq('init') + fbq('track', 'PageView')) renders
// into the HTML on every page via next/script, and PixelPageViewTracker
// (client) fires PageView on subsequent navigations. The noscript <img>
// fallback lives in the root layout next to this component.
const PIXEL_ID = '1155239563576805';

export const META_PIXEL_ID = PIXEL_ID;

// Event helper for other components (e.g. checkout can fire
// trackMetaPixel('Purchase', { ... })). No-ops until the pixel has loaded.
export function trackMetaPixel(event, params) {
  if (typeof window === 'undefined' || typeof window.fbq !== 'function') return;
  if (params) window.fbq('track', event, params);
  else window.fbq('track', event);
}

export default function MetaPixel() {
  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${PIXEL_ID}');fbq('track','PageView');`}
      </Script>
      {/* useSearchParams requires a Suspense boundary during prerender */}
      <Suspense fallback={null}>
        <PixelPageViewTracker />
      </Suspense>
    </>
  );
}
