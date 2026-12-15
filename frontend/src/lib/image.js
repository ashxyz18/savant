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
    ? { name: color, hex: '', image: null, stock: null, sizes: [] }
    : {
        name: color?.name || '',
        hex: color?.hex || '',
        image: color?.image || null,
        stock: color?.stock ?? null,
        sizes: Array.isArray(color?.sizes) ? color.sizes.map(normalizeSizeVariant) : [],
      };

// --- Per-colour size variants --------------------------------------------------
// A colour may carry its OWN sizes: colors[i].sizes = [{ name, stock, sku,
// barcode? }]. Each colour x size is then an independent inventory item with
// a unique code (its barcode): <productSKU>-<colour>-<size>. Mirrors the
// backend helpers in productController.js (variantCodeFor etc.).

export const normalizeInchValue = (v) => {
  if (v === undefined || v === null || v === '') return '';
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && String(v).trim() !== '' ? String(n) : '';
};

// Split a stored/combined label back into size + inch parts.
export const splitVariantLabel = (raw) => {
  const text = String(raw || '').trim();
  if (!text) return { size: '', inch: '' };
  const inchMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:"|in\b|inch)?\s*$/i);
  const inchVal = inchMatch && /(?:\"|in\b|inch)/i.test(text.slice(inchMatch.index))
    ? normalizeInchValue(inchMatch[1])
    : '';
  if (!inchVal) return { size: text.replace(/\s*·\s*$/, '').trim(), inch: '' };
  const sizePart = text.slice(0, inchMatch.index).replace(/[·\s-]+$/, '').trim();
  return { size: sizePart, inch: inchVal };
};

// Combined display label for a variant: "XL · 15\"", "XL", or "15\"".
export const variantLabelOf = (sizeOrInch, inch) => {
  const parsed = splitVariantLabel(sizeOrInch);
  const size = parsed.size;
  const inchVal = normalizeInchValue(inch) || parsed.inch;
  if (size && inchVal) return `${size} · ${inchVal}"`;
  if (size) return size;
  if (inchVal) return `${inchVal}"`;
  return '';
};

export const normalizeSizeVariant = (size) => {
  if (typeof size === 'string') {
    return { name: size, size: '', inch: '', type: 'size', stock: null, sku: '', barcode: '' };
  }
  const sizeName = String(size?.size ?? '').trim();
  const inchVal = normalizeInchValue(size?.inch);
  const label = variantLabelOf(sizeName || size?.name || '', inchVal) || String(size?.name || '').trim();
  return {
    name: label,
    size: sizeName,
    inch: inchVal,
    type: size?.type === 'inch' ? 'inch' : 'size',
    stock: size?.stock ?? null,
    sku: size?.sku || '',
    barcode: size?.barcode || '',
  };
};

export const colorSizeVariants = (color) => normalizeColor(color).sizes.filter((s) => s.name);

export const hasSizeVariants = (color) => colorSizeVariants(color).length > 0;

export const sizeOwnStock = (size) => {
  const s = normalizeSizeVariant(size);
  if (s.stock === undefined || s.stock === null || s.stock === '') return null;
  const n = Number(s.stock);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
};

// Sum of a colour's per-size quantities (null = no sized quantities).
export const colorSizesStockSum = (color) => {
  const sizes = colorSizeVariants(color);
  if (!sizes.length) return null;
  let total = 0;
  let any = false;
  for (const s of sizes) {
    const own = sizeOwnStock(s);
    if (own !== null) { total += own; any = true; }
  }
  return any ? total : null;
};

// Effective own quantity of a colour: size sum when sized, else its `stock`.
export const colorEffectiveStock = (color) => {
  const fromSizes = colorSizesStockSum(color);
  if (fromSizes !== null) return fromSizes;
  return colorOwnStock(color);
};

const slugCodePart = (value) =>
  String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 16);

