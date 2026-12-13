'use client';

import React, { useEffect, useRef } from 'react';
import Image from 'next/image';
import { getImageUrl, bannerMediaType } from '../lib/image';

// Renders one banner's media: an autoplaying muted looping <video> for video
// banners, Next <Image> otherwise. Pair with useBannerRotation() to cycle
// through multiple banners every BANNER_ROTATE_MS (4s).
export default function BannerMedia({ banner, sizes, className = 'object-cover', priority = false, poster }) {
  const videoRef = useRef(null);
  const type = bannerMediaType(banner);
  const videoSrc = banner?.videoUrl ? getImageUrl(banner.videoUrl) : '';
  const imageSrc = banner?.image ? getImageUrl(banner.image) : '';

  // Browsers sometimes refuse autoplay when the element mounts muted via JSX;
  // explicitly (re)play so rotating video slides actually move.
  useEffect(() => {
    if (type !== 'video') return undefined;
    const video = videoRef.current;
    if (!video) return undefined;
    const tryPlay = () => { video.play().catch(() => {}); };
    tryPlay();
    video.addEventListener('canplay', tryPlay);
    return () => video.removeEventListener('canplay', tryPlay);
  }, [type, videoSrc]);

  if (type === 'video' && videoSrc) {
    return (
      <video
        ref={videoRef}
        key={videoSrc}
        src={videoSrc}
        poster={poster || (imageSrc || undefined)}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        className={`h-full w-full ${className}`}
      />
    );
  }

  if (imageSrc) {
    return (
      <Image
        src={imageSrc}
        alt={banner?.title || ''}
        fill
        sizes={sizes}
        priority={priority}
        className={className}
      />
    );
  }

  return null;
}
