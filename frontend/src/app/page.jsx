'use client';

import { Suspense, useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import api from '../lib/api';

// Static-export safe home page.
//
// This used to be a Server Component that read `searchParams` and fetched
// products at build time. That cannot work in a static export to S3: there
// is no server per-request, so `/` fails prerendering ("used
// `searchParams.category`"). The storefront is fully client-rendered anyway
// (ProductGrid/FeaturedRow/CategoryTiles refetch on mount), so the home page
// now renders the same client App and derives its initial filter/search from
// the URL on the client — identical behaviour, exportable to S3.
//
// App is still loaded via next/dynamic (unchanged) so the heavy storefront
// chunk stays code-split from this thin route shell.
const App = dynamic(() => import('../App'), { ssr: false });

// Fragrances is hidden from the storefront (nav, filters, tiles, footer and
// public product listings) but intentionally NOT deleted: the category and
// its products still exist in Admin/DB and can be unhidden by removing
// 'fragrances' from HIDDEN_CATEGORY_SLUGS.
const HIDDEN_CATEGORY_SLUGS = ['fragrances'];

const VALID_CATEGORIES = ['men', 'women', 'dresses', 'backpacks', 'new', 'popular', 'sale', 'featured'];
const TILE_CATEGORIES = ['men', 'women', 'dresses', 'backpacks'];

function HomeContent() {
  const searchParams = useSearchParams();
  const [featuredProducts, setFeaturedProducts] = useState([]);

  const category = searchParams?.get('category');
  const sub = searchParams?.get('sub') || '';
  const filter = searchParams?.get('filter');
  const search = (searchParams?.get('search') || '').trim();

  let activeFilter = 'all';
  let activeSubcategory = '';
  if (category && HIDDEN_CATEGORY_SLUGS.includes(category)) {
    // Hidden category in the URL (old link/bookmark) — show everything else.
    activeFilter = 'all';
  } else if (category && VALID_CATEGORIES.includes(category)) {
    activeFilter = category;
    activeSubcategory = sub;
  } else if (filter && VALID_CATEGORIES.includes(filter)) {
    activeFilter = filter;
  }

  // Fetch featured products for the home page row
  useEffect(() => {
    api.getProducts({ sort: 'featured', limit: 8 })
      .then((data) => setFeaturedProducts(data.products || []))
      .catch((error) => console.error('Failed to fetch featured products:', error));
  }, []);

  return (
    <App
      key={`${activeFilter}:${activeSubcategory}:${search}`}
      initialFilter={activeFilter}
      initialSubcategory={activeSubcategory}
      initialSearch={search}
      featuredProducts={featuredProducts}
    />
  );
}

export default function Home() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-neutral-200 border-t-neutral-900" />
      </div>
    }>
      <HomeContent />
    </Suspense>
  );
}
