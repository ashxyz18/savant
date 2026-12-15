import Product from '../models/Product.js';
import { uploadToCloudinary } from '../middleware/upload.js';
import { autoPostProduct } from '../services/socialPoster.js';
import { notifyLowStock, getLowStockThreshold } from '../utils/notify.js';
import { logAudit } from '../utils/audit.js';
import bwipjs from 'bwip-js';

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Categories hidden from the public storefront (navigation, filters, public
// listings, search and recommendations) without deleting their data. Admin
// requests explicitly pass isActive=null/all and remain unaffected.
const HIDDEN_CATEGORY_SLUGS = ['fragrances'];

// Multer .fields() shape ({images:[], colorImages:[]}) or legacy .array() shape.
const filesByField = (req) => {
  if (Array.isArray(req.files)) return { gallery: req.files, colorImages: [] };
  return { gallery: req.files?.images || [], colorImages: req.files?.colorImages || [] };
};

const uploadFilesToUrls = async (files) => {
  if (!files?.length) return [];
  // square: gallery + per-colour product pictures are normalized to uniform
  // squares (full photo kept, no cropping) — see processProductImageFile.
  const results = await Promise.all(files.map((f) => uploadToCloudinary(f, { square: true })));
  return results.map((r) => r.secure_url).filter(Boolean);
};

// Existing gallery URLs arrive from the admin form as a JSON string
// (FormData). Spreading that string directly — [...existingImages] — splits
// it into characters, corrupting the gallery (e.g. "[]" -> ["[", "]"]), which
// then puts a broken image first on the product page. Always parse first,
// and keep only entries that look like real image references (absolute URL
// or an /uploads path), dropping stray characters/empties.
const isUsableImageRef = (v) =>
  typeof v === 'string' &&
  v.trim().length > 1 &&
  (v.startsWith('http') || v.startsWith('/uploads/') || v.startsWith('data:image/'));

const parseExistingImages = (value) => {
  let list = [];
  if (Array.isArray(value)) list = value;
  else if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      list = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      list = value.split(',').map((s) => s.trim());
    }
  }
  return list.filter(isUsableImageRef);
};

const sanitizeImageList = (list) => (Array.isArray(list) ? list : []).filter(isUsableImageRef);

// --- Per-colour quantities (colors[i].stock) ----------------------------------
// Every colour can carry its own quantity: selecting that colour on the
// storefront shows/limits/buys against THAT quantity. When a colour has no
// own quantity it shares the product-level `stock` (legacy products). The
// product-level `stock` stays the SUM of the per-colour quantities whenever
// any colour carries one, so every existing listing/low-stock/availability
// reader keeps working unchanged. Helpers are shared with the order/sale
// controllers (imported from here) so the rule lives in exactly one place.

// Own quantity of a colour variant, or null when it has none (shared pool).
export const colorOwnStock = (color) => {
  if (!color || typeof color !== 'object') return null;
  if (color.stock === undefined || color.stock === null || color.stock === '') return null;
  const n = Number(color.stock);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
};

// Available quantity for a (product, colour-name) pair: the colour's own
// quantity when it has one, otherwise the shared product-level stock.
export const availableStockFor = (product, colorName) => {
  if (!product) return 0;
  if (colorName && Array.isArray(product.colors)) {
    const variant = product.colors.find(
      (c) => (typeof c === 'string' ? c : c?.name || '') === colorName
    );
    const own = colorOwnStock(variant);
    if (own !== null) return own;
  }
  return Number(product.stock) || 0;
};

// Recompute the product-level stock as the sum of per-colour quantities
// (a sized colour contributes its size sum). Returns null (leave as-is)
// when no colour carries its own quantity.
export const productStockFromColors = (product) => {
  if (!product || !Array.isArray(product.colors)) return null;
  let total = 0;
  let any = false;
  for (const c of product.colors) {
    const own = colorEffectiveStock(c);
    if (own !== null) { total += own; any = true; }
  }
  return any ? total : null;
};

// Colors arrive as legacy strings or { name, hex, image | imageIndex, stock }
// objects. imageIndex points into the colorImages uploads (submission order).
// Each colour carries its OWN quantity (`stock`): when set, it is that
// colour's independent inventory; when omitted, the colour shares the
// product-level `stock` (legacy behaviour — see colorOwnStock below).
const resolveColors = async (colors, colorFiles) => {
  if (!Array.isArray(colors)) return colors;
  const uploaded = colorFiles?.length ? await uploadFilesToUrls(colorFiles) : [];
  const out = [];
  for (const c of colors) {
    if (typeof c === 'string') {
      if (c.trim()) out.push(c.trim());
      continue;
    }
    if (!c || typeof c !== 'object') continue;
    const name = String(c.name || '').trim();
    if (!name) continue;
    const entry = { name, hex: String(c.hex || '').trim() };
    if (typeof c.image === 'string' && c.image) entry.image = c.image;
    else if (Number.isInteger(c.imageIndex) && uploaded[c.imageIndex]) entry.image = uploaded[c.imageIndex];
    if (c.stock !== undefined && c.stock !== null && c.stock !== '') {
      const own = Number(c.stock);
      if (Number.isFinite(own) && own >= 0) entry.stock = Math.floor(own);
    }
    // Per-colour size/inch variants: [{ name: "XL · 15\"", size?, inch?,
// type: 'size'|'inch', stock?, sku?, barcode? }] (legacy string sizes are
    // upgraded to objects without a quantity). A variant may be chosen by
    // size (XL), by inch (15), or by both. The colour's own `stock` is
    // recomputed as the sum of its variants when sized.
    if (Array.isArray(c.sizes) && c.sizes.length) {
      const sizes = [];
      for (const s of c.sizes) {
        if (typeof s === 'string') {
          if (s.trim()) sizes.push({ name: s.trim(), type: 'size' });
          continue;
        }
        if (!s || typeof s !== 'object') continue;
        const sizeName = String(s.size ?? '').trim();
        const inchVal = normalizeInchValue(s.inch);
        const label = variantLabelOf(sizeName || s.name || '', inchVal) || String(s.name || '').trim();
        if (!label) continue;
        const sizeEntry = {
          name: label,
          type: s.type === 'inch' ? 'inch' : 'size',
        };
        if (sizeName) sizeEntry.size = sizeName;
        if (inchVal) sizeEntry.inch = inchVal;
        const sizeStock = ownStockValue(s.stock);
        if (sizeStock !== null) sizeEntry.stock = sizeStock;
        if (String(s.sku || '').trim()) sizeEntry.sku = String(s.sku).trim();
        if (String(s.barcode || '').trim()) sizeEntry.barcode = String(s.barcode).trim();
        sizes.push(sizeEntry);
      }
      if (sizes.length) {
        entry.sizes = sizes;
        syncColorStockFromSizes(entry);
      }
    }
    out.push(entry);
  }
  return out;
};

