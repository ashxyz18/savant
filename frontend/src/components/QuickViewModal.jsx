'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { X, ShoppingCart, Heart, Truck, Shield, RotateCcw, Check } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { getImageUrl, colorImageOf, colorSwatchOf, usableImages, availableStockForColor, availableStockForVariant, colorSizeVariants, defaultVariantSelection, variantSelectionError } from '../lib/image';
import { productUrl } from '../lib/routes';
import api from '../lib/api';
import { formatBDT } from '../lib/format';
import { trackViewContent, trackAddToWishlist } from '../lib/metaPixelEvents';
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

const QuickViewModal = ({ productId, isOpen, onClose }) => {
  const { addItem } = useCart();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedColor, setSelectedColor] = useState(0);
  const [selectedSize, setSelectedSize] = useState(0);
  const [activeImage, setActiveImage] = useState(0);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);
  const [colorImageActive, setColorImageActive] = useState(false);

  // Picking a colour with its own picture swaps the gallery to that picture.
  // Gallery filtered to usable URLs so legacy corrupted entries (e.g. "[")
  // can never become the broken main photo.
  const galleryImages = usableImages(product?.images);
  const selectedColorObj = product?.colors?.[selectedColor];
  const selectedColorImage = selectedColorObj && typeof selectedColorObj === 'object' ? selectedColorObj.image : null;
  // Sizes are per-colour when the selected colour carries its own sizes.
  const colourSizes = colorSizeVariants(selectedColorObj).map((s) => s.name);
  const sizeOptions = colourSizes.length ? colourSizes : product?.sizes || [];
  const selectedSizeName = sizeOptions[selectedSize] || sizeOptions[0] || '';
  const selectedStock = product ? availableStockForVariant(product, selectedColor, selectedSizeName) : 0;
  const outOfStock = selectedStock === 0;
  const selectedColorName = selectedColorObj ? (typeof selectedColorObj === 'object' ? selectedColorObj.name : selectedColorObj) : '';
  const selectionError = product ? variantSelectionError(product, selectedColorName, selectedSizeName) : '';
  const mainImage = colorImageActive && selectedColorImage
    ? selectedColorImage
    : galleryImages[activeImage] || galleryImages[0];

  const selectColor = (idx) => {
    setSelectedColor(idx);
    setSelectedSize(0);
    const c = product?.colors?.[idx];
    setColorImageActive(!!(c && typeof c === 'object' && c.image));
  };

  useEffect(() => {
    if (productId && isOpen) {
      loadProduct();
      setSelectedColor(0);
      setSelectedSize(0);
      setActiveImage(0);
      setColorImageActive(false);
      setAddedToCart(false);
    }
  }, [productId, isOpen]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const loadProduct = async () => {
    try {
      setLoading(true);
      const data = await api.getProduct(productId);
      setProduct(data);
      // Pre-select the first IN-STOCK colour x size variant.
      const pick = defaultVariantSelection(data);
      setSelectedColor(pick.colorIndex);
      setSelectedSize(pick.sizeIndex);
      // Meta Pixel: ViewContent when this product is viewed in quick view.
      trackViewContent(data);
      // Main photo is always the gallery (Product Images) picture; colour
      // pictures only appear when that colour is picked.
      setColorImageActive(false);
    } catch (error) {
      console.error('Failed to load product:', error);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = () => {
    if (!product || selectionError) {
      if (selectionError) toast.error(selectionError);
      return;
    }
    const chosenColor = product.colors && product.colors.length > 0
      ? (typeof product.colors[selectedColor] === 'object' ? product.colors[selectedColor].name : product.colors[selectedColor])
      : null;
    const chosenSize = sizeOptions.length > 0 ? sizeOptions[selectedSize] : null;
    addItem(product, 1, chosenSize, chosenColor);
    setAddedToCart(true);
    toast.success(`${product.name} added to cart`);
    setTimeout(() => setAddedToCart(false), 2000);
  };

  const handleBuyNow = () => {
    if (!product || selectionError) {
      if (selectionError) toast.error(selectionError);
      return;
    }
    const chosenColor = product.colors && product.colors.length > 0
      ? (typeof product.colors[selectedColor] === 'object' ? product.colors[selectedColor].name : product.colors[selectedColor])
      : null;
    const chosenSize = sizeOptions.length > 0 ? sizeOptions[selectedSize] : null;
    addItem(product, 1, chosenSize, chosenColor);
    onClose();
    window.location.href = '/checkout';
  };

  if (!isOpen) return null;

  const discount = product?.originalPrice
    ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
    : product?.discount || 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative bg-white  rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden animate-scale-in">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-10 h-10 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900  hover:bg-white  transition-all duration-200 shadow-sm"
        >
          <X className="w-5 h-5" />
        </button>

        {loading ? (
          <div className="flex items-center justify-center py-32">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-neutral-300 border-t-neutral-900" />
          </div>
        ) : product ? (
          <div className="grid grid-cols-1 md:grid-cols-2 max-h-[90vh] overflow-y-auto">
            <div className="bg-neutral-50  p-6">
              <div className="relative aspect-square rounded-xl overflow-hidden mb-4">
                {mainImage ? (
                  <ProductImage
                    key={mainImage}
                    src={getImageUrl(mainImage)}
                    alt={product.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-contain"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="text-6xl font-bold text-neutral-200">{product.name?.charAt(0) || 'R'}</span>
                  </div>
                )}
                {discount > 0 && (
                  <span className="absolute top-4 left-4 bg-red-500 text-white text-xs font-bold px-3 py-1 rounded-md">
                    -{discount}%
                  </span>
                )}
              </div>

              {/* Gallery strip = Product Images ONLY (colour pictures never mixed in) */}
              {galleryImages.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {galleryImages.map((img, idx) => (
                    <button
                      key={`${img}-${idx}`}
                      onClick={() => { setActiveImage(idx); setColorImageActive(false); }}
                      className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors relative ${
                        activeImage === idx && !colorImageActive ? 'border-primary-900' : 'border-neutral-200  hover:border-neutral-400'
                      }`}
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

            <div className="p-6 md:p-8 flex flex-col">
              <span className="inline-flex self-start px-3 py-1 bg-neutral-100  text-neutral-600 text-xs font-medium rounded-md capitalize mb-3">
                {product.category}
              </span>

              <h2 className="text-2xl font-bold text-neutral-900  mb-3">{product.name}</h2>

              <div className="flex items-center gap-2 mb-4">
                <span className="text-sm text-neutral-500">Premium Quality Product</span>
                {selectedStock === 0 ? (
                  <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded">Out of stock{selectedColorObj ? ` (${typeof selectedColorObj === 'object' ? selectedColorObj.name : selectedColorObj})` : ''}</span>
                ) : selectedStock <= 5 ? (
                  <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">Only {selectedStock} left</span>
                ) : null}
              </div>

              <div className="flex items-end gap-3 mb-4">
                <span className="text-3xl font-bold text-neutral-900 ">{formatBDT(product.price)}</span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <>
                    <span className="text-base text-neutral-400 line-through">{formatBDT(product.originalPrice)}</span>
                    <span className="text-xs font-semibold text-red-500 bg-red-50 px-2 py-0.5 rounded">
                      Save {formatBDT(product.originalPrice - product.price)}
                    </span>
                  </>
                )}
              </div>

              <p className="text-sm text-neutral-500 leading-relaxed mb-4 line-clamp-3">
                {product.shortDescription || product.description || 'Premium quality leather product crafted with care.'}
              </p>

              {product.material && (
                <div className="text-sm text-neutral-500 mb-3">
                  <span className="font-medium text-neutral-800">Material:</span> {product.material}
                </div>
              )}

              {/* Physical Dimensions */}
              {product.dimensions && (product.dimensions.height || product.dimensions.width) && (
                <div className="text-sm text-neutral-500 mb-4 bg-neutral-50  p-2.5 rounded-lg border border-neutral-200 ">
                  <span className="font-medium text-neutral-800">Dimensions:</span>{' '}
                  <span className="font-mono text-neutral-700">
                    {[product.dimensions.height, product.dimensions.width, product.dimensions.depth].filter(Boolean).join(' × ')} {product.dimensions.unit || 'in'}
                  </span>
                  <span className="text-xs text-neutral-400 block mt-0.5">(H × W × D)</span>
                </div>
              )}

              {/* Sizes selector — this colour's own sizes when present */}
              {sizeOptions.length > 0 && (
                <div className="mb-4">
                  <span className="block text-sm font-medium text-neutral-800 mb-2">
                    Size{colourSizes.length > 0 && selectedColorObj ? ` (${typeof selectedColorObj === 'object' ? selectedColorObj.name : selectedColorObj})` : ''}: <span className="font-bold text-neutral-900 ">{selectedSizeName}</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {sizeOptions.map((size, idx) => {
                      const variantStock = availableStockForVariant(product, selectedColor, size);
                      const soldOut = colourSizes.length > 0 && variantStock === 0;
                      return (
                        <button
                          key={idx}
                          disabled={soldOut}
                          onClick={() => setSelectedSize(idx)}
                          className={`px-3.5 py-1.5 rounded-md text-xs font-semibold border transition-all ${
                            soldOut
                              ? 'border-neutral-200 text-neutral-300 bg-neutral-50 cursor-not-allowed line-through'
                              : selectedSize === idx
                                ? 'border-primary-900 bg-primary-900 text-white shadow-sm'
                                : 'border-neutral-200  text-neutral-700 hover:border-neutral-400 bg-white '
                          }`}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Colors selector — sold-out colours are disabled */}
              {product.colors && product.colors.length > 0 && (
                <div className="mb-4">
                  <span className="block text-sm font-medium text-neutral-800 mb-2">
                    Select Colour: <span className="font-bold text-neutral-900">{selectedColorName}</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {product.colors.map((color, idx) => {
                      const colorHex = colorSwatchOf(color);
                      const colorName = typeof color === 'object' ? color.name : color;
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
                          className={`flex items-center gap-2 pl-1 pr-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                            soldOut
                              ? 'border-neutral-200 text-neutral-300 bg-neutral-50 cursor-not-allowed'
                              : selectedColor === idx
                                ? 'border-primary-900 bg-primary-900 text-white'
                                : 'border-neutral-200  text-neutral-600 hover:border-neutral-400'
                          }`}
                        >
                          {colorPic ? (
                            <span className="relative block w-7 h-7 rounded-full overflow-hidden flex-shrink-0 border border-black/10">
                              <ProductImage
                                src={getImageUrl(colorPic)}
                                alt={colorName}
                                fill
                                sizes="28px"
                                className="object-cover"
                              />
                            </span>
                          ) : (
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${selectedColor === idx ? 'border-white/50' : 'border-neutral-300'}`}
                              style={{ backgroundColor: colorHex }}
                            />
                          )}
                          <span className={soldOut ? 'line-through' : ''}>{colorName}</span>
                          {(availableStockForColor(product, idx) !== (Number(product.stock) || 0) || soldOut) && (
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${soldOut ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
                              {soldOut ? 'out' : `×${colorStock}`}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {selectionError && (
                <p className="text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-2 rounded-lg mb-4">{selectionError} to continue.</p>
              )}

              <div className="flex items-center gap-3 mb-5">
                <button
                  onClick={handleAddToCart}
                  disabled={!!selectionError}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-semibold text-sm transition-all duration-300 disabled:bg-neutral-300 disabled:cursor-not-allowed ${
                    addedToCart
                      ? 'bg-success-500 text-white'
                      : 'bg-neutral-900 text-white hover:bg-primary-900'
                  }`}
                >
                  {selectionError ? (
                    selectionError
                  ) : addedToCart ? (
                    <>
                      <Check className="w-4 h-4" />
                      Added!
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-4 h-4" />
                      Add to Cart
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    if (!isWishlisted) trackAddToWishlist(product);
                    setIsWishlisted(!isWishlisted);
                  }}
                  className={`p-3 rounded-lg border transition-all duration-300 ${
                    isWishlisted
                      ? 'border-red-200 bg-red-50 text-red-500'
                      : 'border-neutral-200  text-neutral-400 hover:text-red-500 hover:border-red-200'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-red-500' : ''}`} />
                </button>
              </div>

              <button
                onClick={handleBuyNow}
                disabled={!!selectionError}
                className="w-full py-3 bg-primary-900 text-white rounded-lg font-semibold text-sm hover:bg-primary-800 transition-all duration-300 mb-5 disabled:bg-neutral-300 disabled:cursor-not-allowed"
              >
                {selectionError ? selectionError : 'Buy Now'}
              </button>

              <div className="grid grid-cols-3 gap-3 pt-5 border-t border-neutral-200  mt-auto">
                <div className="flex flex-col items-center gap-1.5 p-2 bg-neutral-50  rounded-lg">
                  <Shield className="w-4 h-4 text-neutral-400" />
                  <span className="text-[10px] font-medium text-neutral-600 text-center">2-Year Warranty</span>
                </div>
                <div className="flex flex-col items-center gap-1.5 p-2 bg-neutral-50  rounded-lg">
                  <RotateCcw className="w-4 h-4 text-neutral-400" />
                  <span className="text-[10px] font-medium text-neutral-600 text-center">30-Day Returns</span>
                </div>
                <div className="flex flex-col items-center gap-1.5 p-2 bg-neutral-50  rounded-lg">
                  <Truck className="w-4 h-4 text-neutral-400" />
                  <span className="text-[10px] font-medium text-neutral-600 text-center">Standard Delivery</span>
                </div>
              </div>

              <button
                onClick={() => {
                  onClose();
                  window.location.href = productUrl(product._id);
                }}
                className="mt-4 text-sm text-primary-900 font-medium hover:underline text-center"
              >
                View Full Details →
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default QuickViewModal;
