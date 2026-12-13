'use client';

import React, { useEffect, useRef } from 'react';
import Image from 'next/image';
import { getImageUrl, bannerMediaType, mobileBannerMediaType, hasMobileBannerMedia } from '../lib/image';

// Renders one banner's media: an autoplaying muted looping <video> for video
// banners, Next <Image> otherwise. Pair with useBannerRotation() to cycle
// through multiple banners every BANNER_ROTATE_MS (4s).
//
// Responsive art direction: wide desktop artwork (usually ~16:9) loses both
// side edges when `object-cover` fills a narrow phone frame. Banners may
// therefore carry an optional second, portrait file for phones
// (Admin → Banners → "Mobile image/video"): below the sm breakpoint that
// file is shown instead. When no mobile file was uploaded, phones get the
// desktop artwork with object-contain — the WHOLE image stays visible and
// nothing is ever cropped away there. (Parent must be position:relative.)
function SingleMedia({ type, videoSrc, imageSrc, alt, sizes, className, priority, poster }) {
  const videoRef = useRef(null);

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
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className={className}
      />
    );
  }

  return null;
}

export default function BannerMedia({
  banner,
  sizes,
  className = 'object-cover',
  mobileClassName,
  priority = false,
  poster,
}) {
  const type = bannerMediaType(banner);
  const videoSrc = banner?.videoUrl ? getImageUrl(banner.videoUrl) : '';
  const imageSrc = banner?.image ? getImageUrl(banner.image) : '';
  const alt = banner?.title || '';

  if (!banner) return null;

  // Phone-only artwork uploaded in Admin → Banners. Shown below sm; the
  // desktop file takes over from sm up. `hidden`/`sm:block` are display
  // utilities — they never fight the object-* fit classes.
  if (hasMobileBannerMedia(banner)) {
    const mobileType = mobileBannerMediaType(banner);
    const mobileVideoSrc = banner.mobileVideoUrl ? getImageUrl(banner.mobileVideoUrl) : '';
    const mobileImageSrc = banner.mobileImage ? getImageUrl(banner.mobileImage) : '';
    const mobileClass = mobileClassName || className;
    return (
      <>
        <span className="absolute inset-0 sm:hidden">
          <SingleMedia
            type={mobileType}
            videoSrc={mobileVideoSrc}
            imageSrc={mobileImageSrc}
            alt={alt}
            sizes={sizes}
            className={mobileClass}
            priority={priority}
            poster={poster}
          />
        </span>
        <span className="absolute inset-0 hidden sm:block">
          <SingleMedia
            type={type}
            videoSrc={videoSrc}
            imageSrc={imageSrc}
            alt={alt}
            sizes={sizes}
            className={className}
            priority={priority}
            poster={poster}
          />
        </span>
      </>
    );
  }

  // No phone artwork: on phones keep the whole image visible (no side
  // cropping). Implemented as two stacked layers because one element can't
  // switch object-fit at a breakpoint — the mobile layer is hidden from sm.
  return (
    <>
      <span className="absolute inset-0 sm:hidden">
        <SingleMedia
          type={type}
          videoSrc={videoSrc}
          imageSrc={imageSrc}
          alt={alt}
          sizes={sizes}
          className="h-full w-full object-contain object-center"
          priority={priority}
          poster={poster}
        />
      </span>
      <span className="absolute inset-0 hidden sm:block">
        <SingleMedia
          type={type}
          videoSrc={videoSrc}
          imageSrc={imageSrc}
          alt={alt}
          sizes={sizes}
          className={className}
          priority={priority}
          poster={poster}
        />
      </span>
    </>
  );
}
