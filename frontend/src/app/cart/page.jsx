'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useCart } from '../../context/CartContext';
import { getImageUrl, productImageForItem } from '../../lib/image';
import { productUrl } from '../../lib/routes';
import { formatBDT } from '../../lib/format';
import {
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  ArrowLeft,
  Truck,
  Shield,
  RotateCcw,
  Tag,
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function CartPage() {
  const router = useRouter();
  const { items, removeItem, updateQuantity, clearCart, subtotal, itemCount } = useCart();

  const shippingCost = subtotal > 100 ? 0 : 10;
  const tax = subtotal * 0.08;
  const total = subtotal + shippingCost + tax;

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center px-4">
        <div className="text-center">
          <ShoppingBag size={64} className="mx-auto text-neutral-300 mb-4" />
          <h2 className="font-display text-4xl font-medium text-ink mb-2">Your cart is empty</h2>
          <p className="text-neutral-500 mb-6">Looks like you haven't added anything yet.</p>
          <button
            onClick={() => router.push('/')}
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary-900 hover:bg-primary-800 text-cream font-semibold rounded-full transition-colors shadow-warm-sm"
          >
            <ArrowLeft size={18} />
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-medium text-ink">Shopping Cart</h1>
            <p className="text-neutral-500 mt-1">{itemCount} item{itemCount !== 1 ? 's' : ''} in your cart</p>
          </div>
          <button
            onClick={() => router.push('/')}
            className="flex items-center gap-2 text-sm text-primary-900 hover:text-primary-700 font-medium transition-colors"
          >
            <ArrowLeft size={16} />
            Continue Shopping
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            {items.map((item) => {
              const { product, quantity } = item;
              return (
                <div
                  key={`${product._id}-${item.selectedSize || ''}-${item.selectedColor || ''}`}
                  className="bg-white rounded-3xl border border-neutral-200 shadow-warm-sm p-4 sm:p-6 flex gap-4 sm:gap-6"
                >
                <button
                  onClick={() => router.push(productUrl(product._id))}
                  className="flex-shrink-0 w-24 h-24 sm:w-32 sm:h-32 bg-sand-100 rounded-2xl overflow-hidden relative"
                >
                  {productImageForItem(item) ? (
                    <Image
                      src={getImageUrl(productImageForItem(item))}
                      alt={product.name}
                      fill
                      sizes="(max-width: 640px) 96px, 128px"
                      className="object-contain"
                    />
                  ) : (
                    <div className="flex items-center justify-center h-full">
                      <span className="text-2xl font-bold text-neutral-200">{product.name?.charAt(0) || 'R'}</span>
                    </div>
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <button
                    onClick={() => router.push(productUrl(product._id))}
                    className="text-left"
                  >
                    <h3 className="font-display text-xl font-medium text-ink hover:text-primary-900 transition-colors truncate">
                      {product.name}
                    </h3>
                  </button>
                  {product.material && (
                    <p className="text-sm text-neutral-500 mt-0.5">{product.material}</p>
                  )}
                  <div className="flex items-center gap-2 flex-wrap mt-1">
                    {item.selectedSize && (
                      <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-full bg-sand-100 text-neutral-700 border border-neutral-200">
                        Size: {item.selectedSize}
                      </span>
                    )}
                    {item.selectedColor && (
                      <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-full bg-sand-100 text-neutral-700 border border-neutral-200">
                        Colour: {item.selectedColor}
                      </span>
                    )}
                  </div>

                  <div className="flex items-end justify-between mt-4">
                    <div className="flex items-center border border-neutral-300 rounded-full bg-white">
                      <button
                        onClick={() => updateQuantity(product._id, quantity - 1)}
                        aria-label="Decrease quantity"
                        className="p-2 hover:bg-sand-100 transition-colors rounded-l-full"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="px-3 text-sm font-medium min-w-[36px] text-center">
                        {quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(product._id, quantity + 1)}
                        aria-label="Increase quantity"
                        className="p-2 hover:bg-sand-100 transition-colors rounded-r-full"
                      >
                        <Plus size={14} />
                      </button>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="font-bold text-primary-900">
                          {formatBDT(product.price * quantity)}
                        </p>
                        {quantity > 1 && (
                          <p className="text-xs text-neutral-400">{formatBDT(product.price)} each</p>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          removeItem(product._id);
                          toast.success('Item removed from cart');
                        }}
                        aria-label="Remove item"
                        className="p-2 text-neutral-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

            <div className="flex justify-end">
              <button
                onClick={() => {
                  clearCart();
                  toast.success('Cart cleared');
                }}
                className="text-sm text-neutral-500 hover:text-red-500 transition-colors"
              >
                Clear entire cart
              </button>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="bg-white rounded-3xl border border-neutral-200 shadow-warm-sm p-6 sticky top-24">
              <h2 className="font-display text-2xl font-medium text-ink mb-5">Order Summary</h2>

              <div className="flex gap-2 mb-6">
                <div className="flex-1 relative">
                  <Tag size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    placeholder="Coupon code"
                    className="w-full pl-9 pr-3 py-2 border border-neutral-300 rounded-full text-sm focus:outline-none focus:border-primary-700 focus:ring-2 focus:ring-primary-700/30"
                  />
                </div>
                <button className="px-4 py-2 bg-primary-900 text-cream text-sm font-medium rounded-full hover:bg-primary-800 transition-colors">
                  Apply
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span>{formatBDT(subtotal)}</span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>Shipping</span>
                  <span>{formatBDT(shippingCost)}</span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>Tax</span>
                  <span>{formatBDT(tax)}</span>
                </div>
                <div className="border-t border-neutral-200 pt-3 flex justify-between font-bold text-ink text-base">
                  <span>Total</span>
                  <span className="text-primary-900">{formatBDT(total)}</span>
                </div>
              </div>

              <button
                onClick={() => router.push('/checkout')}
                className="w-full mt-6 px-6 py-3 bg-primary-900 hover:bg-primary-800 text-cream font-semibold rounded-full transition-colors shadow-warm-sm"
              >
                Proceed to Checkout
              </button>

              <div className="mt-6 space-y-2">
                <div className="flex items-center gap-2 text-xs text-neutral-500">
                  <Shield size={14} className="text-primary-900" />
                  Cash on Delivery — pay when your order arrives
                </div>
                <div className="flex items-center gap-2 text-xs text-neutral-500">
                  <RotateCcw size={14} className="text-primary-900" />
                  3-day easy returns on unused pieces
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
