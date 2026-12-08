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

    const total = await Product.countDocuments(filter);
    const products = await Product.find(filter)
      .sort(sortObj)
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({
      products,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / limit),
        limit: Number(limit),
      },
    });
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
      
      if (item.id) {
        const dbProduct = dbProducts.find(p => p._id.toString() === item.id);
        if (dbProduct) {
          sku = dbProduct.sku || dbProduct._id.toString();
          name = dbProduct.name || '';
        }
      }
      
      const quantity = Math.max(1, Math.min(parseInt(item.quantity) || 1, 100));
      
      return { sku, name, quantity };
    });

    // Generate barcodes server-side as base64 PNGs
    const barcodes = [];
    for (const item of barcodeData) {
      for (let i = 0; i < item.quantity; i++) {
        const pngBuffer = await bwipjs.toBuffer({
          bcid: 'code128',
          text: item.sku,
          scale: 2,
          height: 10,
          includetext: true,
          textxalign: 'center',
        });
        const base64 = pngBuffer.toString('base64');
        barcodes.push({ 
          sku: item.sku, 
          name: item.name, 
          base64 
        });
      }
    }

    // Generate HTML with inline base64 images (no external dependencies)
    const pages = [];
    for (let i = 0; i < barcodes.length; i += 24) {
      pages.push(barcodes.slice(i, i + 24));
    }

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Bulk Barcodes</title>
  <style>
    @page { size: A4; margin: 8mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, sans-serif; margin: 0; padding: 0; }
    .page { page-break-after: always; padding: 4mm; }
    .page:last-child { page-break-after: auto; }
    .grid { 
      display: grid; 
      grid-template-columns: repeat(6, 1fr); 
      gap: 3mm; 
    }
    .barcode-item { 
      border: 1px solid #ccc; 
      padding: 2mm; 
      text-align: center; 
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 40mm;
      height: 40mm;
    }
    .barcode-img { 
      width: 100%; 
      max-width: 100%; 
      height: auto; 
      max-height: 26mm;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      display: block;
      margin: 0 auto;
    }
    .sku-text { 
      font-size: 7pt; 
      margin-top: 1.5mm; 
      font-family: monospace; 
      word-break: break-all;
      color: #000;
      line-height: 1.2;
    }
    .name-text {
      font-size: 6pt;
      margin-top: 1mm;
      color: #444;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
    }
    @media print {
      .page { page-break-after: always; }
      .page:last-child { page-break-after: auto; }
      @page { margin: 5mm; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  ${pages.map((page) => `
    <div class="page">
      <div class="grid">
        ${page.map(item => `
          <div class="barcode-item">
            <img class="barcode-img" src="data:image/png;base64,${item.base64}" alt="${item.sku}" />
            <div class="sku-text">${item.sku}</div>
            ${item.name ? `<div class="name-text">${item.name}</div>` : ''}
          </div>
        `).join('')}
        ${page.length < 24 ? Array(24 - page.length).fill('<div class="barcode-item"></div>').join('') : ''}
      </div>
    </div>
  `).join('')}
  <div class="no-print" style="text-align:center;padding:20px;color:#666;">
    <button onclick="window.print()" style="padding:10px 20px;font-size:14px;background:#007bff;color:white;border:none;border-radius:4px;cursor:pointer;">Print Barcodes</button>
    <p style="margin-top:10px;">Press Ctrl+P (Cmd+P on Mac) to print. 24 barcodes per A4 page.</p>
  </div>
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
