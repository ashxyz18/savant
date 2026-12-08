'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Heart, ShoppingCart, Eye, Check, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { getImageUrl } from '../lib/image';
import { productUrl } from '../lib/routes';
import { formatBDT } from '../lib/format';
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

  const badge = useMemo(() => {
    const getBadgeConfig = (category) => {
      switch (category) {
        case 'men':
          return { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', label: 'MEN' };
        case 'women':
          return { bg: 'bg-pink-50', text: 'text-pink-700', border: 'border-pink-200', label: 'WOMEN' };
        case 'dresses':
          return { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', label: 'DRESSES' };
        case 'fragrances':
          return { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', label: 'FRAGRANCES' };
        case 'backpacks':
          return { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200', label: 'BACKPACKS' };
        case 'new':
          return { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200', label: 'NEW' };
        case 'popular':
          return { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', label: 'POPULAR' };
        case 'sale':
          return { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', label: 'SALE' };
        case 'featured':
          return { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', label: 'FEATURED' };
        default:
          return { bg: 'bg-neutral-50 dark:bg-neutral-800', text: 'text-neutral-700 dark:text-neutral-200', border: 'border-neutral-200 dark:border-neutral-800', label: category?.toUpperCase() || 'PRODUCT' };
      }
    };
    return getBadgeConfig(product.category);
  }, [product.category]);

  const discount = useMemo(() => product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : product.discount || 0, [product.originalPrice, product.price, product.discount]);

  const hasSecondImage = useMemo(() => product.images && product.images.length > 1, [product.images]);

  const primaryImageUrl = useMemo(() => getImageUrl(product.images?.[0]), [product.images]);
  const secondaryImageUrl = useMemo(() => getImageUrl(product.images?.[1]), [product.images]);

  const handleWishlist = useCallback((e) => {
    e.stopPropagation();
    wishlistToggle(product._id);
    if (!isWishlisted) {
      toast.success('Added to wishlist');
    }
  }, [isWishlisted, wishlistToggle, product._id]);

  const handleAddToCart = useCallback((e) => {
    e.stopPropagation();
    addItem(product, 1);
    setAddedToCart(true);
    toast.success(`${product.name} added to cart`);
    setTimeout(() => setAddedToCart(false), 1500);
  }, [addItem, product]);

  const handleBuyNow = useCallback((e) => {
    e.stopPropagation();
    addItem(product, 1);
    router.push('/cart');
  }, [addItem, product, router]);

  const handleCardClick = useCallback(() => {
    router.push(productUrl(product._id));
  }, [router, product._id]);

  const handleQuickView = useCallback((e) => {
    e.stopPropagation();
    onQuickView?.(product._id);
  }, [onQuickView, product._id]);

  return (
    <div
      className="group bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden cursor-pointer transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5 hover:border-neutral-300 dark:hover:border-neutral-700"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={handleCardClick}
    >
      <div className="relative aspect-[4/5] bg-neutral-50 dark:bg-neutral-800 overflow-hidden">
        {product.images && product.images.length > 0 ? (
          <>
            <ProductImage
              src={primaryImageUrl}
              alt={product.name}
              width={CARD_IMAGE_WIDTH}
              height={CARD_IMAGE_HEIGHT}
              className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
              loading="lazy"
            />
            {hasSecondImage && isHovered && (
              <ProductImage
                src={secondaryImageUrl}
                alt={`${product.name} - alternate view`}
                width={CARD_IMAGE_WIDTH}
                height={CARD_IMAGE_HEIGHT}
                className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
                loading="lazy"
              />
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-16 h-16 bg-neutral-200 dark:bg-neutral-800 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
              <span className="text-neutral-500 font-bold text-xl">{product.name?.charAt(0) || 'R'}</span>
            </div>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent hidden sm:flex items-end justify-center pb-4 transition-opacity duration-300">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onQuickView?.(product._id);
            }}
            className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-50 px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 hover:bg-primary-900 hover:text-white transition-all duration-200 shadow-lg"
          >
            <Eye className="w-4 h-4" />
            Quick View
          </button>
        </div>

        <div className="absolute top-2 left-2 sm:top-3 sm:left-3">
          <span className={`${badge.bg} ${badge.text} ${badge.border} border px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[8px] sm:text-[10px] font-semibold uppercase tracking-wider backdrop-blur-sm`}>
            {badge.label}
          </span>
        </div>

        <button
          onClick={handleWishlist}
          className={`absolute top-2 right-2 sm:top-3 sm:right-3 p-1.5 sm:p-2 rounded-lg transition-all duration-200 transform ${
            isWishlisted
              ? 'bg-white dark:bg-neutral-900 text-red-500 shadow-md scale-100'
              : isHovered
                ? 'bg-white/90 text-neutral-500 hover:text-red-500 shadow-sm scale-100'
                : 'bg-white/70 text-neutral-400 scale-90'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-200 ${isWishlisted ? 'fill-red-500 scale-110' : ''}`} />
        </button>

        {discount > 0 && (
          <div className="absolute bottom-2 left-2 sm:bottom-3 sm:left-3 bg-red-500 text-white px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[10px] sm:text-xs font-bold shadow-sm">
            -{discount}%
          </div>
        )}
      </div>

      <div className="p-2.5 sm:p-4">
        <div className="flex items-start justify-between gap-2 mb-1 sm:mb-2">
          <h3 className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-neutral-50 group-hover:text-primary-900 dark:hover:text-primary-300 transition-colors duration-200 line-clamp-1">
            {product.name}
          </h3>
        </div>

        <p className="hidden sm:block text-xs text-neutral-500 mb-3">{product.material || 'Premium Leather'}</p>

        {product.colors && product.colors.length > 0 && (
          <div className="hidden sm:flex items-center gap-1.5 mb-3">
            {product.colors.slice(0, 5).map((color, idx) => (
              <div
                key={idx}
                className="w-4 h-4 rounded-full border-2 border-white shadow-sm ring-1 ring-neutral-200 hover:scale-125 transition-transform duration-200 cursor-pointer"
                style={{ backgroundColor: color.hex || '#ccc' }}
                title={color.name || color}
              />
            ))}
            {product.colors.length > 5 && (
              <span className="text-[10px] text-neutral-400 ml-1">+{product.colors.length - 5}</span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-baseline gap-x-2 mb-2 sm:mb-4">
          <span className="text-sm sm:text-lg font-bold text-neutral-900 dark:text-neutral-50">{formatBDT(product.price)}</span>
          {product.originalPrice && (
            <span className="text-[10px] sm:text-xs text-neutral-400 line-through">{formatBDT(product.originalPrice)}</span>
          )}
        </div>

        <div className="flex gap-1.5 sm:gap-2">
          <button
            onClick={handleAddToCart}
            aria-label="Add to cart"
            className={`flex-none sm:flex-1 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-lg text-xs font-medium transition-all duration-200 ${
              addedToCart
                ? 'bg-success-500 text-white scale-95'
                : isInCart
                  ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 border border-neutral-200 dark:border-neutral-800 hover:border-primary-300'
                  : 'bg-neutral-900 text-white hover:bg-primary-900 active:scale-95'
            }`}
          >
            {addedToCart ? (
              <>
                <Check className="w-3.5 h-3.5 animate-bounce-in" />
                <span className="hidden sm:inline">Added!</span>
              </>
            ) : isInCart ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Added</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add to Cart</span>
              </>
            )}
          </button>

          <button
            onClick={handleBuyNow}
            className="flex-1 flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-2 sm:py-2.5 rounded-lg text-[11px] sm:text-xs font-medium bg-primary-900 text-white hover:bg-primary-800 transition-all duration-200 active:scale-95 whitespace-nowrap"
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
