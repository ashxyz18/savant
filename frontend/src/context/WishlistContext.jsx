'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const WishlistContext = createContext({ ids: [], count: 0, has: () => false, toggle: () => {} });
export const useWishlist = () => useContext(WishlistContext);

const STORAGE_KEY = 'savant_wishlist';

export function WishlistProvider({ children }) {
  const [ids, setIds] = useState([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) setIds(JSON.parse(raw).filter(Boolean));
    } catch {}
  }, []);

  const persist = useCallback((next) => {
    setIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const toggle = useCallback((id) => {
    setIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const has = useCallback((id) => ids.includes(id), [ids]);

  return (
    <WishlistContext.Provider value={{ ids, count: ids.length, has, toggle }}>
      {children}
    </WishlistContext.Provider>
  );
}
