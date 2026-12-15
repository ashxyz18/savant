'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import api from '../../../lib/api';
import ProductCard from '../../../components/ProductCard';
import { useCart } from '../../../context/CartContext';
import { useWishlist } from '../../../context/WishlistContext';
import { getImageUrl, colorImageOf, colorSwatchOf, usableImages, primaryImageOf, availableStockForColor, availableStockForVariant, colorSizeVariants, colorOwnStock, defaultVariantSelection, variantSelectionError } from '../../../lib/image';
import { trackViewContent, trackAddToWishlist, trackCustomizeProduct } from '../../../lib/metaPixelEvents';
import { productUrl } from '../../../lib/routes';
import { formatBDT } from '../../../lib/format';
import {
  ShoppingCart,
  Heart,
  ArrowLeft,
  Minus,
  Plus,
  Truck,
  Shield,
  RotateCcw,
  Check,
  Share2,
  ChevronRight,
  ZoomIn,
  Info,
  FileText,
  X,
  Star,
  Ruler,
  Droplets,
  Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';

// Fallback image component that tries Next.js Image first, falls back to regular img
const ProductImage = ({ src, alt, fill, sizes, className, priority, unoptimized, style }) => {
  const [useFallback, setUseFallback] = useState(false);
  const [imageError, setImageError] = useState(false);

  if (useFallback || imageError) {
    return (
      <img
        src={src}
        alt={alt}
        className={`${className || ''} ${imageError ? 'opacity-50' : ''}`}
        style={{ objectFit: 'cover', ...style }}
        loading={priority ? 'eager' : 'lazy'}
        onError={() => setImageError(true)}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill={fill}
      sizes={sizes}
      className={className}
      priority={priority}
      unoptimized={useFallback}
      onError={() => setUseFallback(true)}
      style={style}
    />
  );
};

function ProductDetailPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get('id');
  const { addItem } = useCart();
  const { has: wishlistHas, toggle: wishlistToggle } = useWishlist();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedColor, setSelectedColor] = useState(0);
  const [selectedSize, setSelectedSize] = useState(0);
  const [activeImage, setActiveImage] = useState(0);
  const [colorImageActive, setColorImageActive] = useState(false);
  const isWishlisted = product ? wishlistHas(product._id) : false;

  // Picking a colour with its own picture swaps the gallery to that picture.
  // Gallery is filtered to usable URLs first so any legacy corrupted entries
  // (e.g. "[" / "]" from an old upload bug) can't become the broken main image.
  const galleryImages = usableImages(product?.images);
  const selectedColorObj = product?.colors?.[selectedColor];
  const selectedColorImage = selectedColorObj && typeof selectedColorObj === 'object' ? selectedColorObj.image : null;
  // Per-colour quantity: the selected colour's own stock when it has one,
  // otherwise the shared product-level stock (legacy products).
  const selectedColorName = selectedColorObj ? (typeof selectedColorObj === 'object' ? selectedColorObj.name : selectedColorObj) : '';
  // Sizes are per-colour when the selected colour carries its own sizes;
  // otherwise the shared product-level size list (legacy behaviour).
  const colourSizes = colorSizeVariants(selectedColorObj).map((s) => s.name);
  const sizeOptions = colourSizes.length ? colourSizes : product?.sizes || [];
  const selectedSizeName = sizeOptions[selectedSize] || sizeOptions[0] || '';
  const selectedStock = product
    ? availableStockForVariant(product, selectedColor, selectedSizeName)
    : (Number(product?.stock) || 0);
  const selectedOwnStock = colorOwnStock(selectedColorObj);
  const outOfStock = selectedStock === 0;
  // Block buying until a valid in-stock colour (+ size, when offered) is picked.
  const selectionError = product ? variantSelectionError(product, selectedColorName, selectedSizeName) : '';
  const mainImage = colorImageActive && selectedColorImage
    ? selectedColorImage
    : galleryImages[activeImage] || galleryImages[0];

  const selectColor = (idx) => {
    setSelectedColor(idx);
    const c = product?.colors?.[idx];
    setColorImageActive(!!(c && typeof c === 'object' && c.image));
    // Meta Pixel: CustomizeProduct when a colour variant is chosen.
    if (product && c) {
      trackCustomizeProduct(product, {
        color: typeof c === 'object' ? c.name : c,
        size: sizeOptions[selectedSize] || undefined,
      });
    }
    // Switching colour switches its sizes too — reset to the first size and
    // never carry over a quantity the new variant doesn't have.
    setSelectedSize(0);
    const newSizes = colorSizeVariants(c).map((s) => s.name);
    const fallbackSizes = newSizes.length ? newSizes : product?.sizes || [];
    const avail = product ? availableStockForVariant(product, idx, fallbackSizes[0] || '') : 0;
    setQuantity((q) => Math.max(1, Math.min(q, avail || 1)));
  };
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [activeTab, setActiveTab] = useState('description');
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const imageRef = useRef(null);

  useEffect(() => {
    if (id) {
      loadProduct();
    }
  }, [id]);

  useEffect(() => {
    if (product?._id) {
      try {
        const stored = localStorage.getItem('recentlyViewed');
        let ids = stored ? JSON.parse(stored) : [];
        ids = ids.filter((x) => x !== product._id);
        ids.unshift(product._id);
        ids = ids.slice(0, 10);
        localStorage.setItem('recentlyViewed', JSON.stringify(ids));
      } catch {
        // localStorage not available
      }
    }
  }, [product?._id]);

  const loadProduct = async () => {
    try {
      setLoading(true);
      const data = await api.getProduct(id);
      setProduct(data);
      // Pre-select the first IN-STOCK colour x size (never start on a sold-out
      // variant), so the customer can buy immediately and change as needed.
      const pick = defaultVariantSelection(data);
      setSelectedColor(pick.colorIndex);
      setSelectedSize(pick.sizeIndex);
      setQuantity(1);
      // Meta Pixel: ViewContent once per product load.
      trackViewContent(data);
      if (usableImages(data.images).length > 0) {
        setActiveImage(0);
      }
      // The main photo is ALWAYS the gallery (Product Images) picture.
      // Colour pictures are separate: they only appear when that colour is
      // picked (main image swaps), never in the gallery thumbnail strip.
      setColorImageActive(false);
      // Relevant products, in priority order: same subcategory, then same
      // category (featured first), then other featured products. Hidden
      // storefront categories are excluded by the public API, and the
      // current product is always removed.
      const seen = new Set([data._id]);
      const ranked = [];
      const addRanked = (list) => {
        for (const p of list || []) {
          if (p?._id && !seen.has(p._id)) {
            seen.add(p._id);
            ranked.push(p);
          }
        }
      };
      const [sameSubcategory, sameCategory, featured] = await Promise.all([
        data.subcategory
          ? api.getProducts({ category: data.category, subcategory: data.subcategory, sort: 'featured', limit: 12 }).catch(() => null)
          : Promise.resolve(null),
        data.category
          ? api.getProducts({ category: data.category, sort: 'featured', limit: 12 }).catch(() => null)
          : Promise.resolve(null),
        api.getProducts({ featured: 'true', sort: 'featured', limit: 12 }).catch(() => null),
      ]);
      addRanked(sameSubcategory?.products);
      addRanked(sameCategory?.products);
      addRanked(featured?.products);
      setRelatedProducts(ranked.slice(0, 4));
    } catch (error) {
      toast.error('Product not found');
      router.push('/');
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = () => {
    if (selectionError) {
      toast.error(selectionError);
      return;
    }
    const chosenColor = product?.colors && product.colors.length > 0
      ? (typeof product.colors[selectedColor] === 'object' ? product.colors[selectedColor].name : product.colors[selectedColor])
      : null;
    const chosenSize = sizeOptions.length > 0 ? sizeOptions[selectedSize] : null;
    addItem(product, quantity, chosenSize, chosenColor);
    toast.success(`${product.name} added to cart`);
  };

  const handleBuyNow = () => {
    if (selectionError) {
      toast.error(selectionError);
      return;
    }
    const chosenColor = product?.colors && product.colors.length > 0
      ? (typeof product.colors[selectedColor] === 'object' ? product.colors[selectedColor].name : product.colors[selectedColor])
      : null;
    const chosenSize = sizeOptions.length > 0 ? sizeOptions[selectedSize] : null;
    addItem(product, quantity, chosenSize, chosenColor);
    router.push('/cart');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-neutral-300 border-t-neutral-900" />
      </div>
    );
  }

  if (!product) return null;

  const discount = product.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : product.discount || 0;

  return (
    <div className="min-h-screen bg-white  animate-fade-in pb-24 lg:pb-0">
      {/* Back Navigation & Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-sm text-neutral-500 hover:text-neutral-900  transition-colors mb-3 group"
        >
          <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform duration-200" />
          Back
        </button>
        <nav className="flex items-center gap-2 text-sm text-neutral-400 font-medium">
          <button onClick={() => router.push('/')} className="hover:text-[#7B1E3B] transition-colors">
            Home
          </button>
          <ChevronRight size={14} />
          <button onClick={() => router.push(`/products?category=${product.category}`)} className="capitalize hover:text-[#7B1E3B] transition-colors">
            {product.category}
          </button>
          <ChevronRight size={14} />
          <span className="text-neutral-900  font-semibold truncate">{product.name}</span>
        </nav>
      </div>

      {/* Main Content Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          
          {/* Left Column: Image Gallery (7 cols on LG) */}
          <div className="lg:col-span-7 space-y-4">
            <div
              className="relative aspect-square bg-neutral-50  rounded-2xl overflow-hidden border border-neutral-200/80 shadow-sm cursor-zoom-in group"
              onClick={() => setLightboxOpen(true)}
              ref={imageRef}
            >
              {mainImage ? (
                <ProductImage
                  key={mainImage}
                  src={getImageUrl(mainImage)}
                  alt={product.name}
                  fill
                  sizes="(max-width: 1024px) 100vw, 55vw"
                  className="object-contain"
                  priority
                />
              ) : (
                <div className="flex items-center justify-center h-full bg-neutral-100 ">
                  <span className="text-7xl font-bold text-neutral-300 font-display">{product.name?.charAt(0) || 'S'}</span>
                </div>
              )}

              {/* Badges */}
              {discount > 0 && (
                <div className="absolute top-4 left-4 z-10">
                  <span className="bg-[#7B1E3B] text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-md tracking-wider">
                    -{discount}% OFF
                  </span>
                </div>
              )}

              {/* Action Floating Buttons */}
              <div className="absolute top-4 right-4 flex gap-2 z-10">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    wishlistToggle(product._id);
                    if (!isWishlisted) trackAddToWishlist(product);
                    toast.success(isWishlisted ? 'Removed from wishlist' : 'Added to wishlist!');
                  }}
                  className="p-2.5 bg-white/90 backdrop-blur-md rounded-xl shadow-md hover:bg-white  transition-all active:scale-95"
                  title="Wishlist"
                >
                  <Heart
                    size={20}
                    className={isWishlisted ? 'fill-[#7B1E3B] text-[#7B1E3B]' : 'text-neutral-500'}
                  />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setLightboxOpen(true);
                  }}
                  className="p-2.5 bg-white/90 backdrop-blur-md rounded-xl shadow-md hover:bg-white  transition-all active:scale-95"
                  title="Full Screen View"
                >
                  <ZoomIn size={20} className="text-neutral-600" />
                </button>
              </div>
            </div>

            {/* Gallery Thumbnails — Product Images ONLY. Colour pictures are
                shown as the main image when that colour is picked; they are
                never mixed into this gallery strip. */}
            {galleryImages.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
                {galleryImages.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    onClick={() => { setActiveImage(idx); setColorImageActive(false); }}
                    className={`flex-shrink-0 w-20 h-20 rounded-xl overflow-hidden border-2 transition-all relative ${
                      activeImage === idx && !colorImageActive
                        ? 'border-[#7B1E3B] ring-2 ring-[#7B1E3B]/20 scale-105'
                        : 'border-neutral-200  hover:border-neutral-400 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ProductImage
                      src={getImageUrl(img)}
                      alt={`${product.name} ${idx + 1}`}
                      fill
                      sizes="80px"
                      className="object-contain bg-neutral-50"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Product Info & Buy Controls (5 cols on LG) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            
            {/* Header info */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold tracking-widest text-[#7B1E3B] uppercase bg-[#7B1E3B]/10 px-3 py-1 rounded-full">
                  {product.category || 'Leather Goods'}
                </span>
                {product.sku && (
                  <span className="text-xs font-mono font-medium text-neutral-400 bg-neutral-100  px-2.5 py-1 rounded-md">
                    SKU: {product.sku}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900  tracking-tight mb-4">
                {product.name}
              </h1>

              {/* Price & Savings */}
              <div className="flex items-baseline gap-3 p-4 bg-neutral-50  rounded-2xl border border-neutral-100">
                <span className="text-3xl font-extrabold text-[#7B1E3B]">
                  {formatBDT(product.price)}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <>
                    <span className="text-lg text-neutral-400 line-through">
                      {formatBDT(product.originalPrice)}
                    </span>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                      Save {formatBDT(product.originalPrice - product.price)}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Options Selection (Sizes & Colors) */}
            <div className="space-y-4 pt-2 border-t border-neutral-100">
              
              {/* Dimensions Info Box */}
              {product.dimensions && (product.dimensions.height || product.dimensions.width) && (
                <div className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/60">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 mb-0.5">
                    <Ruler size={14} /> Bag / Product Dimensions
                  </div>
                  <p className="text-sm font-mono font-bold text-neutral-800">
                    {[product.dimensions.height, product.dimensions.width, product.dimensions.depth].filter(Boolean).join(' × ')} {product.dimensions.unit || 'in'}
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">(Height × Width × Depth)</p>
                </div>
              )}

              {/* Size Selector — this colour's own sizes when it has them */}
              {sizeOptions.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-sm font-bold text-neutral-800">
                      Select Size{colourSizes.length > 0 && selectedColorName ? ` (${selectedColorName})` : ''}: <span className="text-[#7B1E3B] font-extrabold">{selectedSizeName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => toast('Standard sizing guide: Bags (Small/Medium/Large), Belts (32"-42")')}
                      className="text-xs text-[#7B1E3B] font-semibold hover:underline flex items-center gap-1"
                    >
                      Size Guide
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {sizeOptions.map((size, idx) => {
                      const variantStock = availableStockForVariant(product, selectedColor, size);
                      const soldOut = colourSizes.length > 0 && variantStock === 0;
                      return (
                        <button
                          key={idx}
                          disabled={soldOut}
                          onClick={() => {
                            setSelectedSize(idx);
                            // Meta Pixel: CustomizeProduct when a size is chosen.
                            if (product) {
                              trackCustomizeProduct(product, {
                                color: selectedColorName || undefined,
                                size,
                              });
                            }
                            setQuantity((q) => Math.max(1, Math.min(q, variantStock || 1)));
                          }}
                          className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                            soldOut
                              ? 'border-neutral-200 text-neutral-300 bg-neutral-50 cursor-not-allowed line-through'
                              : selectedSize === idx
                                ? 'border-[#7B1E3B] bg-[#7B1E3B] text-white shadow-md shadow-[#7B1E3B]/20 scale-105'
                                : 'border-neutral-200  text-neutral-700 hover:border-neutral-400 bg-white '
                          }`}
                        >
                          {size}
                          {colourSizes.length > 0 && variantStock > 0 && variantStock <= 5 && (
                            <span className={`text-[10px] font-bold ml-1.5 ${selectedSize === idx ? 'text-white/80' : 'text-amber-600'}`}>×{variantStock}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {colourSizes.length > 0 && (
                    <p className="text-[11px] text-neutral-500 mt-1.5">Sizes for {selectedColorName || 'this colour'} — stock is tracked per colour + size.</p>
                  )}
                </div>
              )}

              {/* Color Selector — sold-out colours are disabled */}
              {product.colors && product.colors.length > 0 && (
                <div>
                  <span className="block text-sm font-bold text-neutral-800 mb-2.5">
                    Select Colour: <span className="text-[#7B1E3B] font-extrabold">{selectedColorName}</span>
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {product.colors.map((color, idx) => {
                      const colorName = typeof color === 'object' ? color.name : color;
                      const colorHex = colorSwatchOf(color);
                      const colorPic = colorImageOf(color);
                      const colorStock = availableStockForColor(product, idx);
                      const soldOut = colorStock === 0;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={soldOut}
                          title={soldOut ? `${colorName} — out of stock` : colorPic ? `${colorName} — photo shown on select` : colorName}
                          onClick={() => selectColor(idx)}
                          className={`flex items-center gap-2 pl-1.5 pr-4 py-1.5 rounded-full text-sm font-semibold border transition-all ${
                            soldOut
                              ? 'border-neutral-200 text-neutral-300 bg-neutral-50 cursor-not-allowed'
                              : selectedColor === idx
                                ? 'border-[#7B1E3B] bg-[#7B1E3B] text-white shadow-md shadow-[#7B1E3B]/20'
                                : 'border-neutral-200  text-neutral-700 hover:border-neutral-400 bg-white '
                          }`}
                        >
                          {colorPic ? (
                            <span className="relative block w-9 h-9 rounded-full overflow-hidden flex-shrink-0 border border-black/10">
                              <ProductImage
                                src={getImageUrl(colorPic)}
                                alt={colorName}
                                fill
                                sizes="36px"
                                className="object-cover"
                              />
                            </span>
                          ) : (
                            <span
                              className={`w-3.5 h-3.5 rounded-full border ${selectedColor === idx ? 'border-white/50' : 'border-neutral-300'}`}
                              style={{ backgroundColor: colorHex }}
                            />
                          )}
                          <span className={soldOut ? 'line-through' : ''}>{colorName}</span>
                          {(colorOwnStock(color) !== null || soldOut) && (
                            <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${soldOut ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
                              {soldOut ? 'out' : `×${colorStock}`}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Exact variant stock status */}
              <div className="flex items-center gap-2 pt-1">
                {selectedStock > 0 ? (
                  <>
                    <Check size={16} className="text-emerald-600 font-bold" />
                    <span className="text-sm text-emerald-700 font-semibold">
                      {[selectedColorName, selectedSizeName].filter(Boolean).join(' · ') || 'In Stock'}
                      {' — In Stock & Ready to Ship'}
                    </span>
                    {selectedStock <= 5 && (
                      <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded font-bold">
                        Only {selectedStock} left!
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <X size={16} className="text-red-600 font-bold" />
                    <span className="text-sm text-red-600 font-semibold">
                      {[selectedColorName, selectedSizeName].filter(Boolean).join(' · ') || 'Out of Stock'}
                      {(selectedColorName || selectedSizeName) ? ' — Out of Stock' : 'Out of Stock'}
                    </span>
                  </>
                )}
              </div>

              {/* Quantity (capped by the selected variant's stock) */}
              <div className="flex items-center gap-3 pt-1">
                <span className="text-sm font-bold text-neutral-800">Quantity:</span>
                <div className="flex items-center border border-neutral-300 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    className="px-3 py-2 text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Decrease quantity"
                  >
                    <Minus size={16} />
                  </button>
                  <span className="px-3 text-sm font-bold min-w-[40px] text-center">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(selectedStock || 1, q + 1))}
                    disabled={quantity >= (selectedStock || 1)}
                    className="px-3 py-2 text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Increase quantity"
                  >
                    <Plus size={16} />
                  </button>
                </div>
                {selectedStock > 0 && (
                  <span className="text-xs text-neutral-500">{selectedStock} available</span>
                )}
              </div>
              {selectionError && !outOfStock && (
                <p className="text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-2 rounded-lg">{selectionError} to continue.</p>
              )}

              {/* Buy Buttons */}
              <div className="space-y-3 pt-2">
                <button
                  onClick={handleAddToCart}
                  disabled={!!selectionError}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-6 bg-neutral-900 hover:bg-neutral-800 text-white font-bold rounded-xl transition-all shadow-md active:scale-[0.98] text-sm disabled:bg-neutral-300 disabled:cursor-not-allowed"
                >
                  <ShoppingCart size={18} />
                  {selectionError ? selectionError : 'Add to Cart'}
                </button>

                <button
                  onClick={handleBuyNow}
                  disabled={!!selectionError}
                  className="w-full py-3.5 bg-[#7B1E3B] hover:bg-[#651828] text-white font-bold rounded-xl transition-all shadow-lg shadow-[#7B1E3B]/25 active:scale-[0.98] text-sm disabled:bg-neutral-300 disabled:cursor-not-allowed"
                >
                  {selectionError ? selectionError : 'Buy Now — Fast Checkout'}
                </button>
              </div>

              {/* Sticky buy bar (mobile) */}
              <div className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95  backdrop-blur-md border-t border-neutral-200  pb-[env(safe-area-inset-bottom)]">
                <div className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-base font-extrabold text-neutral-900  leading-tight">{formatBDT(product.price)}</p>
                    {product.originalPrice && (
                      <p className="text-[11px] text-neutral-400 line-through leading-tight">{formatBDT(product.originalPrice)}</p>
                    )}
                  </div>
                  <button
                    onClick={handleAddToCart}
                    disabled={!!selectionError}
                    className="flex items-center justify-center gap-1.5 px-4 py-3 bg-neutral-900  text-white  font-bold rounded-xl active:scale-[0.98] text-sm disabled:bg-neutral-300"
                  >
                    <ShoppingCart size={16} />
                    {selectionError ? 'Select variant' : 'Add'}
                  </button>
                  <button
                    onClick={handleBuyNow}
                    disabled={!!selectionError}
                    className="flex-1 py-3 bg-[#7B1E3B] text-white font-bold rounded-xl active:scale-[0.98] text-sm disabled:bg-neutral-300"
                  >
                    {selectionError ? selectionError : 'Buy Now'}
                  </button>
                </div>
              </div>

              {/* Share button & Delivery info */}
              <div className="flex items-center justify-between pt-2 flex-wrap gap-2">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    toast.success('Link copied to clipboard!');
                  }}
                  className="flex items-center gap-2 text-xs font-medium text-neutral-500 hover:text-[#7B1E3B] transition-colors"
                >
                  <Share2 size={14} />
                  Share this product
                </button>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 bg-neutral-100  px-2.5 py-1 rounded-md">
                  <Truck size={13} /> Delivery: ৳80 Inside Dhaka | ৳120 Outside
                </span>
              </div>
            </div>

            {/* Trust Features Cards */}
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-neutral-100">
              <div className="p-3 bg-neutral-50  rounded-xl text-center border border-neutral-100">
                <Shield size={18} className="text-[#7B1E3B] mx-auto mb-1" />
                <p className="text-xs font-bold text-neutral-800">{product.warranty || '6 Months Warranty'}</p>
                <p className="text-[10px] text-neutral-400 mt-0.5">Product Guarantee</p>
              </div>
              <div className="p-3 bg-neutral-50  rounded-xl text-center border border-neutral-100">
                <RotateCcw size={18} className="text-[#7B1E3B] mx-auto mb-1" />
                <p className="text-xs font-bold text-neutral-800">Easy Returns</p>
                <p className="text-[10px] text-neutral-400 mt-0.5">3 Days Return Policy</p>
              </div>
              <div className="p-3 bg-neutral-50  rounded-xl text-center border border-neutral-100">
                <Truck size={18} className="text-[#7B1E3B] mx-auto mb-1" />
                <p className="text-xs font-bold text-neutral-800">Delivery Charge</p>
                <p className="text-[10px] text-neutral-400 mt-0.5">৳80 Dhaka | ৳120 Outside</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabbed Detail Section */}
        <div className="mt-16 pt-8 border-t border-neutral-200 ">
          <div className="flex border-b border-neutral-200  gap-2 overflow-x-auto">
            <button
              onClick={() => setActiveTab('description')}
              className={`py-3 px-6 font-bold text-sm transition-all border-b-2 ${
                activeTab === 'description'
                  ? 'text-[#7B1E3B] border-[#7B1E3B]'
                  : 'text-neutral-500 border-transparent hover:text-neutral-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <FileText size={16} />
                Description
              </div>
            </button>

            <button
              onClick={() => setActiveTab('specs')}
              className={`py-3 px-6 font-bold text-sm transition-all border-b-2 ${
                activeTab === 'specs'
                  ? 'text-[#7B1E3B] border-[#7B1E3B]'
                  : 'text-neutral-500 border-transparent hover:text-neutral-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Info size={16} />
                Specifications
              </div>
            </button>

            <button
              onClick={() => setActiveTab('care')}
              className={`py-3 px-6 font-bold text-sm transition-all border-b-2 ${
                activeTab === 'care'
                  ? 'text-[#7B1E3B] border-[#7B1E3B]'
                  : 'text-neutral-500 border-transparent hover:text-neutral-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <Shield size={16} />
                Leather Care
              </div>
            </button>
          </div>

          {/* Tab Contents */}
          <div className="py-6">
            {activeTab === 'description' && (
              <div className="max-w-3xl space-y-4">
                <h3 className="font-bold text-lg text-neutral-900 ">Craftsmanship & Design</h3>
                <p className="text-neutral-600 leading-relaxed text-sm">
                  {product.description || product.shortDescription || 'Every SAVANT piece is handcrafted by master artisans using full-grain leather, ensuring unmatched durability and timeless elegance.'}
                </p>
                {product.material && (
                  <div className="p-4 bg-neutral-50  rounded-xl border border-neutral-200/80 text-sm">
                    <strong className="text-neutral-900 ">Material & Construction:</strong> {product.material}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'specs' && (
              <div className="max-w-3xl">
                <h3 className="font-bold text-lg text-neutral-900  mb-4">Product Specifications</h3>
                <div className="bg-white  rounded-xl border border-neutral-200  overflow-hidden divide-y divide-neutral-100 text-sm">
                  <div className="flex justify-between p-3.5 bg-neutral-50 ">
                    <span className="text-neutral-500 font-medium">SKU</span>
                    <span className="font-mono font-bold text-neutral-900 ">{product.sku || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between p-3.5">
                    <span className="text-neutral-500 font-medium">Material</span>
                    <span className="font-semibold text-neutral-900 ">{product.material || 'Full Grain Premium Leather'}</span>
                  </div>
                  <div className="flex justify-between p-3.5 bg-neutral-50 ">
                    <span className="text-neutral-500 font-medium">Dimensions</span>
                    <span className="font-mono font-semibold text-neutral-900 ">
                      {product.dimensions && (product.dimensions.height || product.dimensions.width)
                        ? `${[product.dimensions.height, product.dimensions.width, product.dimensions.depth].filter(Boolean).join(' × ')} ${product.dimensions.unit || 'in'}`
                        : 'Standard Size'}
                    </span>
                  </div>
                  <div className="flex justify-between p-3.5">
                    <span className="text-neutral-500 font-medium">Available Sizes</span>
                    <span className="font-semibold text-neutral-900 ">{product.sizes?.join(', ') || 'Standard'}</span>
                  </div>
                  <div className="flex justify-between p-3.5 bg-neutral-50 ">
                    <span className="text-neutral-500 font-medium">Warranty</span>
                    <span className="font-semibold text-neutral-900 ">{product.warranty || '6 Months Warranty'}</span>
                  </div>
                  <div className="flex justify-between p-3.5">
                    <span className="text-neutral-500 font-medium">Origin</span>
                    <span className="font-semibold text-neutral-900 ">Handcrafted in Bangladesh</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'care' && (
              <div className="max-w-3xl space-y-4">
                <h3 className="font-bold text-lg text-neutral-900 ">Leather Care & Maintenance</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-4 bg-neutral-50  rounded-xl border border-neutral-100">
                    <h4 className="flex items-center gap-2 font-bold text-[#7B1E3B] mb-1"><Droplets size={15} /> Cleaning</h4>
                    <p className="text-neutral-600 text-xs leading-relaxed">
                      Wipe gently with a soft dry cloth. For stains, use a damp cloth with leather cleaner. Avoid water soaking.
                    </p>
                  </div>
                  <div className="p-4 bg-neutral-50  rounded-xl border border-neutral-100">
                    <h4 className="flex items-center gap-2 font-bold text-[#7B1E3B] mb-1"><Sparkles size={15} /> Conditioning</h4>
                    <p className="text-neutral-600 text-xs leading-relaxed">
                      Apply quality leather conditioner every 3-6 months to preserve softness, prevent cracks, and enrich patina.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Relevant products: same subcategory/category first (see loadProduct) */}
        {relatedProducts.length > 0 && (
          <div className="mt-16 pt-12 border-t border-neutral-200">
            <div className="mb-8">
              <div className="flex items-center gap-3 mb-2">
                <span className="block h-px w-8 bg-[#b98a44]" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#b98a44]">You may also like</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900">Related Products</h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
              {relatedProducts.map((p) => (
                <ProductCard key={p._id} product={p} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Lightbox Modal */}
      {lightboxOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-lg p-4" onClick={() => setLightboxOpen(false)}>
          <div className="relative max-w-4xl max-h-[90vh] w-full" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setLightboxOpen(false)}
              className="absolute top-4 right-4 z-10 w-10 h-10 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-white/40 transition-colors"
            >
              <X size={24} />
            </button>

            {mainImage && (
              <div className="relative w-full" style={{ height: '80vh' }}>
                <ProductImage
                  key={mainImage}
                  src={getImageUrl(mainImage)}
                  alt={product.name}
                  fill
                  sizes="(max-width: 1024px) 100vw, 896px"
                  className="object-contain"
                  priority
                />
              </div>
            )}

            {galleryImages.length > 1 && (
              <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-3">
                {galleryImages.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    onClick={() => { setActiveImage(idx); setColorImageActive(false); }}
                    className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors relative ${activeImage === idx && !colorImageActive
                      ? 'border-white' : 'border-white/30 hover:border-white/60'}`}
                  >
                    <ProductImage
                      src={getImageUrl(img)}
                      alt=""
                      fill
                      sizes="64px"
                      className="object-contain bg-neutral-50"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductViewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-neutral-300 border-t-neutral-900" />
        </div>
      }
    >
      <ProductDetailPage />
    </Suspense>
  );
}
