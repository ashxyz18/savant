'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Home, LayoutGrid, ShoppingCart, User } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export default function MobileBottomBar({ onShop }) {
  const router = useRouter();
  const { itemCount } = useCart();
  const { user } = useAuth();

  const btn = "flex-1 flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold uppercase tracking-wider";

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-ivory/95 backdrop-blur-md border-t border-neutral-200 shadow-warm pb-[env(safe-area-inset-bottom)]">
      <div className="flex">
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className={`${btn} text-primary-900`}
          aria-label="Home"
        >
          <Home className="w-5 h-5" />
          Home
        </button>
        <button
          onClick={onShop}
          className={`${btn} text-neutral-600`}
          aria-label="Shop products"
        >
          <LayoutGrid className="w-5 h-5" />
          Shop
        </button>
        <button
          onClick={() => router.push('/cart')}
          className={`${btn} relative text-neutral-600`}
          aria-label="Cart"
        >
          <ShoppingCart className="w-5 h-5" />
          Cart
          {itemCount > 0 && (
            <span className="absolute top-1 right-[calc(50%-18px)] bg-primary-900 text-cream text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">
              {itemCount > 9 ? '9+' : itemCount}
            </span>
          )}
        </button>
        <button
          onClick={() => router.push(user ? '/account' : '/login')}
          className={`${btn} text-neutral-600`}
          aria-label="Account"
        >
          <User className="w-5 h-5" />
          Account
        </button>
      </div>
    </nav>
  );
}
