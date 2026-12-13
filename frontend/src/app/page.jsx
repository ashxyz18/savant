import { Suspense } from 'react';
import App from '../App';

// Fragrances is hidden from the storefront (nav, filters, tiles, footer and
// public product listings) but intentionally NOT deleted: the category and
// its products still exist in Admin/DB and can be unhidden by removing
// 'fragrances' from HIDDEN_CATEGORY_SLUGS.
const HIDDEN_CATEGORY_SLUGS = ['fragrances'];

const VALID_CATEGORIES = ['men', 'women', 'dresses', 'backpacks', 'new', 'popular', 'sale', 'featured'];
const TILE_CATEGORIES = ['men', 'women', 'dresses', 'backpacks'];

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

async function fetchCategories() {
  const base = (process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api').replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/categories`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export default async function Home({ searchParams }) {
  const category = searchParams?.category;
  const sub = searchParams?.sub || '';
  const filter = searchParams?.filter;
  const search = (searchParams?.search || '').trim();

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

  const mainParams = { page: '1', limit: '12', sort: 'featured' };
  if (search) mainParams.search = search;
  else {
    if (activeFilter !== 'all') mainParams.category = activeFilter;
    if (activeSubcategory) mainParams.subcategory = activeSubcategory;
  }

  // Parallel server fetches: main grid + featured row + category records +
  // one fallback cover image per category tile.
  let [data, featuredData, categories, ...tileResults] = await Promise.all([
    fetchProducts(mainParams),
    fetchProducts({ page: '1', limit: '8', sort: 'featured', featured: 'true' }),
    fetchCategories(),
    ...TILE_CATEGORIES.map((c) => fetchProducts({ page: '1', limit: '1', sort: 'featured', category: c })),
  ]);

  // No products flagged featured yet — fall back to newest so the row still shows.
  if (!featuredData?.products?.length) {
    featuredData = await fetchProducts({ page: '1', limit: '8', sort: 'newest' });
  }

  // Collection thumbnails: the picture the admin uploaded for that category
  // wins. Only when a category has no uploaded image do we fall back to its
  // first featured product photo (and then to the gradient tile).
  const categoryBySlug = {};
  for (const cat of categories || []) {
    const slug = String(cat?.slug || '').trim().toLowerCase();
    if (slug) categoryBySlug[slug] = cat;
  }
  const categoryImages = {};
  TILE_CATEGORIES.forEach((c, i) => {
    const uploaded = categoryBySlug[c]?.image;
    categoryImages[c] = uploaded || tileResults[i]?.products?.[0]?.images?.[0] || null;
  });
  // Keep hidden categories all the way out of public listings.
  HIDDEN_CATEGORY_SLUGS.forEach((slug) => { categoryImages[slug] = null; });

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
