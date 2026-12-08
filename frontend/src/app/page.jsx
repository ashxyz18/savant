import { Suspense } from 'react';
import App from '../App';

const VALID_CATEGORIES = ['men', 'women', 'dresses', 'fragrances', 'backpacks', 'new', 'popular', 'sale', 'featured'];

async function fetchInitialProducts(category, subcategory) {
  const base = (process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api').replace(/\/$/, '');
  const params = new URLSearchParams({ page: '1', limit: '12', sort: 'featured' });
  if (category && category !== 'all') params.set('category', category);
  if (subcategory) params.set('subcategory', subcategory);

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

  let activeFilter = 'all';
  let activeSubcategory = '';
  if (category && VALID_CATEGORIES.includes(category)) {
    activeFilter = category;
    activeSubcategory = sub;
  } else if (filter && VALID_CATEGORIES.includes(filter)) {
    activeFilter = filter;
  }

  const data = await fetchInitialProducts(activeFilter, activeSubcategory);

  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-neutral-200 border-t-neutral-900" />
      </div>
    }>
      <App
        key={`${activeFilter}:${activeSubcategory}`}
        initialFilter={activeFilter}
        initialSubcategory={activeSubcategory}
        initialProducts={data?.products || []}
        initialPagination={data?.pagination || null}
      />
    </Suspense>
  );
}
