const UPLOAD_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api').replace('/api', '');

export const getImageUrl = (img) => {
  if (!img) return '';
  if (typeof img === 'object') img = img.url || img.src || '';
  if (!img || typeof img !== 'string') return '';
  if (img.startsWith('http') || img.startsWith('data:') || img.startsWith('blob:')) return img;
  return `${UPLOAD_URL}${img}`;
};

// A usable image reference: absolute URL (or data/blob/local upload path)
// with more than a stray character. Guards galleries against legacy
// corrupted entries such as "[" or "]" that older uploads may have stored.
export const isUsableImageRef = (v) =>
  typeof v === 'string' &&
  v.trim().length > 1 &&
  (v.startsWith('http') || v.startsWith('/uploads/') || v.startsWith('data:image/') || v.startsWith('blob:'));

// Gallery images filtered to usable references only (drops legacy junk
// entries so a broken first item can't hide the real photos).
export const usableImages = (list) =>
  (Array.isArray(list) ? list : []).filter(isUsableImageRef);

// First usable gallery image (raw value, before getImageUrl) or ''.
export const primaryImageOf = (product) => usableImages(product?.images)[0] || '';

export const getLogoUrl = (logo) => {
  if (!logo) return '';
  if (logo.startsWith('http')) return logo;
  return `${UPLOAD_URL}${logo}`;
};

// --- Colour-variant pictures -------------------------------------------------
// A product colour variant may carry its own picture: colors[i].image
// (string URL or legacy string colours, which have none). Selecting that
// colour on the storefront swaps the gallery to the colour picture.

export const normalizeColor = (color) =>
  typeof color === 'string'
    ? { name: color, hex: '', image: null, stock: null }
    : { name: color?.name || '', hex: color?.hex || '', image: color?.image || null, stock: color?.stock ?? null };

export const colorNameOf = (color) => normalizeColor(color).name;

// Picture URL for a colour variant (object form) or null when it has none.
export const colorImageOf = (color) => {
  const c = normalizeColor(color);
  return typeof c.image === 'string' && c.image ? c.image : null;
};

// The picture to show for a given selected colour index, or null to fall
// back to the normal gallery.
export const colorImageForIndex = (product, index) => {
  if (!product?.colors?.length) return null;
  return colorImageOf(product.colors[index]);
};

// Find the colour variant object matching a stored colour name (cart/order
// lines store the name, products store objects) — case-insensitive.
export const findColorVariant = (product, colorName) => {
  if (!product?.colors?.length || !colorName) return null;
  const wanted = String(colorName).trim().toLowerCase();
  return product.colors.find((c) => colorNameOf(c).trim().toLowerCase() === wanted) || null;
};

// --- Per-colour quantities ------------------------------------------------------
// Each colour may carry its own quantity (`stock`). When present it is that
// colour's independent inventory; when absent the colour shares the
// product-level `stock` (legacy products). The product-level `stock` is the
// SUM of the per-colour quantities whenever any colour carries one, so
// listing-level availability keeps working unchanged.

export const colorOwnStock = (color) => {
  const c = normalizeColor(color);
  if (c.stock === undefined || c.stock === null || c.stock === '') return null;
  const n = Number(c.stock);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
};

export const hasPerColorStock = (product) =>
  Array.isArray(product?.colors) && product.colors.some((c) => colorOwnStock(c) !== null);

// Available quantity for a colour name (or index): its own quantity when it
// has one, otherwise the shared product-level stock.
export const availableStockForColor = (product, colorNameOrIndex) => {
  if (!product) return 0;
  if (typeof colorNameOrIndex === 'number') {
    return colorOwnStock(product.colors?.[colorNameOrIndex]) ?? (Number(product.stock) || 0);
  }
  if (colorNameOrIndex && Array.isArray(product.colors)) {
    const wanted = String(colorNameOrIndex).trim().toLowerCase();
    const variant = product.colors.find((c) => colorNameOf(c).trim().toLowerCase() === wanted);
    const own = colorOwnStock(variant);
    if (own !== null) return own;
  }
  return Number(product.stock) || 0;
};

// Picture a cart/order line should display: the picture stored at add-to-cart
// time, else the picture of the matching colour variant, else gallery[0].
export const productImageForItem = (item) => {
  if (!item) return '';
  if (item.selectedColorImage) return item.selectedColorImage;
  const variant = findColorVariant(item.product, item.selectedColor);
  if (variant) {
    const img = colorImageOf(variant);
    if (img) return img;
  }
  if (item.image) return item.image;
  return item.product?.images?.[0] || item.product?.image || '';
};

// --- Banner media ------------------------------------------------------------
// A banner is either an image (`image`) or a video (`videoUrl`, with
// `mediaType: 'video'`). Older image banners have no mediaType/videoUrl.

const VIDEO_EXT = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;

export const bannerMediaType = (banner) => {
  if (!banner) return 'image';
  if (banner.mediaType === 'video' && banner.videoUrl) return 'video';
  if (banner.videoUrl && VIDEO_EXT.test(String(banner.videoUrl))) return 'video';
  return 'image';
};

// Optional portrait artwork uploaded just for phones (Admin → Banners →
// "Mobile image/video"). Wide desktop banners cropped on portrait screens
// lose both side edges, so banners may carry a second, mobile-sized file
// that the storefront swaps in below the sm breakpoint. Shape mirrors the
// desktop fields: `mobileMediaType` ('image' | 'video'), `mobileImage`,
// `mobileVideoUrl` — all optional, legacy banners simply omit them.
export const mobileBannerMediaType = (banner) => {
  if (!banner) return 'image';
  if (banner.mobileMediaType === 'video' && banner.mobileVideoUrl) return 'video';
  if (banner.mobileVideoUrl && VIDEO_EXT.test(String(banner.mobileVideoUrl))) return 'video';
  return 'image';
};

export const hasMobileBannerMedia = (banner) =>
  Boolean(banner?.mobileImage || banner?.mobileVideoUrl);

export const isBannerLive = (b) => {
  if (!b) return false;
  const now = Date.now();
  return (!b.startDate || new Date(b.startDate).getTime() <= now)
    && (!b.endDate || new Date(b.endDate).getTime() >= now);
};

// Live (in-date-range) banners for a position, in display order.
export const liveBanners = (banners) => (banners || []).filter(isBannerLive);

export const BANNER_ROTATE_MS = 4000;

