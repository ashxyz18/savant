'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search, ShoppingCart, Heart, User, Menu, X, ChevronDown } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import SearchOverlay from './SearchOverlay';
import WishlistDrawer from './WishlistDrawer';

const navCategories = [
  {
    label: 'Men',
    slug: 'men',
    subsections: [
      { label: 'Wallets', slug: 'wallets' },
      { label: 'Belts', slug: 'belts' },
      { label: 'Bags', slug: 'bags' },
      { label: 'Accessories', slug: 'accessories' },
    ],
  },
  {
    label: 'Women',
    slug: 'women',
    subsections: [
      { label: 'Handbags', slug: 'handbags' },
      { label: 'Clutches', slug: 'clutches' },
      { label: 'Wallets', slug: 'wallets' },
      { label: 'Accessories', slug: 'accessories' },
    ],
  },
  {
    label: 'Dresses',
    slug: 'dresses',
    subsections: [
      { label: 'Casual', slug: 'casual' },
      { label: 'Party', slug: 'party' },
      { label: 'Maxi', slug: 'maxi' },
      { label: 'Kurti', slug: 'kurti' },
      { label: 'Abaya', slug: 'abaya' },
    ],
  },
  // Fragrances hidden from the storefront nav (category kept in Admin).
  {
    label: 'Backpacks',
    slug: 'backpacks',
    subsections: [
      { label: 'Laptop Bags', slug: 'laptop' },
      { label: 'Travel', slug: 'travel' },
      { label: 'Casual', slug: 'casual' },
    ],
  },
];

