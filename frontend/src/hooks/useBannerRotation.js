'use client';

import { useEffect, useRef, useState } from 'react';
import { BANNER_ROTATE_MS } from '../lib/image';

// Cycles an index through `count` banners every BANNER_ROTATE_MS (4s).
// Pauses while the page is hidden. Returns [index, setIndex] so manual
// dot/arrow controls can also drive it (resetting the timer is automatic
// because the effect depends on index).
export function useBannerRotation(count) {
  const [index, setIndex] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!count || count < 2) return undefined;
    timerRef.current = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % count);
    }, BANNER_ROTATE_MS);
    return () => clearInterval(timerRef.current);
  }, [count, index]);

  useEffect(() => {
    if (index >= count) setIndex(0);
  }, [count, index]);

  return [index, setIndex];
}

export default useBannerRotation;
