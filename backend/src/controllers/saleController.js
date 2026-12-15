import Sale from '../models/Sale.js';
import Product from '../models/Product.js';
import { notifyLowStock } from '../utils/notify.js';
import { logAudit } from '../utils/audit.js';
import {
  availableStockForVariant,
  colorOwnStock,
  colorSizeVariants,
  findSizeVariant,
  productStockFromColors,
  variantBarcodeOf,
} from './productController.js';

const PAYMENT_METHODS = ['cash', 'bkash', 'nagad', 'card', 'other'];
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Record an offline shop sale: deduct each product's stock (atomically, so
// stock can never go negative) and remove the product from the website
// (isActive=false) when its stock reaches zero. The sale is fully rolled
// back if any line cannot be deducted.
export const createSale = async (req, res) => {
  try {
    const {
      items,
      discount = 0,
      paymentMethod = 'cash',
      customer = {},
      note = '',
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Add at least one product to the sale' });
    }
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ message: 'Invalid payment method' });
    }

    // Merge duplicate lines for the same product + colour + size (each
    // variant has its own quantity, so Black/M and Black/L — or SILVER and
    // PINK — must not be merged).
    const merged = new Map();
    for (const raw of items) {
      const pid = raw?.product || raw?.id || raw?._id;
      if (!pid) {
        return res.status(400).json({ message: 'Each sale item needs a product' });
      }
      const qty = Math.floor(Number(raw.quantity ?? raw.qty ?? 1));
      if (!Number.isFinite(qty) || qty < 1) {
        return res.status(400).json({ message: 'Quantity must be at least 1' });
      }
      const color = raw.color !== undefined && raw.color !== null && String(raw.color).trim() ? String(raw.color).trim() : '';
      const size = raw.size !== undefined && raw.size !== null && String(raw.size).trim() ? String(raw.size).trim() : '';
      const key = `${String(pid)}|${color}|${size}`;
      const prev = merged.get(key) || { product: String(pid), quantity: 0, price: raw.price, color, size };
      prev.quantity += qty;
      if (raw.price !== undefined) prev.price = raw.price;
      merged.set(key, prev);
    }

    // Load and validate every line before touching any stock. Availability is
    // per exact variant when the colour carries per-size quantities.
    const lines = [];
    for (const line of merged.values()) {
      const product = await Product.findById(line.product);
      if (!product) {
        return res.status(404).json({ message: `Product not found: ${line.product}` });
      }
      const available = availableStockForVariant(product, line.color, line.size);
      const variantLabel = [line.color, line.size].filter(Boolean).join(' / ');
      if (available < line.quantity) {
        return res.status(400).json({
          message: `Only ${available} left in stock for ${product.name}${variantLabel ? ` (${variantLabel})` : ''}`,
          product: product._id,
          available,
          color: line.color || '',
          size: line.size || '',
        });
      }
      let unitPrice = Number(product.price) || 0;
      if (line.price !== undefined && line.price !== null && line.price !== '') {
        unitPrice = Number(line.price);
        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
          return res.status(400).json({ message: `Invalid price for ${product.name}` });
        }
      }
      const sizeVariant = findSizeVariant(product, line.color, line.size);
      lines.push({
        product: product._id,
        name: product.name,
        sku: sizeVariant?.sku || product.sku || '',
        barcode: sizeVariant ? variantBarcodeOf(product, line.color, line.size) : '',
        color: line.color || '',
        size: line.size || '',
        price: round2(unitPrice),
        quantity: line.quantity,
        subtotal: round2(unitPrice * line.quantity),
      });
    }

    const subtotal = round2(lines.reduce((sum, l) => sum + l.subtotal, 0));
    let discountAmount = round2(Number(discount));
    if (!Number.isFinite(discountAmount) || discountAmount < 0) {
      return res.status(400).json({ message: 'Discount cannot be negative' });
    }
    if (discountAmount > subtotal) discountAmount = subtotal;
    const total = round2(subtotal - discountAmount);

    // Deduct per line; roll back earlier lines on any failure. Lines whose
    // colour carries its own quantity deduct from that colour (guarded so
    // it can never go negative); other lines use the atomic guarded $inc.
    const deducted = [];
    const results = [];

    const rollback = async () => {
      for (const done of deducted) {
        const fresh = await Product.findById(done.product);
        if (!fresh) continue;
        await applySaleLineDelta(fresh, done.color, done.quantity, done.size);
      }
    };

    const applySaleLineDelta = async (product, colorName, qty, sizeName = '') => {
      const delta = Number(qty) || 0;
      if (!delta) return product;
      let colors = Array.isArray(product.colors) ? product.colors.map((c) => (c && typeof c === 'object' ? { ...c } : c)) : product.colors;
      if (colorName && Array.isArray(colors)) {
        const idx = colors.findIndex((c) => (typeof c === 'string' ? c : c?.name || '') === colorName);
        if (idx >= 0) {
          const variant = typeof colors[idx] === 'string' ? { name: colors[idx] } : colors[idx];
          // Exact variant first: this colour's own size quantity (guarded so
          // a counter sale can never drive it negative).
          const sized = colorSizeVariants(variant);
          if (sizeName && sized.length) {
            const sIdx = sized.findIndex((s) => s.name === String(sizeName));
            if (sIdx >= 0 && sized[sIdx].stock !== null) {
              if (delta < 0 && sized[sIdx].stock < -delta) return null;
              const sizes = (Array.isArray(variant.sizes) ? variant.sizes : []).map((s) =>
                s && typeof s === 'object' ? { ...s } : s
              );
              const sizeEntry = typeof sizes[sIdx] === 'string' ? { name: sizes[sIdx] } : sizes[sIdx];
              sizeEntry.stock = Math.max(0, sized[sIdx].stock + delta);
              sizes[sIdx] = sizeEntry;
              variant.sizes = sizes;
              variant.stock = sizes.reduce((acc, s) => acc + (typeof s === 'object' ? Number(s.stock) || 0 : 0), 0);
              colors[idx] = variant;
              const total = productStockFromColors({ colors });
              return Product.findByIdAndUpdate(product._id, { colors, stock: total !== null ? total : product.stock }, { new: true });
            }
          }
          const own = colorOwnStock(variant);
          if (own !== null) {
            if (delta < 0 && own < -delta) return null;
            variant.stock = Math.max(0, own + delta);
            colors[idx] = variant;
            const total = productStockFromColors({ colors });
            return Product.findByIdAndUpdate(product._id, { colors, stock: total !== null ? total : product.stock }, { new: true });
          }
        }
      }
      const updated = await Product.model
        .findOneAndUpdate(
          delta < 0
            ? { _id: product._id, stock: { $gte: -delta } }
            : { _id: product._id },
          { $inc: { stock: delta } },
          { new: true }
        )
        .lean();
      return updated;
    };

    for (const line of lines) {
      const beforeDoc = await Product.findById(line.product);
      const updated = beforeDoc ? await applySaleLineDelta(beforeDoc, line.color, -line.quantity, line.size) : null;

      if (!updated) {
        await rollback();
        const fresh = await Product.findById(line.product);
        const availableNow = availableStockForVariant(fresh, line.color, line.size);
        const variantLabel = [line.color, line.size].filter(Boolean).join(' / ');
        return res.status(409).json({
          message: `Stock just changed for ${line.name}${variantLabel ? ` (${variantLabel})` : ''} — only ${availableNow} left. Please retry.`,
          product: line.product,
          available: availableNow,
          color: line.color || '',
          size: line.size || '',
        });
      }

      deducted.push(line);
      const remainingStock = Number(updated.stock) || 0;
      const removedFromStore = remainingStock === 0;
      if (removedFromStore) {
        // Sold the last one in the shop: take it off the website too.
        await Product.model.updateOne({ _id: updated._id }, { $set: { isActive: false } });
      }
      results.push({ ...line, remainingStock, removedFromStore });
    }

    const count = await Sale.countDocuments();
    const sale = await Sale.create({
      saleNumber: `OFF-${String(count + 1).padStart(6, '0')}`,
      channel: 'offline',
      items: results,
      subtotal,
      discount: discountAmount,
      total,
      paymentMethod,
      customer: {
        name: String(customer?.name || '').trim(),
        phone: String(customer?.phone || '').trim(),
      },
      note: String(note || '').trim(),
      soldBy: req.user?._id || null,
      currency: 'BDT',
    });

    for (const r of results) {
      notifyLowStock({ _id: r.product, name: r.name, sku: r.sku || '', stock: r.remainingStock });
    }
    logAudit(req, {
      action: 'sale.create',
      entityType: 'sale',
      entityId: sale._id,
      entityLabel: sale.saleNumber,
      changes: { total, paymentMethod, items: results.length },
    });

    res.status(201).json({
      ...sale,
      removedProducts: results
        .filter((r) => r.removedFromStore)
        .map((r) => ({ product: r.product, name: r.name })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getSales = async (req, res) => {
  try {
    const { page = 1, limit = 20, paymentMethod, search, date } = req.query;
    const filter = {};
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (date) {
      const dayStart = new Date(`${date}T00:00:00`);
      if (!Number.isNaN(dayStart.getTime())) {
        const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
        filter.createdAt = { $gte: dayStart, $lt: dayEnd };
      }
    }
    if (search) {
      filter.$or = [
        { saleNumber: { $regex: search, $options: 'i' } },
        { 'customer.name': { $regex: search, $options: 'i' } },
        { 'customer.phone': { $regex: search, $options: 'i' } },
        { 'items.name': { $regex: search, $options: 'i' } },
      ];
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [total, sales, todayAgg, totalAgg, todayByPayment] = await Promise.all([
      Sale.countDocuments(filter),
      Sale.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(Number(limit)),
      Sale.aggregate([
        { $match: { createdAt: { $gte: startOfToday } } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]),
      Sale.aggregate([{ $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } }]),
      // Z-report: today's takings grouped by payment method.
      Sale.aggregate([
        { $match: { createdAt: { $gte: startOfToday } } },
        { $group: { _id: '$paymentMethod', total: { $sum: '$total' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
    ]);

    res.json({
      sales,
      pagination: {
        total,
        page: Number(page),
        pages: Math.ceil(total / limit),
        limit: Number(limit),
      },
      summary: {
        todayTotal: todayAgg[0]?.total || 0,
        todayCount: todayAgg[0]?.count || 0,
        totalRevenue: totalAgg[0]?.total || 0,
        totalCount: totalAgg[0]?.count || 0,
        todayByPayment: todayByPayment.map((row) => ({
          method: row._id || 'cash',
          total: row.total || 0,
          count: row.count || 0,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getSale = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }
    res.json(sale);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Undo a sale: put the stock back (and relist products this sale removed
// from the website), then delete the sale record.
export const deleteSale = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    for (const item of sale.items || []) {
      const qty = Number(item.quantity) || 0;
      const before = await Product.findById(item.product);
      if (!before) continue;
      const colorName = item.color || '';
      const sizeName = item.size || '';
      let restored = false;
      if (colorName && Array.isArray(before.colors)) {
        const idx = before.colors.findIndex(
          (c) => (typeof c === 'string' ? c : c?.name || '') === colorName
        );
        if (idx >= 0) {
          const variant = typeof before.colors[idx] === 'string' ? { name: before.colors[idx] } : { ...before.colors[idx] };
          // Exact variant first: put the quantity back into that size.
          const sized = colorSizeVariants(variant);
          const sIdx = sizeName ? sized.findIndex((s) => s.name === String(sizeName)) : -1;
          if (sIdx >= 0 && sized[sIdx].stock !== null) {
            const sizes = (Array.isArray(variant.sizes) ? variant.sizes : []).map((s) =>
              s && typeof s === 'object' ? { ...s } : s
            );
            const sizeEntry = typeof sizes[sIdx] === 'string' ? { name: sizes[sIdx] } : sizes[sIdx];
            sizeEntry.stock = sized[sIdx].stock + qty;
            sizes[sIdx] = sizeEntry;
            variant.sizes = sizes;
            variant.stock = sizes.reduce((acc, s) => acc + (typeof s === 'object' ? Number(s.stock) || 0 : 0), 0);
            const colors = before.colors.map((c, i) => (i === idx ? variant : c));
            const total = productStockFromColors({ colors });
            const patch = { colors, stock: total !== null ? total : Number(before.stock) + qty };
            if (item.removedFromStore) patch.isActive = true;
            await Product.findByIdAndUpdate(item.product, patch, { new: true });
            restored = true;
          } else {
            const own = colorOwnStock(variant);
            if (own !== null) {
              variant.stock = own + qty;
              const colors = before.colors.map((c, i) => (i === idx ? variant : c));
              const total = productStockFromColors({ colors });
              const patch = { colors, stock: total !== null ? total : Number(before.stock) + qty };
              if (item.removedFromStore) patch.isActive = true;
              await Product.findByIdAndUpdate(item.product, patch, { new: true });
              restored = true;
            }
          }
        }
      }
      if (!restored) {
        const update = { $inc: { stock: qty } };
        if (item.removedFromStore) update.$set = { isActive: true };
        await Product.model.updateOne({ _id: item.product }, update);
      }
    }

    await Sale.findByIdAndDelete(req.params.id);
    logAudit(req, {
      action: 'sale.undo',
      entityType: 'sale',
      entityId: sale._id,
      entityLabel: sale.saleNumber || String(sale._id),
      changes: { total: sale.total },
    });
    res.json({ message: 'Sale removed and stock restored', sale });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
