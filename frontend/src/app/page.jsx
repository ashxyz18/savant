import { Suspense } from 'react';
import App from '../App';

const VALID_CATEGORIES = ['men', 'women', 'dresses', 'fragrances', 'backpacks', 'new', 'popular', 'sale', 'featured'];
const TILE_CATEGORIES = ['men', 'women', 'dresses', 'fragrances', 'backpacks'];

async function fetchProducts(paramsInput) {
  const base = (process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api').replace(/\/$/, '');
  const params = new URLSearchParams(paramsInput);
  try {
    const res = await fetch(`${base}/products?${params.toString()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export default async function Home({ searchParams }) {
  const category = searchParams?.category;
  const sub = searchParams?.sub || '';
  const filter = searchParams?.filter;
  const search = (searchParams?.search || '').trim();

  let activeFilter = 'all';
  let activeSubcategory = '';
  if (category && VALID_CATEGORIES.includes(category)) {
    activeFilter = category;
    activeSubcategory = sub;
  } else if (filter && VALID_CATEGORIES.includes(filter)) {
    activeFilter = filter;
  }

  const mainParams = { page: '1', limit: '12', sort: 'featured' };
  if (search) mainParams.search = search;
  else {
    if (activeFilter !== 'all') mainParams.category = activeFilter;
    if (activeSubcategory) mainParams.subcategory = activeSubcategory;
  }

  // Parallel server fetches: main grid + featured row + one cover image per category tile.
  let [data, featuredData, ...tileResults] = await Promise.all([
    fetchProducts(mainParams),
    fetchProducts({ page: '1', limit: '8', sort: 'featured', featured: 'true' }),
    ...TILE_CATEGORIES.map((c) => fetchProducts({ page: '1', limit: '1', sort: 'featured', category: c })),
  ]);

  // No products flagged featured yet — fall back to newest so the row still shows.
  if (!featuredData?.products?.length) {
    featuredData = await fetchProducts({ page: '1', limit: '8', sort: 'newest' });
  }

  const categoryImages = {};
  TILE_CATEGORIES.forEach((c, i) => {
    categoryImages[c] = tileResults[i]?.products?.[0]?.images?.[0] || null;
  });

  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-neutral-200 border-t-neutral-900" />
      </div>
    }>
      <App
        key={`${activeFilter}:${activeSubcategory}:${search}`}
        initialFilter={activeFilter}
        initialSubcategory={activeSubcategory}
        initialSearch={search}
        initialProducts={data?.products || []}
        initialPagination={data?.pagination || null}
        featuredProducts={featuredData?.products || []}
        categoryImages={categoryImages}
      />
    </Suspense>
  );
}
