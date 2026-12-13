'use client';

import React from 'react';
import { useRouter } from 'next/navigation';

const FilterTabs = ({ activeFilter, setActiveFilter }) => {
  const router = useRouter();

  const tabs = [
    { id: 'all', label: 'All Products' },
    { id: 'men', label: 'Men' },
    { id: 'women', label: 'Women' },
    { id: 'dresses', label: 'Dresses' },
    // Fragrances hidden from storefront (category/products kept in Admin).
    { id: 'backpacks', label: 'Backpacks' },
    { id: 'new', label: 'New Arrivals' },
    { id: 'popular', label: 'Popular' },
    { id: 'sale', label: 'Sale' },
  ];

  const handleTabClick = (tabId) => {
    setActiveFilter(tabId);
    if (tabId === 'all') {
      router.push('/', { scroll: false });
    } else {
      router.push(`/?category=${tabId}`, { scroll: false });
    }
  };

  return (
    <section className="sticky top-16 z-30 bg-ivory/95 backdrop-blur-md border-b border-neutral-200">
      <div className="container">
        <div className="flex items-center gap-1.5 py-3 overflow-x-auto scrollbar-hide">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleTabClick(tab.id)}
              aria-pressed={activeFilter === tab.id}
              className={`flex-shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 ${
                activeFilter === tab.id
                  ? 'bg-primary-900 text-cream shadow-warm-sm'
                  : 'text-neutral-600 hover:text-primary-900 hover:bg-sand-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FilterTabs;
