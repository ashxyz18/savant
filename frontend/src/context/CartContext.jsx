'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { trackAddToCart } from '../lib/metaPixelEvents';

const CartContext = createContext(null);

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

export const CartProvider = ({ children }) => {
  const [items, setItems] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Load cart from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('roseo_cart');
      if (stored) {
        setItems(JSON.parse(stored));
      }
    } catch {
      localStorage.removeItem('roseo_cart');
    }
    setIsLoaded(true);
  }, []);

  // Persist cart to localStorage
  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem('roseo_cart', JSON.stringify(items));
    }
  }, [items, isLoaded]);

  const addItem = useCallback((product, quantity = 1, selectedSize = null, selectedColor = null) => {
    // Meta Pixel: AddToCart for every addition (card, product page, quick view).
    trackAddToCart(product, quantity);
    // Remember the picture of the chosen colour variant (if any) so the
    // cart/checkout line shows that colour's picture, Shopify-style.
    const variant = (product.colors || []).find((c) =>
      (typeof c === 'string' ? c : c?.name || '') === (selectedColor || '')
    );
    const selectedColorImage =
      variant && typeof variant === 'object' && typeof variant.image === 'string' && variant.image
        ? variant.image
        : null;

    setItems((prev) => {
      const existing = prev.find(
        (item) =>
          item.product._id === product._id &&
          item.selectedSize === selectedSize &&
          item.selectedColor === selectedColor
      );
      if (existing) {
        return prev.map((item) =>
          item.product._id === product._id &&
          item.selectedSize === selectedSize &&
          item.selectedColor === selectedColor
            ? { ...item, quantity: item.quantity + quantity, selectedColorImage: item.selectedColorImage || selectedColorImage }
            : item
        );
      }
      return [...prev, { product, quantity, selectedSize, selectedColor, selectedColorImage }];
    });
  }, []);

  // Lines are identified by product + colour + size (each variant is its own
  // line). Callers may pass a productId (legacy: affects every variant of it)
  // or a lineKey "productId|color|size" to target one exact variant.
  const lineMatches = (item, target) => {
    if (!target) return false;
    if (typeof target === 'string' && target.includes('|')) {
      const [pid, color, size] = target.split('|');
      return item.product._id === pid && (item.selectedColor || '') === (color || '') && (item.selectedSize || '') === (size || '');
    }
    return item.product._id === target;
  };

  const removeItem = useCallback((productId) => {
    setItems((prev) => prev.filter((item) => !lineMatches(item, productId)));
  }, []);

  const updateQuantity = useCallback((productId, quantity) => {
    if (quantity <= 0) {
      removeItem(productId);
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        lineMatches(item, productId) ? { ...item, quantity } : item
      )
    );
  }, [removeItem]);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        itemCount,
        subtotal,
        isLoaded,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};