// Unique code printed on a variant's barcode label. Inch is written
// "15IN", e.g. MN-0001-36-BLACK-XL-15IN.
export const variantCodeFor = (productSku, colorName, sizeName) => {
  const parsed = splitVariantLabel(sizeName);
  const parts = [slugCodePart(productSku), slugCodePart(colorName)];
  if (parsed.size) parts.push(slugCodePart(parsed.size));
  if (parsed.inch) parts.push(`${parsed.inch.replace('.', '')}IN`);
  return parts.filter(Boolean).join('-');
};

// Exact variant object for (colour name/index, size name), or null.
export const findSizeVariant = (product, colorNameOrIndex, sizeName) => {
  if (!product || !sizeName) return null;
  const variant =
    typeof colorNameOrIndex === 'number'
      ? product.colors?.[colorNameOrIndex]
      : findColorVariant(product, colorNameOrIndex);
  return colorSizeVariants(variant).find((s) => s.name === String(sizeName)) || null;
};

// Barcode payload for a variant: explicit barcode > variant SKU > generated
// code > product SKU.
export const variantBarcodeOf = (product, colorName, sizeName) => {
  const size = findSizeVariant(product, colorName, sizeName);
  if (size?.barcode) return size.barcode;
  if (size?.sku) return size.sku;
  const generated = variantCodeFor(product?.sku, colorName, sizeName);
  return generated || product?.sku || product?._id || '';
};

// Available quantity for an exact colour x size variant (falls back to the
// colour total, then the shared product stock, for legacy products).
export const availableStockForVariant = (product, colorNameOrIndex, sizeName) => {
  if (!product) return 0;
  const size = findSizeVariant(product, colorNameOrIndex, sizeName);
  const sizeStock = sizeOwnStock(size);
  if (sizeStock !== null) return sizeStock;
  const variant =
    typeof colorNameOrIndex === 'number'
      ? product.colors?.[colorNameOrIndex]
      : findColorVariant(product, colorNameOrIndex);
  const eff = colorEffectiveStock(variant);
  if (variant && eff !== null) return eff;
  return availableStockForColor(product, colorNameOrIndex);
};

// Every inventory variant of a product: [{ color, size, barcode, sku, stock,
// hasOwnStock }] — one entry per colour x size (or per colour when a colour
// has no sizes, or one product-level entry when there are no colours).
export const productVariants = (product) => {
  if (!product) return [];
  const out = [];
  const colors = Array.isArray(product.colors) ? product.colors : [];
  if (!colors.length) {
    return [{ color: '', size: '', barcode: product.sku || product._id || '', sku: product.sku || '', stock: Number(product.stock) || 0, hasOwnStock: true }];
  }
  for (const c of colors) {
    const colorName = colorNameOf(c);
    const sizes = colorSizeVariants(c);
    if (sizes.length) {
      for (const s of sizes) {
        out.push({
          color: colorName,
          size: s.name,
          barcode: variantBarcodeOf(product, colorName, s.name),
          sku: s.sku || variantBarcodeOf(product, colorName, s.name),
          stock: availableStockForVariant(product, colorName, s.name),
          hasOwnStock: sizeOwnStock(s) !== null,
        });
      }
    } else {
      out.push({
        color: colorName,
        size: '',
        barcode: product.sku || product._id || '',
        sku: product.sku || '',
        stock: availableStockForColor(product, colorName),
        hasOwnStock: colorOwnStock(c) !== null,
      });
    }
  }
  return out;
};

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

// Available quantity for a colour name (or index): its effective quantity
// when it has one (size sum for sized colours, else its own `stock`),
// otherwise the shared product-level stock.
export const availableStockForColor = (product, colorNameOrIndex) => {
  if (!product) return 0;
  if (typeof colorNameOrIndex === 'number') {
    return colorEffectiveStock(product.colors?.[colorNameOrIndex]) ?? (Number(product.stock) || 0);
  }
  if (colorNameOrIndex && Array.isArray(product.colors)) {
    const wanted = String(colorNameOrIndex).trim().toLowerCase();
    const variant = product.colors.find((c) => colorNameOf(c).trim().toLowerCase() === wanted);
    const own = colorEffectiveStock(variant);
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