// Sum of the per-colour quantities (only counting colours that carry their
// own quantity). Returns null when no colour has one — the caller then
// keeps the product-level stock as-is (legacy single-pool products).
const sumColorStocks = (colors) => {
  if (!Array.isArray(colors)) return null;
  let total = 0;
  let any = false;
  for (const c of colors) {
    if (c && typeof c === 'object' && c.stock !== undefined && c.stock !== null && c.stock !== '') {
      const n = Number(c.stock);
      if (Number.isFinite(n)) { total += Math.max(0, Math.floor(n)); any = true; }
    }
  }
  return any ? total : null;
};

// --- Per-colour size variants + unique variant SKUs/barcodes -----------------
// A colour may carry its OWN sizes: colors[i].sizes = [{ name, stock, sku,
// barcode? }]. When present, each colour x size is an independent inventory
// item with a UNIQUE code (the barcode printed on its label):
//   <productSKU>-<colourCode>-<sizeCode>   e.g. MN-0001-36-BLK-M
// Colour stock is then the SUM of its sizes (so every existing per-colour
// reader keeps working), and product stock is the sum of the colours.
// Colours WITHOUT sizes keep the legacy behaviour exactly (own `stock`, or
// the shared product-level pool). Helpers below are shared with the
// order/sale controllers so the variant rule lives in exactly one place.

const slugCodePart = (value) =>
  String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 16);

const ownStockValue = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
};

// Normalised size variants of one colour ([] = colour has no size variants).
// A variant is identified EITHER by size name (XL), by inch (15), or both
// (XL + 15") — `type` is the admin's chosen basis ('size' | 'inch'), kept
// for display; `name` always carries the combined label ("XL · 15\"").
export const normalizeInchValue = (v) => {
  if (v === undefined || v === null || v === '') return '';
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && String(v).trim() !== '' ? String(n) : '';
};