const Navbar = () => {
  const router = useRouter();
  const { itemCount } = useCart();
  const { user } = useAuth();
  const { count: wishlistCount } = useWishlist();
  const [searchOpen, setSearchOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [mobileSubmenu, setMobileSubmenu] = useState(null);
  const dropdownRef = useRef(null);
  const dropdownTimeout = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleDropdownEnter = (label) => {
    clearTimeout(dropdownTimeout.current);
    setOpenDropdown(label);
  };

  const handleDropdownLeave = () => {
    dropdownTimeout.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 150);
  };

  const navigateCategory = (category, subsection) => {
    const params = subsection
      ? `category=${category}&sub=${subsection}`
      : `category=${category}`;
    router.push(`/?${params}`);
    setOpenDropdown(null);
    setIsMenuOpen(false);
    setMobileSubmenu(null);
  };

  return (
    <>
    <nav className="sticky top-0 z-50 bg-ivory/90 backdrop-blur-md border-b border-neutral-200 shadow-warm-sm">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div className="flex items-center">
            <button
              className="lg:hidden mr-1 p-2 rounded-lg hover:bg-ivory-soft transition-colors"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
            >
              {isMenuOpen ? (
                <X className="w-5 h-5 text-primary-900" />
              ) : (
                <Menu className="w-5 h-5 text-primary-900" />
              )}
            </button>
            <button onClick={() => router.push('/')} className="flex items-center" aria-label="SAVANT home">
              <img
                src="/savant-logo.png"
                alt="SAVANT"
                className="h-10 sm:h-11 w-auto object-contain"
              />
            </button>
          </div>

          {/* Desktop Menu with Dropdowns */}
          <div className="hidden lg:flex items-center gap-1" ref={dropdownRef}>
            {navCategories.map((cat) => (
              <div
                key={cat.label}
                className="relative"
                onMouseEnter={() => handleDropdownEnter(cat.label)}
                onMouseLeave={handleDropdownLeave}
              >
                <button
                  onClick={() => navigateCategory(cat.slug)}
                  className={`flex items-center gap-1 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                    openDropdown === cat.label
                      ? 'bg-primary-900 text-cream'
                      : 'text-neutral-700 hover:text-primary-900 hover:bg-sand-100'
                  }`}
                >
                  {cat.label}
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${
                      openDropdown === cat.label ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Dropdown */}
                {openDropdown === cat.label && (
                  <div className="absolute top-full left-0 mt-2 w-56 bg-white rounded-2xl shadow-warm-lg border border-neutral-200 py-2 animate-in fade-in slide-down">
                    <button
                      onClick={() => navigateCategory(cat.slug)}
                      className="w-full text-left px-4 py-2.5 text-sm font-semibold text-ink hover:bg-sand-50 transition-colors"
                    >
                      All {cat.label}
                    </button>
                    <div className="mx-4 my-1 border-t border-neutral-200" />
                    {cat.subsections.map((sub) => (
                      <button
                        key={sub.slug}
                        onClick={() => navigateCategory(cat.slug, sub.slug)}
                        className="w-full text-left px-4 py-2.5 text-sm text-neutral-600 hover:text-primary-900 hover:bg-sand-50 transition-colors"
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            <button
              onClick={() => router.push('/?filter=sale')}
              className="px-4 py-2 rounded-full text-sm font-semibold text-champagne-dark hover:bg-sand-100 transition-colors"
            >
              Sale
            </button>

            <button
              onClick={() => router.push('/?filter=new')}
              className="px-4 py-2 rounded-full text-sm font-medium text-neutral-700 hover:text-primary-900 hover:bg-sand-100 transition-colors"
            >
              New Arrivals
            </button>
          </div>

          {/* Right Side */}
          <div className="flex items-center gap-1">
            {/* Search */}
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Search products"
              className="p-2 rounded-full hover:bg-sand-100 transition-colors"
            >
              <Search className="w-5 h-5 text-neutral-700" />
            </button>

            <button
              onClick={() => setWishlistOpen(true)}
              aria-label="Open wishlist"
              className="relative p-2 rounded-full hover:bg-sand-100 transition-colors"
            >
              <Heart className="w-5 h-5 text-neutral-700" />
              {wishlistCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-primary-900 text-cream text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">
                  {wishlistCount > 9 ? '9+' : wishlistCount}
                </span>
              )}
            </button>

            <button
              onClick={() => router.push('/cart')}
              className="relative p-2 rounded-full hover:bg-sand-100 transition-colors"
            >
              <ShoppingCart className="w-5 h-5 text-neutral-700" />
              {itemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-primary-900 text-cream text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">
                  {itemCount > 9 ? '9+' : itemCount}
                </span>
              )}
            </button>

            <button
              onClick={() => router.push(user ? '/account' : '/login')}
              aria-label={user ? 'Your account' : 'Sign in'}
              className="p-2 rounded-full hover:bg-sand-100 transition-colors"
            >
              <User className="w-5 h-5 text-neutral-700" />
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {isMenuOpen && (
          <div className="lg:hidden bg-ivory border-t border-neutral-200 py-4 max-h-[80vh] overflow-y-auto">
            {/* Mobile Search */}
            <div className="px-4 mb-4">
              <button
                onClick={() => { setIsMenuOpen(false); setSearchOpen(true); }}
                className="w-full flex items-center gap-3 pl-3 pr-4 py-2.5 bg-white border border-neutral-200 rounded-full text-sm text-neutral-500 shadow-warm-sm"
              >
                <Search className="text-neutral-400 w-4 h-4" />
                Search products…
              </button>
            </div>

            {/* Mobile Nav Categories */}
            <div className="space-y-1 px-2">
              {navCategories.map((cat) => (
                <div key={cat.label}>
                  <button
                    onClick={() =>
                      setMobileSubmenu(mobileSubmenu === cat.label ? null : cat.label)
                    }
                    className="flex items-center justify-between w-full px-4 py-2.5 rounded-lg text-sm font-medium text-ink hover:bg-sand-100 transition-colors"
                  >
                    {cat.label}
                    <ChevronDown
                      size={16}
                      className={`transition-transform duration-200 ${
                        mobileSubmenu === cat.label ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {mobileSubmenu === cat.label && (
                    <div className="ml-4 space-y-1 mt-1">
                      <button
                        onClick={() => navigateCategory(cat.slug)}
                        className="block w-full text-left px-4 py-2 rounded-lg text-sm font-semibold text-primary-900 hover:bg-sand-100 transition-colors"
                      >
                        All {cat.label}
                      </button>
                      {cat.subsections.map((sub) => (
                        <button
                          key={sub.slug}
                          onClick={() => navigateCategory(cat.slug, sub.slug)}
                          className="block w-full text-left px-4 py-2 rounded-lg text-sm text-neutral-600 hover:text-primary-900 hover:bg-sand-100 transition-colors"
                        >
                          {sub.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              <button
                onClick={() => {
                  router.push('/?filter=sale');
                  setIsMenuOpen(false);
                }}
                className="block w-full text-left px-4 py-2.5 rounded-lg text-sm font-semibold text-champagne-dark hover:bg-sand-100 transition-colors"
              >
                Sale
              </button>

              <button
                onClick={() => {
                  router.push('/?filter=new');
                  setIsMenuOpen(false);
                }}
                className="block w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium text-ink hover:bg-sand-100 transition-colors"
              >
                New Arrivals
              </button>
            </div>
          </div>
        )}
      </div>
    </nav>
    <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    <WishlistDrawer open={wishlistOpen} onClose={() => setWishlistOpen(false)} />
    </>
  );
};

export default Navbar;
