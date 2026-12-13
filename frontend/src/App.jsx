'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowUp } from 'lucide-react';
import Navbar from './components/Navbar';
import AnnouncementBar from './components/AnnouncementBar';
import Hero from './components/Hero';
import CategoryTiles from './components/CategoryTiles';
import FeaturedRow from './components/FeaturedRow';
import PromoBanner from './components/PromoBanner';
import FilterTabs from './components/FilterTabs';
import ProductGrid from './components/ProductGrid';
import CategoryBanner from './components/CategoryBanner';
import PopupBanner from './components/PopupBanner';
import MobileBottomBar from './components/MobileBottomBar';
import Footer from './components/Footer';
import { useScrollPosition } from './hooks/useScrollReveal';

const Features = dynamic(() => import('./components/Features'), {
  loading: () => <div className="py-20 bg-white" />,
});

const RecentlyViewed = dynamic(() => import('./components/RecentlyViewed'), {
  loading: () => null,
});

const QuickViewModal = dynamic(() => import('./components/QuickViewModal'), {
  ssr: false,
  loading: () => null,
});

function App({ initialFilter = 'all', initialSubcategory = '', initialSearch = '', initialProducts = [], initialPagination = null, featuredProducts = [], categoryImages = {} }) {
  const [activeFilter, setActiveFilter] = useState(initialFilter);
  const [activeSubcategory, setActiveSubcategory] = useState(initialSubcategory);
  const [quickViewProductId, setQuickViewProductId] = useState(null);
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const scrolled = useScrollPosition(400);

  const handleFilterChange = (filter) => {
    setActiveFilter(filter);
    setActiveSubcategory('');
  };

  const openQuickView = (productId) => {
    setQuickViewProductId(productId);
    setQuickViewOpen(true);
  };

  const closeQuickView = () => {
    setQuickViewOpen(false);
    setTimeout(() => setQuickViewProductId(null), 300);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToShop = () => {
    document.getElementById('product-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const selectCategory = (slug) => {
    setActiveFilter(slug);
    setActiveSubcategory('');
    scrollToShop();
  };

  const shopSale = () => {
    setActiveFilter('sale');
    setActiveSubcategory('');
    scrollToShop();
  };

  return (
    <div className="min-h-screen bg-ivory pb-16 lg:pb-0">
      <AnnouncementBar />
      <Navbar />
      <Hero />
      {/* Product-first flow (Gootipa/GrabGo-style): bestsellers up top,
          then promo band, then collection takeovers, then the full shop grid. */}
      <FeaturedRow products={featuredProducts} onQuickView={openQuickView} />
      <PromoBanner onShopSale={shopSale} />
      <CategoryTiles categoryImages={categoryImages} onSelect={selectCategory} />
      <FilterTabs
        activeFilter={activeFilter}
        setActiveFilter={handleFilterChange}
      />
      <CategoryBanner activeFilter={activeFilter} />
      <ProductGrid activeFilter={activeFilter} activeSubcategory={activeSubcategory} onQuickView={openQuickView} initialProducts={initialProducts} initialPagination={initialPagination} initialSearch={initialSearch} />
      <Features />
      <RecentlyViewed />
      
      <Footer />
      <MobileBottomBar onShop={scrollToShop} />

      {/* Quick View Modal */}
      <QuickViewModal
        productId={quickViewProductId}
        isOpen={quickViewOpen}
        onClose={closeQuickView}
      />

      <PopupBanner />

      {/* Scroll to Top Button */}
      <button
        onClick={scrollToTop}
        className={`fixed bottom-6 right-6 z-50 w-12 h-12 bg-primary-900 text-cream rounded-full shadow-warm flex items-center justify-center transition-all duration-300 hover:bg-primary-800 hover:shadow-warm-lg hover:scale-110 active:scale-95 ${
          scrolled
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
        aria-label="Scroll to top"
      >
        <ArrowUp className="w-5 h-5" />
      </button>
    </div>
  );
}

export default App;
