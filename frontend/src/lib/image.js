const UPLOAD_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api').replace('/api', '');

export const getImageUrl = (img) => {
  if (!img) return '';
  if (typeof img === 'object') img = img.url || img.src || '';
  if (!img || typeof img !== 'string') return '';
  if (img.startsWith('http') || img.startsWith('data:') || img.startsWith('blob:')) return img;
  return `${UPLOAD_URL}${img}`;
};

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
    ? { name: color, hex: '', image: null }
    : { name: color?.name || '', hex: color?.hex || '', image: color?.image || null };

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