// Split a stored/combined label back into its size + inch parts. Handles
// "XL · 15\"", "XL · 15", "15\"", "15IN", plain "XL"/"M" labels.
export const splitVariantLabel = (raw) => {
  const text = String(raw || '').trim();
  if (!text) return { size: '', inch: '' };
  const inchMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:"|in\b|inch)?\s*$/i);
  const inchVal = inchMatch && /(?:\"|in\b|inch)/i.test(text.slice(inchMatch.index))
    ? normalizeInchValue(inchMatch[1])
    : '';
  if (!inchVal) return { size: text.replace(/\s*·\s*$/, '').trim(), inch: '' };
  const sizePart = text
    .slice(0, inchMatch.index)
    .replace(/[·\s-]+$/, '')
    .trim();
  return { size: sizePart, inch: inchVal };
};

export const variantLabelOf = (sizeOrInch, inch) => {
  const parsed = splitVariantLabel(sizeOrInch);
  const size = parsed.size;
  const inchVal = normalizeInchValue(inch) || parsed.inch;
  if (size && inchVal) return `${size} · ${inchVal}"`;
  if (size) return size;
  if (inchVal) return `${inchVal}"`;
  return '';
};

export const colorSizeVariants = (color) => {
  if (!color || typeof color !== 'object' || !Array.isArray(color.sizes)) return [];
  const out = [];
  for (const s of color.sizes) {
    if (typeof s === 'string') {
      if (s.trim()) out.push({ name: s.trim(), size: '', inch: '', type: 'size', stock: null, sku: '', barcode: '' });
      continue;
    }
    if (!s || typeof s !== 'object') continue;
    // Stored shape is { name: "XL · 15\"", size?, inch?, type? }; tolerate
    // rows saved with only `size`/`inch` and no combined name yet.
    const sizeName = String(s.size ?? '').trim();
    const inchVal = normalizeInchValue(s.inch);
    const label = variantLabelOf(sizeName || s.name || '', inchVal) || String(s.name || '').trim();
    if (!label) continue;
    out.push({
      name: label,
      size: sizeName,
      inch: inchVal,
      type: s.type === 'inch' ? 'inch' : 'size',
      stock: ownStockValue(s.stock),
      sku: String(s.sku || '').trim(),
      barcode: String(s.barcode || '').trim(),
    });
  }
  return out;
};

export const hasSizeVariants = (color) => colorSizeVariants(color).length > 0;

// Sum of a colour's size quantities (null when it has no size variants, or
// none of them carries a quantity — caller then falls back to colour stock).
export const colorSizesStockSum = (color) => {
  const sizes = colorSizeVariants(color);
  if (!sizes.length) return null;
  let total = 0;
  let any = false;
  for (const s of sizes) {
    if (s.stock !== null) { total += s.stock; any = true; }
  }
  return any ? total : null;
};

// Effective own quantity of a colour: its size sum when it has sized
// variants, else its own `stock`, else null (shared pool).
export const colorEffectiveStock = (color) => {
  const fromSizes = colorSizesStockSum(color);
  if (fromSizes !== null) return fromSizes;
  return colorOwnStock(color);
};

// Unique code for one colour x variant. An inch measurement is written
// "15IN" (never a bare trailing number), e.g. MN-0001-36-BLACK-XL-15IN.
// A decimal inch keeps its dot — 15.6" -> "15.6IN" — so the printed barcode
// reads exactly like the size label. (Code 128 encodes '.' fine, and
// separator-insensitive scan matching still resolves legacy 156IN labels
// printed before this change.)
export const variantCodeFor = (productSku, colorName, sizeName) => {
  const parsed = splitVariantLabel(sizeName);
  const parts = [slugCodePart(productSku), slugCodePart(colorName)];
  if (parsed.size) parts.push(slugCodePart(parsed.size));
  if (parsed.inch) parts.push(`${parsed.inch}IN`);
  return parts.filter(Boolean).join('-');
};

export const findColorVariant = (product, colorName) => {
  if (!product || !Array.isArray(product.colors) || !colorName) return null;
  return (
    product.colors.find(
      (c) => (typeof c === 'string' ? c : c?.name || '') === colorName
    ) || null
  );
};

export const findSizeVariant = (product, colorName, sizeName) => {
  if (!sizeName) return null;
  const color = findColorVariant(product, colorName);
  return colorSizeVariants(color).find((s) => s.name === String(sizeName)) || null;
};

// The barcode payload for a variant: explicit barcode wins, then its SKU,
// then the generated variant code, then the product SKU.
export const variantBarcodeOf = (product, colorName, sizeName) => {
  const size = findSizeVariant(product, colorName, sizeName);
  if (size?.barcode) return size.barcode;
  if (size?.sku) return size.sku;
  const generated = variantCodeFor(product?.sku, colorName, sizeName);
  return generated || product?.sku || product?._id || '';
};

// Available quantity for an exact colour x size variant. Falls back up the
// chain (size-less colour stock -> shared product stock) so legacy products
// and size-less orders keep working unchanged.
export const availableStockForVariant = (product, colorName, sizeName) => {
  if (!product) return 0;
  const size = findSizeVariant(product, colorName, sizeName);
  if (size && size.stock !== null) return size.stock;
  const color = findColorVariant(product, colorName);
  if (color) {
    const eff = colorEffectiveStock(color);
    if (eff !== null) return eff;
  }
  if (colorName) return availableStockFor(product, colorName);
  return Number(product.stock) || 0;
};

// Recompute one colour's `stock` from its size variants (when sized).
const syncColorStockFromSizes = (color) => {
  if (!color || typeof color !== 'object') return color;
  const sum = colorSizesStockSum(color);
  if (sum !== null) color.stock = sum;
  return color;
};

// --- Separator-insensitive code matching -----------------------------------------
// Staff type/scan codes without the hyphens (bp000732 for BP-0007-32) or with
// different zero padding (BP-0732). Normalising both sides — strip every
// non-alphanumeric, uppercase, and drop leading zeros from each numeric run —
// makes the forms agree: BP000732 -> BP732, BP-0007-32 -> BP732.
export const compactCode = (v) =>
  String(v ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .replace(/\d+/g, (run) => {
      const stripped = run.replace(/^0+(?=\d)/, '');
      return stripped === '' ? '0' : stripped;
    });

export const matchesCompact = (stored, code) => {
  const wanted = compactCode(code);
  if (!wanted) return false;
  return compactCode(stored) === wanted;
};

// Does a search term look like a product code (contains a digit, short-ish)?
// Name searches keep the $text path; only code-like terms get compact matching.
const looksLikeCode = (term) => {
  const t = String(term || '').trim();
  return t.length >= 2 && t.length <= 40 && /\d/.test(t) && /^[A-Za-z0-9\s\-_./]+$/.test(t);
};

// Products whose stored SKU/barcode compact-matches the term (code-lookup
// pre-pass for list search + CSV export). Bounded — a code is specific.
const compactProductIds = async (term) => {
  const wanted = compactCode(term);
  if (!wanted || wanted.length < 2) return [];
  const letters = (wanted.match(/[A-Z]/g) || []).join('');
  const query = letters
    ? { sku: { $regex: `^${letters.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, $options: 'i' } }
    : {};
  const products = await Product.find(query).select('sku barcode').limit(500).lean();
  return products
    .filter((p) => matchesCompact(p.sku, term) || matchesCompact(p.barcode, term))
    .map((p) => p._id);
};

// Resolve a scanned/typed code to a variant. Matches variant
// barcodes/SKUs/generated codes first (separator/zero-insensitive, so
// bp000732blackxl15in finds BP-0007-32-BLACK-XL-15IN); null when none matches.
export const findVariantByCode = async (code) => {
  const trimmed = String(code || '').trim();
  if (!trimmed) return null;
  const wanted = compactCode(trimmed);
  if (!wanted) return null;
  const prefix = trimmed.split('-')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const candidates = await Product.find({
    sku: { $regex: `^${prefix}`, $options: 'i' },
  }).limit(50);

  // Also consider products whose SKU compact-matches a prefix of the code
  // (e.g. typing BP000732BLACK... where the SKU is BP-0007-32).
  const extra = [];
  if (wanted.length > 2) {
    const ids = await compactProductIds(trimmed.slice(0, Math.max(4, trimmed.length)));
    if (ids.length) {
      const more = await Product.find({ _id: { $in: ids } }).limit(50);
      more.forEach((p) => { if (!candidates.some((c) => String(c._id) === String(p._id))) extra.push(p); });
    }
  }

  for (const product of [...candidates, ...extra]) {
    for (const color of product.colors || []) {
      const colorName = typeof color === 'string' ? color : color?.name || '';
      for (const size of colorSizeVariants(color)) {
        const codes = [
          size.barcode,
          size.sku,
          variantCodeFor(product.sku, colorName, size.name),
        ].filter(Boolean).map((v) => String(v).toUpperCase());
        if (codes.some((c) => compactCode(c) === wanted)) {
          return { product, colorName, sizeName: size.name, barcode: codes[0] || trimmed };
        }
      }
    }
  }
  return null;
};

export const getProducts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 12,
      category,
      subcategory,
      sort = 'createdAt',
      order = 'desc',
      search,
      minPrice,
      maxPrice,
      featured,
      isActive,
      ids,
    } = req.query;

    const filter = {};
    const isAdminListing = isActive === 'null' || isActive === 'all' || isActive === '';

    if (category) {
      const requestedCategory = String(category).toLowerCase();
      if (!isAdminListing && HIDDEN_CATEGORY_SLUGS.includes(requestedCategory)) {
        return res.json({
          products: [],
          pagination: { total: 0, page: Number(page), pages: 0, limit: Number(limit) },
        });
      }
      filter.category = category;
    } else if (!isAdminListing) {
      filter.category = { $nin: HIDDEN_CATEGORY_SLUGS };
    }
    if (subcategory) filter.subcategory = subcategory;
    if (ids) {
      const productIds = String(ids).split(',').map((id) => id.trim()).filter(Boolean);
      if (productIds.length) filter._id = { $in: productIds };
    }
    if (featured === 'true') filter.featured = { $in: [true, 'true'] };
    // `isActive` from the admin panel is sent as `null` (no filter). Treat
    // 'true'/'false' as explicit states, 'null'/'all'/'' as "show all", and
    // undefined (storefront) as active-only by default. Accept both boolean
    // and string forms since FormData serializes booleans to strings.
    if (isActive === 'true') filter.isActive = { $in: [true, 'true'] };
    else if (isActive === 'false') filter.isActive = { $in: [false, 'false'] };
    else if (isActive === 'null' || isActive === 'all' || isActive === '') {
      // no isActive filter — show active and inactive
    } else filter.isActive = { $in: [true, 'true'] };

    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }

    if (search) {
      // Code-like terms (bp000732, NW-0003-46-BLACK...) match separator-
      // insensitively against stored SKUs/barcodes as well as by name: the
      // $text index has no SKU, so typed codes found nothing before.
      const codeIds = looksLikeCode(search) ? await compactProductIds(search) : [];
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const or = [{ name: rx }, { sku: rx }, { description: rx }, { tags: rx }, { category: rx }];
      if (codeIds.length) or.push({ _id: { $in: codeIds } });
      if (looksLikeCode(search)) {
        filter.$or = or;
      } else {
        filter.$text = { $search: search };
      }
    }

    // Map frontend sort values to MongoDB sort objects
    const sortDirection = order === 'asc' ? 1 : -1;
    const sortMap = {
      featured: { featured: -1, createdAt: -1 },
      newest: { createdAt: -1 },
      'price-low': { price: 1 },
      'price-high': { price: -1 },
      price: { price: sortDirection },
      stock: { stock: sortDirection },
      name: { name: sortDirection },
      createdAt: { createdAt: sortDirection },
    };
    const sortObj = sortMap[sort] || { createdAt: -1 };

    const runQuery = async (queryFilter) => {
      const total = await Product.countDocuments(queryFilter);
      const products = await Product.find(queryFilter)
        .sort(sortObj)
        .skip((page - 1) * limit)
        .limit(Number(limit));
      return {
        products,
        pagination: {
          total,
          page: Number(page),
          pages: Math.ceil(total / limit),
          limit: Number(limit),
        },
      };
    };

    try {
      res.json(await runQuery(filter));
    } catch (error) {
      // A missing text index (e.g. on a fresh database before the startup
      // index sync has run) must never break search entirely — fall back
      // to a case-insensitive regex match instead.
      if (search && /text index/i.test(error.message || '')) {
        const { $text, ...rest } = filter;
        const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        const or = [{ name: rx }, { sku: rx }, { description: rx }, { tags: rx }, { category: rx }];
        if (looksLikeCode(search)) {
          const codeIds = await compactProductIds(search);
          if (codeIds.length) or.push({ _id: { $in: codeIds } });
        }
        const fallbackFilter = {
          ...rest,
          $or: or,
        };
        return res.json(await runQuery(fallbackFilter));
      }
      throw error;
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getProduct = async (req, res) => {
  try {
    const product = await Product.findOne({
      $or: [{ _id: req.params.id }, { slug: req.params.id }],
    });

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Scan-to-product lookup: variant barcodes encode the exact colour x size
// (resolved first, so scanning a variant label adds THAT variant at the
// counter); product-level labels fall back to sku, then an optional barcode
// field, then the product id (labels printed before SKUs existed encode the
// id). The related variant rides along as `variant: { color, size, barcode,
// stock }` / `variantStock` so callers can show + deduct the exact variant.
export const getProductByBarcode = async (req, res) => {
  try {
    const code = String(req.params.code || '').trim();
    if (!code) {
      return res.status(400).json({ message: 'Barcode code is required' });
    }

    const variantHit = await findVariantByCode(code);
    if (variantHit) {
      const { product, colorName, sizeName, barcode } = variantHit;
      const size = findSizeVariant(product, colorName, sizeName);
      return res.json({
        ...product,
        variant: {
          color: colorName,
          size: sizeName,
          barcode,
          sku: size?.sku || barcode,
          stock: availableStockForVariant(product, colorName, sizeName),
        },
        variantStock: availableStockForVariant(product, colorName, sizeName),
      });
    }

    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exact = new RegExp(`^${escaped}$`, 'i');
    const or = [{ sku: exact }, { barcode: exact }];
    if (/^[a-f\d]{24}$/i.test(code)) or.push({ _id: code });

    let product = await Product.findOne({ $or: or });

    // Separator-insensitive fallback: bp000732 / BP-0732 must find BP-0007-32.
    // Only a UNIQUE compact hit resolves — ambiguous codes stay a 404 rather
    // than guessing the wrong product at the counter.
    if (!product) {
      const ids = await compactProductIds(code);
      if (ids.length === 1) {
        product = await Product.findById(ids[0]);
      }
    }

    if (!product) {
      return res.status(404).json({ message: `No product found for barcode ${code}` });
    }

    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const generateSKU = async (category = 'GEN') => {
  const prefix = {
    men: 'MN',
    women: 'WM',
    dresses: 'DR',
    fragrances: 'FR',
    backpacks: 'BP',
    new: 'NW',
    popular: 'PP',
    sale: 'SL',
    featured: 'FT',
  }[category] || 'GN';

  const count = await Product.countDocuments({ category });
  const seq = String(count + 1).padStart(4, '0');
  const random = String(Math.floor(Math.random() * 100)).padStart(2, '0');
  return `${prefix}-${seq}-${random}`;
};

const coerceProductFields = (data, { applyDefaults = false } = {}) => {
  // FormData serializes booleans/numbers to strings. Normalize so storefront
  // filters (which compare against real booleans/numbers) match correctly.
  if (data.isActive !== undefined) data.isActive = data.isActive === true || data.isActive === 'true';
  if (data.featured !== undefined) data.featured = data.featured === true || data.featured === 'true';
  if (data.price !== undefined && data.price !== '') data.price = Number(data.price);
  if (data.originalPrice !== undefined && data.originalPrice !== '') data.originalPrice = Number(data.originalPrice);
  if (data.stock !== undefined && data.stock !== '') data.stock = Number(data.stock);
  if (data.colorCount !== undefined && data.colorCount !== '') data.colorCount = Number(data.colorCount);
  // Parse sizes (comma-separated string -> array)
  if (typeof data.sizes === 'string') {
    try { data.sizes = JSON.parse(data.sizes); } catch { data.sizes = data.sizes.split(',').map(s => s.trim()).filter(Boolean); }
  }
  // Parse dimensions JSON if sent as string
  if (typeof data.dimensions === 'string') {
    try { data.dimensions = JSON.parse(data.dimensions); } catch { data.dimensions = {}; }
  }
  // Only new products default to live. A partial update (such as a stock
  // adjustment) must never accidentally re-publish a hidden product.
  if (applyDefaults && data.isActive === undefined) data.isActive = true;
  return data;
};

export const createProduct = async (req, res) => {
  try {
    const productData = coerceProductFields({ ...req.body }, { applyDefaults: true });

    // Generate slug from name
    productData.slug = productData.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    // Auto-generate SKU if not provided
    if (!productData.sku) {
      productData.sku = await generateSKU(productData.category);
    }

    // Handle uploaded images
    const { gallery: galleryFiles, colorImages: createColorFiles } = filesByField(req);
    if (galleryFiles.length > 0) {
      productData.images = [
        ...parseExistingImages(req.body.existingImages),
        ...(await uploadFilesToUrls(galleryFiles)),
      ];
    } else if (req.body.images) {
      productData.images = parseExistingImages(req.body.images);
    } else if (req.body.existingImages) {
      // Duplicate-product flow reuses the source product's image URLs.
      productData.images = parseExistingImages(req.body.existingImages);
    }
    if (Array.isArray(productData.images)) {
      productData.images = sanitizeImageList(productData.images);
    }
    delete productData.existingImages;

    // Parse colors if sent as string
    if (typeof productData.colors === 'string') {
      try {
        productData.colors = JSON.parse(productData.colors);
      } catch {
        productData.colors = [];
      }
    }
    if (Array.isArray(productData.colors)) {
      productData.colors = await resolveColors(productData.colors, createColorFiles);
    }
    // Per-colour quantities are authoritative when present: the product-level
    // stock becomes their sum so listings/low-stock checks stay correct.
    const colorStockSum = sumColorStocks(productData.colors);
    if (colorStockSum !== null) productData.stock = colorStockSum;

    // Parse tags if sent as string
    if (typeof productData.tags === 'string') {
      try {
        productData.tags = JSON.parse(productData.tags);
      } catch {
        productData.tags = productData.tags.split(',').map((t) => t.trim());
      }
    }

    const product = await Product.create(productData);

    logAudit(req, {
      action: 'product.create',
      entityType: 'product',
      entityId: product._id,
      entityLabel: `${product.name}${product.sku ? ` (${product.sku})` : ''}`,
      changes: { price: product.price, stock: product.stock, category: product.category },
    });

    // Auto-post new product to Facebook Page & Instagram Business in background
    if (product.isActive) {
      autoPostProduct(product).catch((err) => {
        console.error('[Social Auto-Post] Async error:', err.message);
      });
    }

    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Bulk-create products from an array of product objects. Auto-generates slug
// and SKU (like createProduct) and coerces field types. Skips duplicates that
// share an existing slug so re-running an import is idempotent.
export const bulkCreateProducts = async (req, res) => {
  try {
    const incoming = Array.isArray(req.body) ? req.body : req.body?.products;
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return res.status(400).json({ message: 'Provide a non-empty array of products' });
    }

    const existingSlugs = new Set(
      (await Product.find({ slug: { $in: incoming.map((p) => slugify(p.name)) } }).lean()).map((p) => p.slug)
    );

    const toInsert = [];
    const skipped = [];
    const errors = [];

    for (const raw of incoming) {
      try {
        if (!raw.name) {
          errors.push({ row: raw, error: 'name is required' });
          continue;
        }
        const slug = slugify(raw.name);
        if (existingSlugs.has(slug)) {
          skipped.push(slug);
          continue;
        }
        const data = coerceProductFields({ ...raw }, { applyDefaults: true });
        data.slug = slug;
        if (!data.sku) data.sku = await generateSKU(data.category);
        if (typeof data.tags === 'string') {
          data.tags = data.tags.split(',').map((t) => t.trim()).filter(Boolean);
        }
        if (typeof data.colors === 'string') {
          try { data.colors = JSON.parse(data.colors); } catch { data.colors = []; }
        }
        toInsert.push(data);
        existingSlugs.add(slug);
      } catch (e) {
        errors.push({ row: raw, error: e.message });
      }
    }

    let inserted = [];
    if (toInsert.length) {
      inserted = await Product.create(toInsert);
      logAudit(req, {
        action: 'product.bulk-create',
        entityType: 'product',
        entityId: '',
        entityLabel: `${inserted.length} product(s) imported`,
        changes: { created: inserted.length, skipped: skipped.length },
      });
    }

    res.status(201).json({
      created: inserted.length,
      skipped: skipped.length,
      errors: errors.length,
      details: { skipped, errors },
      products: inserted,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const slugify = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

export const updateProduct = async (req, res) => {
  try {
    const productData = coerceProductFields({ ...req.body });

    // Regenerate slug if name changed
    if (productData.name) {
      productData.slug = productData.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    // Handle uploaded images. `existingImages` arrives as a JSON string from
    // FormData — parse it (never spread the raw string, which would split it
    // into characters and corrupt the gallery).
    const { gallery: updateGalleryFiles, colorImages: updateColorFiles } = filesByField(req);
    const keptImages = parseExistingImages(productData.existingImages);
    if (updateGalleryFiles.length > 0) {
      const newImages = await uploadFilesToUrls(updateGalleryFiles);
      productData.images = [...keptImages, ...newImages];
    } else if (productData.existingImages !== undefined) {
      // Form resubmitted without new files (e.g. price/stock edit): keep the
      // submitted gallery so removed photos stay removed, never the raw string.
      productData.images = keptImages;
    }
    if (Array.isArray(productData.images)) {
      productData.images = sanitizeImageList(productData.images);
    }

    // Parse colors if sent as string
    if (typeof productData.colors === 'string') {
      try {
        productData.colors = JSON.parse(productData.colors);
      } catch {
        productData.colors = [];
      }
    }
    if (Array.isArray(productData.colors)) {
      productData.colors = await resolveColors(productData.colors, updateColorFiles);
    }
    // Per-colour quantities are authoritative when present: the product-level
    // stock becomes their sum so listings/low-stock checks stay correct.
    // (No colour carries a quantity → keep the submitted product-level stock.)
    const colorStockSum = sumColorStocks(productData.colors);
    if (colorStockSum !== null) productData.stock = colorStockSum;

    // Parse tags if sent as string
    if (typeof productData.tags === 'string') {
      try {
        productData.tags = JSON.parse(productData.tags);
      } catch {
        productData.tags = productData.tags.split(',').map((t) => t.trim());
      }
    }

    delete productData.existingImages;

    const before = await Product.findById(req.params.id);
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      productData,
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    if (before) {
      const changes = {};
      for (const key of Object.keys(productData)) {
        if (String(before[key] ?? '') !== String(product[key] ?? '')) {
          changes[key] = product[key];
        }
      }
      if (Object.keys(changes).length > 0) {
        logAudit(req, {
          action: 'product.update',
          entityType: 'product',
          entityId: product._id,
          entityLabel: `${product.name}${product.sku ? ` (${product.sku})` : ''}`,
          changes,
        });
      }
      const threshold = await getLowStockThreshold();
      if (Number(product.stock) <= threshold && Number(before.stock) > threshold) {
        notifyLowStock(product, threshold);
      }
    }

    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    logAudit(req, {
      action: 'product.delete',
      entityType: 'product',
      entityId: product._id,
      entityLabel: `${product.name}${product.sku ? ` (${product.sku})` : ''}`,
      changes: { price: product.price, stock: product.stock },
    });
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const toggleProductStatus = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    // Sending an explicit value makes the endpoint safe for clients that
    // already know the desired visibility. Keep the no-body toggle behaviour
    // for the existing admin button.
    if (typeof req.body?.isActive === 'boolean') {
      product.isActive = req.body.isActive;
    } else if (req.body?.isActive === 'true' || req.body?.isActive === 'false') {
      product.isActive = req.body.isActive === 'true';
    } else {
      product.isActive = !product.isActive;
    }
    await product.save();
    logAudit(req, {
      action: 'product.toggle',
      entityType: 'product',
      entityId: product._id,
      entityLabel: `${product.name}${product.sku ? ` (${product.sku})` : ''}`,
      changes: { isActive: product.isActive },
    });
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Bulk activate/deactivate for the admin list selection.
export const bulkToggleProducts = async (req, res) => {
  try {
    const { ids, isActive } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) {
      return res.status(400).json({ message: 'Provide between 1 and 100 product ids' });
    }
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ message: 'isActive (boolean) is required' });
    }
    const result = await Product.model.updateMany({ _id: { $in: ids } }, { $set: { isActive } });
    logAudit(req, {
      action: 'product.bulk-toggle',
      entityType: 'product',
      entityId: '',
      entityLabel: `${result.modifiedCount} product(s) ${isActive ? 'activated' : 'deactivated'}`,
      changes: { isActive, ids },
    });
    res.json({ modified: result.modifiedCount, matched: result.matchedCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const bulkDeleteProducts = async (req, res) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) {
      return res.status(400).json({ message: 'Provide between 1 and 100 product ids' });
    }
    const deleted = [];
    for (const id of ids) {
      const product = await Product.findByIdAndDelete(id);
      if (product) deleted.push(product);
    }
    if (deleted.length > 0) {
      logAudit(req, {
        action: 'product.bulk-delete',
        entityType: 'product',
        entityId: '',
        entityLabel: `${deleted.length} product(s) deleted`,
        changes: { ids: deleted.map((p) => p._id), names: deleted.map((p) => p.name) },
      });
    }
    res.json({ deleted: deleted.length, message: `${deleted.length} product(s) deleted` });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Audited stock-only adjustment used by the Inventory page quick +/- buttons.
// With `color`+`size` set, the adjustment applies to THAT exact variant
// (and colour/product totals are re-summed); with only `color`, to that
// colour's own quantity; without either, the shared product-level stock is
// adjusted as before (legacy single quantity).
export const adjustProductStock = async (req, res) => {
  try {
    const { delta, stock, color, size, reason = '' } = req.body || {};
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const before = Number(product.stock) || 0;
    const colorName = color !== undefined && color !== null && String(color).trim() ? String(color).trim() : null;
    const sizeName = size !== undefined && size !== null && String(size).trim() ? String(size).trim() : null;
    let colors = Array.isArray(product.colors) ? product.colors.map((c) => (c && typeof c === 'object' ? { ...c } : c)) : product.colors;
    let auditColor = null;

    if (colorName && sizeName) {
      const idx = (colors || []).findIndex(
        (c) => (typeof c === 'string' ? c : c?.name || '') === colorName
      );
      if (idx < 0) {
        return res.status(400).json({ message: `Colour not found for this product: ${colorName}` });
      }
      const variant = typeof colors[idx] === 'string' ? { name: colors[idx] } : colors[idx];
      const sizes = Array.isArray(variant.sizes) ? variant.sizes.map((s) => (s && typeof s === 'object' ? { ...s } : s)) : [];
      const sIdx = sizes.findIndex((s) => (typeof s === 'string' ? s : s?.name || '') === sizeName);
      if (sIdx < 0) {
        return res.status(400).json({ message: `Size not found for colour ${colorName}: ${sizeName}` });
      }
      const sizeEntry = typeof sizes[sIdx] === 'string' ? { name: sizes[sIdx] } : sizes[sIdx];
      const ownBefore = ownStockValue(sizeEntry.stock);
      const base = ownBefore !== null ? ownBefore : 0;
      let nextOwn;
      if (stock !== undefined && stock !== null && stock !== '') {
        nextOwn = Number(stock);
      } else {
        nextOwn = base + (Number(delta) || 0);
      }
      if (!Number.isFinite(nextOwn) || Math.floor(nextOwn) !== nextOwn || nextOwn < 0) {
        return res.status(400).json({ message: 'Stock must be a whole number of 0 or more' });
      }
      sizeEntry.stock = nextOwn;
      sizes[sIdx] = sizeEntry;
      variant.sizes = sizes;
      syncColorStockFromSizes(variant);
      colors[idx] = variant;
      auditColor = { color: variant.name, size: sizeEntry.name, from: ownBefore, to: nextOwn };
    } else if (colorName) {
      const idx = (colors || []).findIndex(
        (c) => (typeof c === 'string' ? c : c?.name || '') === colorName
      );
      if (idx < 0) {
        return res.status(400).json({ message: `Colour not found for this product: ${colorName}` });
      }
      const variant = typeof colors[idx] === 'string' ? { name: colors[idx] } : colors[idx];
      const ownBefore = colorOwnStock(variant);
      const base = ownBefore !== null ? ownBefore : before;
      let nextOwn;
      if (stock !== undefined && stock !== null && stock !== '') {
        nextOwn = Number(stock);
      } else {
        nextOwn = base + (Number(delta) || 0);
      }
      if (!Number.isFinite(nextOwn) || Math.floor(nextOwn) !== nextOwn || nextOwn < 0) {
        return res.status(400).json({ message: 'Stock must be a whole number of 0 or more' });
      }
      variant.stock = nextOwn;
      colors[idx] = variant;
      auditColor = { color: variant.name, from: ownBefore, to: nextOwn };
    }

    let next;
    if (colorName) {
      const sum = productStockFromColors({ colors });
      next = sum !== null ? sum : before;
    } else if (stock !== undefined && stock !== null && stock !== '') {
      next = Number(stock);
    } else {
      next = before + (Number(delta) || 0);
    }
    if (!Number.isFinite(next) || Math.floor(next) !== next || next < 0) {
      return res.status(400).json({ message: 'Stock must be a whole number of 0 or more' });
    }

    const patch = { stock: next };
    if (colorName) patch.colors = colors;
    const updated = await Product.findByIdAndUpdate(req.params.id, patch, { new: true });
    logAudit(req, {
      action: 'product.stock',
      entityType: 'product',
      entityId: product._id,
      entityLabel: `${product.name}${product.sku ? ` (${product.sku})` : ''}`,
      changes: { from: before, to: next, ...(auditColor ? { colour: auditColor } : {}), reason: String(reason || '') },
    });
    const threshold = await getLowStockThreshold();
    if (next <= threshold && before > threshold) {
      notifyLowStock(updated, threshold);
    }
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Products CSV export (filters mirror the admin list, regex search).
export const exportProductsCsv = async (req, res) => {
  try {
    const { search, category, isActive } = req.query;
    const filter = {};
    if (category) {
      const cats = String(category).split(',').map((c) => c.trim()).filter(Boolean);
      filter.category = cats.length > 1 ? { $in: cats } : cats[0];
    }
    if (isActive !== undefined && isActive !== 'null' && isActive !== null) {
      filter.isActive = isActive === 'true' || isActive === true;
    }
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const or = [{ name: rx }, { sku: rx }, { category: rx }];
      if (looksLikeCode(search)) {
        const codeIds = await compactProductIds(search);
        if (codeIds.length) or.push({ _id: { $in: codeIds } });
      }
      filter.$or = or;
    }

    const products = await Product.find(filter).sort({ name: 1 }).limit(5000);
    const header = ['SKU', 'Name', 'Category', 'Subcategory', 'Price', 'Original price', 'Stock', 'Active', 'Featured', 'Image'];
    const lines = [header.join(',')];
    for (const p of products) {
      lines.push([
        p.sku || '', p.name || '', p.category || '', p.subcategory || '',
        p.originalPrice ?? p.price ?? '', p.price ?? '', p.stock ?? '',
        p.isActive === false ? 'No' : 'Yes', p.featured ? 'Yes' : 'No', p.images?.[0] || '',
      ].map(csvCell).join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="products.csv"');
    res.send(lines.join('\n'));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getLowStockProducts = async (req, res) => {
  try {
    const threshold = req.query.threshold ? Number(req.query.threshold) : await getLowStockThreshold();
    const products = await Product.find({
      stock: { $lte: threshold },
      isActive: true,
    }).sort({ stock: 1 });

    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const generateBarcode = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // Optional variant label: ?color=Black&size=M encodes that exact
    // colour x size variant (unique barcode per variant).
    const variantColor = req.query.color ? String(req.query.color).trim() : '';
    const variantSize = req.query.size ? String(req.query.size).trim() : '';
    const sku = variantColor && variantSize
      ? variantBarcodeOf(product, variantColor, variantSize)
      : product.sku || product._id.toString();
    // Code 128 works with the generated alphanumeric SKUs. Keep its payload
    // predictable so every printed label scans the same way.
    const format = 'code128';
    const scale = Math.min(Math.max(parseInt(req.query.width, 10) || 2, 1), 5);
    const height = Math.min(Math.max(parseInt(req.query.height, 10) || 100, 20), 200);
    const displayValue = req.query.displayValue !== 'false';

    const pngBuffer = await bwipjs.toBuffer({
      bcid: format,
      text: sku,
      scale,
      height,
      includetext: displayValue,
      textxalign: 'center',
    });

    res.set({
      'Content-Type': 'image/png',
      'Content-Disposition': `inline; filename="barcode-${String(sku).replace(/[^a-zA-Z0-9_-]/g, '_')}.png"`,
      // A SKU can be edited, so never serve an old barcode from cache.
      'Cache-Control': 'no-store',
    });
    res.send(pngBuffer);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const generateBulkBarcodes = async (req, res) => {
  try {
    const { products: productList } = req.body;
    
    if (!Array.isArray(productList) || productList.length === 0) {
      return res.status(400).json({ message: 'Products array is required' });
    }

    // Validate each product entry
    for (const item of productList) {
      if (!item.id && !item.sku) {
        return res.status(400).json({ message: 'Each product must have id or sku' });
      }
    }

    // Fetch products from DB if IDs provided
    const ids = productList
      .filter(p => p.id)
      .map(p => p.id);
    
    let dbProducts = [];
    if (ids.length > 0) {
      dbProducts = await Product.find({ _id: { $in: ids } }).lean();
    }

    // Build barcode data (variant-aware: an item with color+size prints that
    // variant's unique code + name, e.g. "Bag — Black / M").
    const barcodeData = productList.flatMap(item => {
      const color = item.color ? String(item.color).trim() : '';
      const size = item.size ? String(item.size).trim() : '';
      let sku = item.sku;
      let name = item.name || '';
      let price = item.price;

      if (item.id) {
        const dbProduct = dbProducts.find(p => p._id.toString() === String(item.id));
        if (dbProduct) {
          name = dbProduct.name || name;
          price = dbProduct.price ?? price;
          sku = color && size
            ? variantBarcodeOf(dbProduct, color, size)
            : dbProduct.sku || dbProduct._id.toString();
        }
      } else if (color && size && sku) {
        sku = variantCodeFor(sku, color, size);
      }

      sku = String(sku || item.id || '').trim();
      if (!sku) {
        throw new Error('One of the selected products has no SKU');
      }

      const quantity = Math.max(1, Math.min(parseInt(item.quantity) || 1, 100));
      const variantLabel = color || size
        ? [name, [color, size].filter(Boolean).join(' / ')].filter(Boolean).join(' — ')
        : name;

      return [{ sku, name: variantLabel, price, quantity, color, size }];
    });

    // Generate each distinct barcode once as an inline SVG (vector-crisp at print size).
    const svgBySku = new Map();
    const getBarcodeSvg = async (sku) => {
      if (!svgBySku.has(sku)) {
        const raw = await bwipjs.toSVG({
          bcid: 'code128',
          text: String(sku),
          scale: 3,
          height: 15,
          includetext: false,
          paddingwidth: 0,
          paddingheight: 0,
        });
        const sized = raw.replace(
          '<svg ',
          '<svg width="100%" height="100%" preserveAspectRatio="none" focusable="false" '
        );
        svgBySku.set(sku, sized);
      }
      return svgBySku.get(sku);
    };

    const barcodes = [];
    for (const item of barcodeData) {
      const svg = await getBarcodeSvg(item.sku);
      for (let i = 0; i < item.quantity; i++) {
        barcodes.push({ sku: item.sku, name: item.name, price: item.price, svg });
      }
    }

    const pages = [];
    for (let i = 0; i < barcodes.length; i += 48) {
      pages.push(barcodes.slice(i, i + 48));
    }

    const escapeHtml = (v) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const formatPrice = (v) => {
      const p = Number(v);
      if (!Number.isFinite(p)) return '';
      try {
        return `৳${new Intl.NumberFormat('en-BD', { maximumFractionDigits: 2 }).format(p)}`;
      } catch {
        return `৳${p.toLocaleString('en-US')}`;
      }
    };

    const labelHtml = (item) => `
      <div class="label">
        <div class="barcode">${item.svg}</div>
        ${formatPrice(item.price) ? `<div class="price">${escapeHtml(formatPrice(item.price))}</div>` : ''}
        <div class="sku">${escapeHtml(item.sku)}</div>
        <div class="name">${item.name ? escapeHtml(item.name) : '&nbsp;'}</div>
      </div>`;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Bulk Barcodes</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; }
    .sheet {
      width: 210mm;
      height: 296mm;
      padding: 4mm;
      overflow: hidden;
      page-break-after: always;
    }
    .sheet:last-of-type { page-break-after: auto; }
    .grid {
      display: grid;
      height: 100%;
      grid-template-columns: repeat(4, 1fr);
      grid-template-rows: repeat(12, 1fr);
      gap: 2mm;
    }
    .label {
      border: 0.35mm solid #999;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: center;
      padding: 1.2mm 2mm;
      overflow: hidden;
      text-align: center;
    }
    .barcode { flex: none; width: 100%; height: 8.5mm; }
    .barcode svg { display: block; width: 100%; height: 100%; shape-rendering: crispEdges; }
    .price {
      font-size: 9pt;
      font-weight: 700;
      line-height: 1.1;
      margin-top: 0.7mm;
    }
    .sku {
      font-family: "Courier New", monospace;
      font-size: 7.5pt;
      font-weight: 700;
      line-height: 1.15;
      margin-top: 0.7mm;
      word-break: break-all;
    }
    .name {
      font-size: 7pt;
      line-height: 1.1;
      margin-top: 0.5mm;
      color: #333;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .no-print { text-align: center; padding: 24px; color: #555; }
    .no-print button {
      padding: 12px 28px; font-size: 15px; background: #7B1E3B; color: #fff;
      border: none; border-radius: 8px; cursor: pointer;
    }
    @media print {
      .no-print { display: none !important; }
      .sheet { page-break-after: always; }
      .sheet:last-of-type { page-break-after: auto; }
    }
  </style>
</head>
<body>
${pages.map((page) => `<section class="sheet"><div class="grid">${page.map(labelHtml).join('')}${'<div class="label"></div>'.repeat(48 - page.length)}</div></section>`).join('\n')}
<div class="no-print">
  <button onclick="window.print()">Print barcodes</button>
  <p>${barcodes.length} barcode(s) - 48 per A4 page. In the print dialog choose A4, scale 100%, margins: None.</p>
</div>
<script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 800); });</script>
</body>
</html>`;

    res.set({
      'Content-Type': 'text/html',
      'Content-Disposition': 'inline; filename="bulk-barcodes.html"',
      'Cache-Control': 'no-store',
    });
    res.send(html);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
