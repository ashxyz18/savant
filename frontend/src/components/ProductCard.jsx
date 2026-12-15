'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Heart, ShoppingCart, Eye, Check, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { getImageUrl, usableImages, productHasVariants } from '../lib/image';
import { productUrl } from '../lib/routes';
import { formatBDT } from '../lib/format';
import { trackAddToWishlist } from '../lib/metaPixelEvents';
import toast from 'react-hot-toast';

const CARD_IMAGE_WIDTH = 384;
const CARD_IMAGE_HEIGHT = 384;

// Module-scope (stable identity): tries Next.js Image first, falls back to a
// plain <img> if the source host is not in next.config remotePatterns.
const ProductImage = React.memo(({ src, alt, width, height, className, loading }) => {
  const [useFallback, setUseFallback] = useState(false);
  const [imageError, setImageError] = useState(false);

  if (useFallback || imageError) {
    return (
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={`${className} ${imageError ? 'opacity-50' : ''}`}
        loading={loading}
        onError={() => setImageError(true)}
        style={{ objectFit: 'cover' }}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
      className={className}
      loading={loading}
      onError={() => setUseFallback(true)}
    />
  );
});
ProductImage.displayName = 'ProductImage';

const ProductCard = React.memo(({ product, onQuickView }) => {
  const router = useRouter();
  const { addItem, items } = useCart();
  const { has: wishlistHas, toggle: wishlistToggle } = useWishlist();
  const isWishlisted = wishlistHas(product._id);
  const [isHovered, setIsHovered] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);

  const isInCart = useMemo(() => items.some((item) => item.product._id === product._id), [items, product._id]);

  const discount = useMemo(() => product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : product.discount || 0, [product.originalPrice, product.price, product.discount]);
  const savings = useMemo(() => (product.originalPrice && product.originalPrice > product.price)
    ? product.originalPrice - product.price
    : 0, [product.originalPrice, product.price]);
  const isOutOfStock = !product.stock;

  // Drop legacy corrupted gallery entries (e.g. "[" / "]") so the card never
  // renders a broken first photo while real uploads sit later in the array.
  const galleryImages = useMemo(() => usableImages(product.images), [product.images]);
  const hasSecondImage = galleryImages.length > 1;

  const primaryImageUrl = useMemo(() => getImageUrl(galleryImages[0]), [galleryImages]);
  const secondaryImageUrl = useMemo(() => getImageUrl(galleryImages[1]), [galleryImages]);

  const handleWishlist = useCallback((e) => {
    e.stopPropagation();
    wishlistToggle(product._id);
    if (!isWishlisted) {
      trackAddToWishlist(product);
      toast.success('Added to wishlist');
    }
  }, [isWishlisted, wishlistToggle, product]);

  // Variant products must go through colour/size selection (product page or
  // quick view) — never add them variant-less from a card. Simple products
  // keep the one-tap add.
  const needsVariantChoice = productHasVariants(product);

  const handleAddToCart = useCallback((e) => {
    e.stopPropagation();
    if (needsVariantChoice) {
      // Open quick view so the customer picks colour + size first.
      onQuickView?.(product._id);
      return;
    }
    addItem(product, 1);
    setAddedToCart(true);
    toast.success(`${product.name} added to cart`);
    setTimeout(() => setAddedToCart(false), 1500);
  }, [addItem, product, needsVariantChoice, onQuickView]);

  const handleBuyNow = useCallback((e) => {
    e.stopPropagation();
    if (needsVariantChoice) {
      router.push(productUrl(product._id));
      return;
    }
    addItem(product, 1);
    router.push('/cart');
  }, [addItem, product, router, needsVariantChoice]);

  const handleCardClick = useCallback(() => {
    router.push(productUrl(product._id));
  }, [router, product._id]);

  const handleQuickView = useCallback((e) => {
    e.stopPropagation();
    onQuickView?.(product._id);
  }, [onQuickView, product._id]);

  return (
    <div
      className="group bg-white rounded-xl border border-neutral-200/70 shadow-none overflow-hidden cursor-pointer transition-all duration-300 hover:shadow-lg hover:border-primary-200"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={handleCardClick}
    >
      <div className="relative aspect-square bg-neutral-50 overflow-hidden">
        {galleryImages.length > 0 ? (
          <>
            {/* object-contain: whole photo always visible, never cropped.
                New uploads are pre-normalized to squares on the server. */}
            <ProductImage
              src={primaryImageUrl}
              alt={product.name}
              width={CARD_IMAGE_WIDTH}
              height={CARD_IMAGE_HEIGHT}
              className="h-full w-full object-contain transition-transform duration-300 hover:scale-105"
              loading="lazy"
            />
            {hasSecondImage && isHovered && (
              <ProductImage
                src={secondaryImageUrl}
                alt={`${product.name} - alternate view`}
                width={CARD_IMAGE_WIDTH}
                height={CARD_IMAGE_HEIGHT}
                className="absolute inset-0 h-full w-full object-contain transition-opacity duration-300"
                loading="lazy"
              />
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-16 h-16 bg-neutral-200  rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
              <span className="text-neutral-500 font-bold text-xl">{product.name?.charAt(0) || 'R'}</span>
            </div>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent hidden sm:flex items-end justify-center pb-4 transition-opacity duration-300">
          <button
            onClick={handleQuickView}
            className="bg-white text-neutral-900 px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 hover:bg-primary-900 hover:text-white transition-all duration-200 shadow-lg"
          >
            <Eye className="w-4 h-4" />
            Quick View
          </button>
        </div>

        <button
          onClick={handleWishlist}
          className={`absolute top-2 right-2 sm:top-3 sm:right-3 p-1.5 sm:p-2 rounded-lg transition-all duration-200 transform ${
            isWishlisted
              ? 'bg-white  text-red-500 shadow-md scale-100'
              : isHovered
                ? 'bg-white/90 text-neutral-500 hover:text-red-500 shadow-sm scale-100'
                : 'bg-white/70 text-neutral-400 scale-90'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-200 ${isWishlisted ? 'fill-red-500 scale-110' : ''}`} />
        </button>

        {discount > 0 && (
          <div className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-primary-900 text-white px-2 py-1 rounded-md text-[10px] sm:text-xs font-bold shadow-sm">
            -{discount}%
          </div>
        )}
        {isOutOfStock && (
          <div className="absolute bottom-2 left-2 sm:bottom-3 sm:left-3 bg-neutral-900/85 text-white px-2 py-1 rounded-md text-[10px] sm:text-xs font-bold shadow-sm">
            Out of Stock
          </div>
        )}
      </div>

      <div className="p-3 sm:p-4">
        <p className="hidden sm:block text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-700 mb-1">
          {product.category || 'SAVANT'}
        </p>
        <h3 className="text-xs sm:text-sm font-semibold text-neutral-900 group-hover:text-primary-900 transition-colors duration-200 line-clamp-1 mb-1">
          {product.name}
        </h3>
        <p className="hidden sm:block text-xs text-neutral-500 mb-2">{product.material || 'Premium Leather'}</p>

        {product.colors && product.colors.length > 0 && (
          <div className="hidden sm:flex items-center gap-1.5 mb-2.5">
            {product.colors.slice(0, 5).map((color, idx) => (
              <div
                key={idx}
                className="w-4 h-4 rounded-full border-2 border-white shadow-sm ring-1 ring-neutral-200 hover:scale-125 transition-transform duration-200 cursor-pointer"
                style={{ backgroundColor: (typeof color === 'object' ? color.hex : '') || '#ccc' }}
                title={typeof color === 'object' ? color.name : color}
              />
            ))}
            {product.colors.length > 5 && (
              <span className="text-[10px] text-neutral-400 ml-1">+{product.colors.length - 5}</span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-baseline gap-x-2 mb-1">
          <span className="text-sm sm:text-base font-bold text-primary-900">{formatBDT(product.price)}</span>
          {product.originalPrice && product.originalPrice > product.price && (
            <span className="text-[10px] sm:text-xs text-neutral-400 line-through">{formatBDT(product.originalPrice)}</span>
          )}
        </div>
        {savings > 0 && (
          <p className="text-[11px] font-semibold text-emerald-600 mb-2.5 sm:mb-3">Save {formatBDT(savings)}</p>
        )}

        <div className="flex gap-1.5 sm:gap-2">
          <button
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            aria-label="Add to cart"
            className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-lg text-xs font-medium transition-all duration-200 border ${
              isOutOfStock
                ? 'bg-neutral-100 text-neutral-400 border-neutral-200 cursor-not-allowed'
                : addedToCart
                  ? 'bg-success-500 border-success-500 text-white scale-95'
                  : isInCart
                    ? 'bg-primary-50 text-primary-900 border-primary-300'
                    : 'bg-white text-neutral-900 border-neutral-300 hover:border-primary-900 hover:text-primary-900 active:scale-95'
            }`}
          >
            {addedToCart ? (
              <>
                <Check className="w-3.5 h-3.5 animate-bounce-in" />
                <span className="hidden sm:inline">Added!</span>
              </>
            ) : needsVariantChoice ? (
              <>
                <ShoppingCart className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Select Colour &amp; Size</span>
                <span className="sm:hidden">Select</span>
              </>
            ) : isInCart ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">In Bag</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add to Bag</span>
              </>
            )}
          </button>

          <button
            onClick={handleBuyNow}
            disabled={isOutOfStock}
            className="flex-1 flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 sm:py-2.5 rounded-lg text-[11px] sm:text-xs font-medium bg-primary-900 text-white hover:bg-primary-800 transition-all duration-200 active:scale-95 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Buy Now
            <ArrowRight className="hidden sm:block w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" />
          </button>
        </div>
      </div>
    </div>
  );
});

export default ProductCard;
