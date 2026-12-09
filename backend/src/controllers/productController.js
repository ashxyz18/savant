import Product from '../models/Product.js';
import { uploadToCloudinary } from '../middleware/upload.js';
import { autoPostProduct } from '../services/socialPoster.js';
import bwipjs from 'bwip-js';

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

    if (category) filter.category = category;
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
      filter.$text = { $search: search };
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
        const fallbackFilter = {
          ...rest,
          $or: [{ name: rx }, { sku: rx }, { description: rx }, { tags: rx }, { category: rx }],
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

// Scan-to-product lookup: printed barcodes encode the SKU (Code 128), so a
// scanned code matches sku first, then an optional barcode field, then the
// product id (labels printed before SKUs existed encode the id).
export const getProductByBarcode = async (req, res) => {
  try {
    const code = String(req.params.code || '').trim();
    if (!code) {
      return res.status(400).json({ message: 'Barcode code is required' });
    }

    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exact = new RegExp(`^${escaped}$`, 'i');
    const or = [{ sku: exact }, { barcode: exact }];
    if (/^[a-f\d]{24}$/i.test(code)) or.push({ _id: code });

    const product = await Product.findOne({ $or: or });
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
    if (req.files && req.files.length > 0) {
      const uploadResults = await Promise.all(req.files.map((file) => uploadToCloudinary(file)));
      productData.images = uploadResults.map((result) => result.secure_url);
    } else if (req.body.images) {
      productData.images = Array.isArray(req.body.images) ? req.body.images : [req.body.images];
    }

    // Parse colors if sent as string
    if (typeof productData.colors === 'string') {
      try {
        productData.colors = JSON.parse(productData.colors);
      } catch {
        productData.colors = [];
      }
    }

    // Parse tags if sent as string
    if (typeof productData.tags === 'string') {
      try {
        productData.tags = JSON.parse(productData.tags);
      } catch {
        productData.tags = productData.tags.split(',').map((t) => t.trim());
      }
    }

    const product = await Product.create(productData);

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

    // Handle uploaded images
    if (req.files && req.files.length > 0) {
      const uploadResults = await Promise.all(req.files.map((file) => uploadToCloudinary(file)));
      const newImages = uploadResults.map((result) => result.secure_url);
      productData.images = [...(productData.existingImages || []), ...newImages];
    }

    // Parse colors if sent as string
    if (typeof productData.colors === 'string') {
      try {
        productData.colors = JSON.parse(productData.colors);
      } catch {
        productData.colors = [];
      }
    }

    // Parse tags if sent as string
    if (typeof productData.tags === 'string') {
      try {
        productData.tags = JSON.parse(productData.tags);
      } catch {
        productData.tags = productData.tags.split(',').map((t) => t.trim());
      }
    }

    delete productData.existingImages;

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      productData,
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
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
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getLowStockProducts = async (req, res) => {
  try {
    const threshold = req.query.threshold || 10;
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

    const sku = product.sku || product._id.toString();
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

    // Build barcode data
    const barcodeData = productList.map(item => {
      let sku = item.sku;
      let name = item.name || '';
      let price = item.price;

      if (item.id) {
        const dbProduct = dbProducts.find(p => p._id.toString() === item.id);
        if (dbProduct) {
          sku = dbProduct.sku || dbProduct._id.toString();
          name = dbProduct.name || name;
          price = dbProduct.price ?? price;
        }
      }

      sku = String(sku || item.id || '').trim();
      if (!sku) {
        throw new Error('One of the selected products has no SKU');
      }

      const quantity = Math.max(1, Math.min(parseInt(item.quantity) || 1, 100));

      return { sku, name, price, quantity };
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
