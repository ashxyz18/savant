'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { X, Heart, Trash2, ShoppingCart } from 'lucide-react';
import api from '../lib/api';
import { getImageUrl, productHasVariants } from '../lib/image';
import { productUrl } from '../lib/routes';
import { formatBDT } from '../lib/format';
import { useWishlist } from '../context/WishlistContext';
import { useCart } from '../context/CartContext';
import toast from 'react-hot-toast';

export default function WishlistDrawer({ open, onClose }) {
  const router = useRouter();
  const { ids, toggle } = useWishlist();
  const { addItem } = useCart();
  const [products, setProducts] = useState([]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      const results = await Promise.all(
        ids.slice(0, 30).map((id) => api.getProduct(id).catch(() => null))
      );
      if (!cancelled) setProducts(results.filter(Boolean));
    })();
    return () => { cancelled = true; };
  }, [open, ids]);

  if (!open) return null;

  const goToProduct = (id) => {
    onClose();
    router.push(productUrl(id));
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <aside
        className="absolute right-0 top-0 h-full w-full max-w-sm bg-white  border-l border-neutral-200  shadow-2xl flex flex-col animate-in slide-in-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 ">
          <h3 className="font-display text-lg font-bold text-neutral-900  flex items-center gap-2">
            <Heart className="w-5 h-5 text-primary-900  fill-primary-900 " />
            Wishlist ({ids.length})
          </h3>
          <button onClick={onClose} aria-label="Close wishlist" className="p-1 rounded-lg hover:bg-neutral-100  transition-colors">
            <X className="w-5 h-5 text-neutral-500" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {products.length === 0 ? (
            <p className="text-center text-sm text-neutral-500 py-10">
              {ids.length === 0
                ? 'Tap the heart on any product to save it here.'
                : 'Loading your saved pieces…'}
            </p>
          ) : (
            products.map((p) => (
              <div key={p._id} className="flex items-center gap-3 rounded-xl border border-neutral-200  p-2.5">
                <button onClick={() => goToProduct(p._id)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <div className="w-14 h-14 rounded-lg bg-neutral-100  overflow-hidden shrink-0">
                    {p.images?.[0] ? (
                      <Image src={getImageUrl(p.images[0])} alt="" width={56} height={56} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-neutral-400 font-bold">{p.name?.charAt(0) || 'S'}</div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-900  truncate">{p.name}</p>
                    <p className="text-sm font-bold text-primary-900 ">{formatBDT(p.price)}</p>
                  </div>
                </button>
                <button
                  onClick={() => {
                    // Variant products go to the product page to pick colour/size.
                    if (productHasVariants(p)) { goToProduct(p._id); return; }
                    addItem(p, 1);
                    toast.success('Added to cart');
                  }}
                  aria-label={productHasVariants(p) ? 'Select colour and size' : 'Add to cart'}
                  title={productHasVariants(p) ? 'Select colour & size' : 'Add to cart'}
                  className="p-2 rounded-lg bg-primary-900 text-white hover:bg-primary-800 transition-colors"
                >
                  <ShoppingCart className="w-4 h-4" />
                </button>
                <button
                  onClick={() => toggle(p._id)}
                  aria-label="Remove from wishlist"
                  className="p-2 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-neutral-100  transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
