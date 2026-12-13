// Shared Meta Pixel "test event" detection.
//
// Events Manager > Test Events issues a test code (e.g. TEST80177). When a
// visitor arrives with ?test_code=<code> in the URL, every pixel event sent
// during that session is tagged with test_code=<code> so it shows up in the
// Test Events tab. The code is remembered in sessionStorage so SPA
// navigations (which drop the query string) keep tagging events too.
const TEST_CODE_PARAM = 'test_code';
const STORAGE_KEY = 'savant_meta_test_code';

export function getMetaPixelTestCode() {
  if (typeof window === 'undefined') return null;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get(TEST_CODE_PARAM);
    if (fromUrl) {
      try { window.sessionStorage.setItem(STORAGE_KEY, fromUrl); } catch {}
      return fromUrl;
    }
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

// Options object for fbq('track', event, params, options) — the 4th argument
// carries { test_code } per Meta's Test Events implementation. Returns null
// when not in a test session (callers then use the plain 2/3-arg form).
export function metaPixelTestOptions() {
  const code = getMetaPixelTestCode();
  return code ? { test_code: code } : null;
}

// Fire an event with the test options attached when in a test session.
// No-ops until the pixel (window.fbq) has loaded. Import from here in
// client components rather than from components/MetaPixel.jsx (a server
// component that renders the base snippet).
//   eventID (optional) — 4th fbq argument slot for deduplication with the
//   Conversions API; merged with { test_code } when both are present.
export function trackMetaPixel(event, params, eventID) {
  if (typeof window === 'undefined' || typeof window.fbq !== 'function') return;
  const options = metaPixelTestOptions();
  const opts = {};
  if (options) Object.assign(opts, options);
  if (eventID) opts.eventID = eventID;
  const hasOpts = Object.keys(opts).length > 0;
  if (params && hasOpts) window.fbq('track', event, params, opts);
  else if (params) window.fbq('track', event, params);
  else if (hasOpts) window.fbq('track', event, {}, opts);
  else window.fbq('track', event);
}
