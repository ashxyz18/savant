import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import { initiateSSLCOMMERZ } from '../lib/sslcommerz.js';
import { createNotification, notifyLowStock, getLowStockThreshold } from '../utils/notify.js';
import { findValidCoupon, incrementCouponUsage } from './couponController.js';
import { logAudit } from '../utils/audit.js';
import { sendOrderStatusEmail } from '../utils/email.js';
import {
  availableStockFor,
  availableStockForVariant,
  colorOwnStock,
  colorSizeVariants,
  findSizeVariant,
  productStockFromColors,
  variantBarcodeOf,
} from './productController.js';

// Apply a stock delta (+/-) to one order line's exact colour x size variant
// when the colour carries per-size quantities (colour + product totals are
// re-summed), otherwise to the colour's own quantity, otherwise the shared
// product-level stock. Restocks (refunds/rollbacks) use +qty, orders -qty.
const applyLineStockDelta = async (product, colorName, qty, sizeName = '') => {
  const delta = Number(qty) || 0;
  if (!delta) return product;
  let variantName = colorName || '';
  let colors = Array.isArray(product.colors) ? product.colors.map((c) => (c && typeof c === 'object' ? { ...c } : c)) : product.colors;
  if (!variantName && Array.isArray(colors)) {
    const first = colors.find((c) => typeof c === 'object' && colorOwnStock(c) !== null);
    if (first) variantName = first.name || '';
  }
  if (variantName && Array.isArray(colors)) {
    const idx = colors.findIndex((c) => (typeof c === 'string' ? c : c?.name || '') === variantName);
    if (idx >= 0) {
      const variant = typeof colors[idx] === 'string' ? { name: colors[idx] } : colors[idx];
      // Exact variant first: this colour's own size quantity.
      const sized = colorSizeVariants(variant);
      if (sizeName && sized.length) {
        const sIdx = sized.findIndex((s) => s.name === String(sizeName));
        if (sIdx >= 0 && sized[sIdx].stock !== null) {
          const sizes = (Array.isArray(variant.sizes) ? variant.sizes : []).map((s) =>
            s && typeof s === 'object' ? { ...s } : s
          );
          const sizeEntry = typeof sizes[sIdx] === 'string' ? { name: sizes[sIdx] } : sizes[sIdx];
          sizeEntry.stock = Math.max(0, sized[sIdx].stock + delta);
          sizes[sIdx] = sizeEntry;
          variant.sizes = sizes;
          const sum = sizes.reduce((acc, s) => acc + (typeof s === 'object' ? Number(s.stock) || 0 : 0), 0);
          variant.stock = sum;
          colors[idx] = variant;
          const total = productStockFromColors({ colors });
          return Product.findByIdAndUpdate(product._id, { colors, stock: total !== null ? total : product.stock }, { new: true });
        }
      }
      const own = colorOwnStock(variant);
      if (own !== null) {
        variant.stock = Math.max(0, own + delta);
        colors[idx] = variant;
        const total = productStockFromColors({ colors });
        return Product.findByIdAndUpdate(product._id, { colors, stock: total !== null ? total : product.stock }, { new: true });
      }
    }
  }
  return Product.findByIdAndUpdate(product._id, { stock: Math.max(0, (Number(product.stock) || 0) + delta) }, { new: true });
};

// Allowed order status flow. `refunded` is handled by the dedicated refund
// endpoint (it may restock), never as a plain status change.
export const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];
export const STATUS_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};
export const canTransitionOrder = (from, to) => {
  const current = from || 'pending'; // legacy orders may have no status field
  return current === to || (STATUS_TRANSITIONS[current] || []).includes(to);
};

const mailStatus = (order) => {
  sendOrderStatusEmail(order).catch((e) => console.warn('[email] order status mail failed:', e.message));
};

// Helper to batch-populate item product details (name, image, sizes, colors, sku)
async function populateOrderItems(orderList) {
  if (!orderList) return orderList;
  const isArray = Array.isArray(orderList);
  const list = isArray ? orderList : [orderList];

  const productIds = new Set();
  for (const o of list) {
    if (o && Array.isArray(o.items)) {
      for (const item of o.items) {
        if (item && item.product) {
          const pid = typeof item.product === 'object' ? item.product._id : item.product;
          if (pid) productIds.add(String(pid));
        }
      }
    }
  }

  const products = productIds.size > 0 
    ? await Product.find({ _id: { $in: Array.from(productIds) } })
    : [];

  const productMap = {};
  for (const p of products) {
    productMap[String(p._id)] = p;
  }

  for (const o of list) {
    if (o && Array.isArray(o.items)) {
      for (const item of o.items) {
        const pid = typeof item.product === 'object' ? item.product._id : item.product;
        const p = productMap[String(pid)];
        if (p) {
          if (!item.name) item.name = p.name;
          if (!item.selectedColor) item.selectedColor = item.color || p.colors?.[0] || '';
          if (!item.image) {
            const variant = (p.colors || []).find(
              (c) => (typeof c === 'string' ? c : c?.name || '') === item.selectedColor
            );
            const colorImage =
              variant && typeof variant === 'object' && typeof variant.image === 'string' && variant.image
                ? variant.image
                : null;
            item.image = colorImage || p.images?.[0] || p.image || '';
          }
          if (!item.selectedSize) item.selectedSize = item.size || p.sizes?.[0] || '';
          if (!item.sku) item.sku = p.sku || '';
          if (!item.category) item.category = p.category || '';
          item.productDetails = {
            _id: p._id,
            name: p.name,
            sku: p.sku,
            category: p.category,
            material: p.material,
            images: p.images || [],
            price: p.price,
            stock: p.stock,
            sizes: p.sizes || [],
          };
        }
      }
    }
  }

  return isArray ? list : list[0];
}

export const getMyOrders = async (req, res) => {
  try {
    const { page = 1, limit = 10, status } = req.query;
    const filter = { user: req.user._id };
    if (status) filter.status = status;

    const total = await Order.countDocuments(filter);
    let orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    orders = await populateOrderItems(orders);

    res.json({
      orders,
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

export const getOrders = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      paymentStatus,
      sort = 'createdAt',
      order = 'desc',
      search,
    } = req.query;

    const filter = {};
    if (status) filter.status = status;
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (search) {
      filter.$or = [
        { orderNumber: { $regex: search, $options: 'i' } },
        { 'shippingAddress.firstName': { $regex: search, $options: 'i' } },
        { 'shippingAddress.lastName': { $regex: search, $options: 'i' } },
        { 'shippingAddress.email': { $regex: search, $options: 'i' } },
        { 'shippingAddress.phone': { $regex: search, $options: 'i' } },
        { 'items.name': { $regex: search, $options: 'i' } },
      ];
    }

    const sortOrder = order === 'asc' ? 1 : -1;
    const total = await Order.countDocuments(filter);
    let orders = await Order.find(filter)
      .sort({ [sort]: sortOrder })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .populate('user', 'name email');

    orders = await populateOrderItems(orders);

    res.json({
      orders,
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

export const getOrder = async (req, res) => {
  try {
    let order = await Order.findById(req.params.id).populate('user', 'name email');
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    order = await populateOrderItems(order);
    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createOrder = async (req, res) => {
  try {
    const { items, shippingAddress, couponCode } = req.body;

    // Online payment is temporarily turned off (the SSLCommerz integration
    // and payment callbacks below are kept intact for when it is re-enabled).
    // Cash on Delivery is the only storefront payment method for now.
    const ONLINE_PAYMENT_METHODS = ['sslcommerz', 'card', 'bkash', 'nagad', 'online'];
    const requestedPaymentMethod = String(req.body.paymentMethod || 'cod').trim().toLowerCase();
    if (ONLINE_PAYMENT_METHODS.includes(requestedPaymentMethod)) {
      return res.status(400).json({ message: 'Online payment is currently unavailable. Please choose Cash on Delivery.' });
    }
    const paymentMethod = 'cod';

    // Require a phone number and a complete shipping address before any order
    // can be placed. This is enforced server-side so it cannot be bypassed
    // from the client.
    if (!shippingAddress || typeof shippingAddress !== 'object') {
      return res.status(400).json({ message: 'Shipping address is required' });
    }
    const requiredAddressFields = [
      'firstName', 'lastName', 'email', 'phone', 'address', 'city', 'state', 'zipCode',
    ];
    for (const field of requiredAddressFields) {
      if (!shippingAddress[field] || !String(shippingAddress[field]).trim()) {
        return res.status(400).json({ message: `Shipping ${field} is required` });
      }
    }
    if (!/^\+?[\d\s()-]{6,}$/.test(shippingAddress.phone)) {
      return res.status(400).json({ message: 'A valid phone number is required' });
    }
    if (!shippingAddress.email.includes('@')) {
      return res.status(400).json({ message: 'A valid email is required' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Your cart is empty' });
    }

    // Calculate totals
    let subtotal = 0;
    const deductedProducts = [];
    for (const item of items) {
      const product = await Product.findById(item.product);
      if (!product) {
        return res.status(404).json({ message: `Product ${item.product} not found` });
      }
      item.selectedColor = item.selectedColor || item.color || '';
      item.selectedSize = item.selectedSize || item.size || '';
      // Per-variant quantity: an exact colour x size variant's own stock
      // limits the order when present; otherwise fall back to the colour's
      // own quantity, then the shared product-level stock (legacy products).
      const available = availableStockForVariant(product, item.selectedColor, item.selectedSize);
      if (available < item.quantity) {
        const variantLabel = [item.selectedColor, item.selectedSize].filter(Boolean).join(' / ');
        return res.status(400).json({
          message: `Insufficient stock for ${product.name}${variantLabel ? ` (${variantLabel})` : ''}`,
        });
      }
      // Record the exact variant on the line (unique barcode + its SKU) so
      // invoices/receipts/scans always identify colour x size precisely.
      const sizeVariant = findSizeVariant(product, item.selectedColor, item.selectedSize);
      if (sizeVariant) {
        item.variantSku = sizeVariant.sku || variantBarcodeOf(product, item.selectedColor, item.selectedSize);
        item.barcode = variantBarcodeOf(product, item.selectedColor, item.selectedSize);
      }
      item.price = product.price;
      item.name = product.name;
      // Shopify-style: the order line keeps the picture of the chosen colour
      // variant when that colour has its own picture.
      const colorVariant = (product.colors || []).find(
        (c) => (typeof c === 'string' ? c : c?.name || '') === item.selectedColor
      );
      const colorImage =
        colorVariant && typeof colorVariant === 'object' && typeof colorVariant.image === 'string' && colorVariant.image
          ? colorVariant.image
          : null;
      item.image = colorImage || product.images?.[0] || product.image || '';
      subtotal += product.price * item.quantity;

      // Decrease stock (the exact variant's quantity when it has one)
      const updatedProduct = await applyLineStockDelta(product, item.selectedColor, -item.quantity, item.selectedSize);
      deductedProducts.push({ product: updatedProduct || product, item });
    }

    // Coupon (optional): validate against the server-computed subtotal.
    // Usage is consumed only after the order exists; on validation failure
    // everything deducted above is restocked before responding.
    let discount = 0;
    let couponDoc = null;
    if (couponCode) {
      try {
        const validated = await findValidCoupon(couponCode, subtotal);
        couponDoc = validated.coupon;
        discount = validated.discount;
      } catch (e) {
        for (const d of deductedProducts) {
          await applyLineStockDelta(d.product, d.item.selectedColor, Number(d.item.quantity) || 0, d.item.selectedSize);
        }
        return res.status(400).json({ message: e.message });
      }
    }

    const shippingCost = subtotal > 100 ? 0 : 10;
    const tax = subtotal * 0.08;
    const total = Math.max(0, subtotal + shippingCost + tax - discount);

    // Generate order number
    const orderCount = await Order.countDocuments();
    const orderNumber = `ROSEO-${String(orderCount + 1).padStart(6, '0')}`;
    const tran_id = `TXN-${Date.now()}-${orderCount + 1}`;
    const currency = 'BDT';

    // Keep the account's phone in sync with the number used at checkout so it
    // shows on the customer profile too (admin Customers page). Fire-and-
    // forget: failure here must never fail the order.
    if (req.user?._id && !req.user.phone && shippingAddress.phone) {
      User.findByIdAndUpdate(req.user._id, { phone: shippingAddress.phone }).catch(() => {});
    }

    const order = await Order.create({
      orderNumber,
      tran_id,
      user: req.user?._id || null,
      items,
      shippingAddress,
      subtotal,
      shippingCost,
      tax,
      discount,
      couponCode: couponDoc?.code || '',
      total,
      currency,
      status: 'pending',
      paymentMethod: paymentMethod || 'card',
    });

    // Consume one coupon usage now that the order exists; if the limit was
    // hit in the meantime, remove the just-created order and fail cleanly.
    if (couponDoc) {
      const incremented = await incrementCouponUsage(couponDoc._id);
      if (!incremented) {
        await Order.findByIdAndDelete(order._id);
        for (const d of deductedProducts) {
          await applyLineStockDelta(d.product, d.item.selectedColor, Number(d.item.quantity) || 0, d.item.selectedSize);
        }
        return res.status(400).json({ message: 'This coupon has reached its usage limit' });
      }
    }

    // Admin bell notification + low-stock alerts (fire-and-forget).
    createNotification({
      type: 'order',
      title: 'New order',
      message: `${orderNumber} · ৳${Number(total).toLocaleString('en-BD')} · ${shippingAddress.firstName || ''} ${shippingAddress.lastName || ''}`.trim(),
      link: `/admin/orders?open=${order._id}`,
      refId: String(order._id),
    });
    const threshold = await getLowStockThreshold();
    for (const d of deductedProducts) {
      const p = d.product;
      const remaining = availableStockFor(p, d.item.selectedColor);
      notifyLowStock(
        { _id: p._id, name: p.name, sku: p.sku || '', stock: remaining },
        threshold,
        d.item.selectedColor ? `${p.name} (${d.item.selectedColor})` : undefined
      );
    }

    // SSLCOMMERZ hosted checkout: create the order, then redirect the user
    // to the gateway. The frontend receives the URL and navigates there.
    if (paymentMethod === 'sslcommerz') {
      const siteUrl =
        process.env.NEXT_PUBLIC_SITE_URL ||
        (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0];
      const gatewayUrl = await initiateSSLCOMMERZ({
        tran_id,
        total,
        currency,
        productName: items.map((i) => i.name).join(', ').slice(0, 200),
        customer: {
          name: `${shippingAddress.firstName} ${shippingAddress.lastName}`,
          email: shippingAddress.email,
          phone: shippingAddress.phone,
          address: shippingAddress.address,
          city: shippingAddress.city,
          country: shippingAddress.country,
        },
        successUrl: `${siteUrl}/api/payment/success`,
        failUrl: `${siteUrl}/api/payment/fail`,
        cancelUrl: `${siteUrl}/api/payment/cancel`,
        ipnUrl: `${siteUrl}/api/payment/ipn`,
      });
      return res.status(200).json({ paymentUrl: gatewayUrl, orderNumber, tran_id });
    }

    res.status(201).json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ message: `Invalid status: ${status}` });
    }
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (!canTransitionOrder(order.status, status)) {
      const current = order.status || 'pending';
      return res.status(400).json({
        message: `Cannot move order from ${current} to ${status}`,
        allowed: STATUS_TRANSITIONS[current] || [],
      });
    }

    order.status = status;

    // Auto-update payment status when delivered
    if (status === 'delivered' && order.paymentStatus === 'pending') {
      order.paymentStatus = 'paid';
    }

    await order.save();
    logAudit(req, {
      action: 'order.status',
      entityType: 'order',
      entityId: order._id,
      entityLabel: order.orderNumber || String(order._id),
      changes: { status },
    });
    if (status !== 'pending') mailStatus(order);
    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updatePaymentStatus = async (req, res) => {
  try {
    const { paymentStatus } = req.body;
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { paymentStatus },
      { new: true }
    );

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    logAudit(req, {
      action: 'order.payment',
      entityType: 'order',
      entityId: order._id,
      entityLabel: order.orderNumber || String(order._id),
      changes: { paymentStatus },
    });
    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const addTrackingNumber = async (req, res) => {
  try {
    const { trackingNumber } = req.body;
    if (!trackingNumber || !String(trackingNumber).trim()) {
      return res.status(400).json({ message: 'Tracking number is required' });
    }

    const existing = await Order.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (!['confirmed', 'processing', 'shipped'].includes(existing.status)) {
      return res.status(400).json({
        message: `Add tracking after confirming the order (current status: ${existing.status})`,
      });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { trackingNumber: String(trackingNumber).trim(), status: 'shipped' },
      { new: true }
    );

    logAudit(req, {
      action: 'order.tracking',
      entityType: 'order',
      entityId: order._id,
      entityLabel: order.orderNumber || String(order._id),
      changes: { trackingNumber: String(trackingNumber).trim() },
    });
    mailStatus(order);
    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Bulk status update: valid transitions are applied (with the usual
// side-effects), invalid ones are reported back as skipped.
export const bulkUpdateOrderStatus = async (req, res) => {
  try {
    const { ids, status } = req.body || {};
    if (!ORDER_STATUSES.includes(status) || status === 'refunded') {
      return res.status(400).json({ message: 'Invalid target status (use the refund action for refunds)' });
    }
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) {
      return res.status(400).json({ message: 'Provide between 1 and 100 order ids' });
    }

    const updated = [];
    const skipped = [];
    for (const id of ids) {
      const order = await Order.findById(id);
      if (!order) {
        skipped.push({ id, reason: 'Not found' });
        continue;
      }
      if (!canTransitionOrder(order.status, status)) {
        skipped.push({ id, orderNumber: order.orderNumber, reason: `${order.status || 'pending'} → ${status} not allowed` });
        continue;
      }
      order.status = status;
      if (status === 'delivered' && order.paymentStatus === 'pending') {
        order.paymentStatus = 'paid';
      }
      await order.save();
      updated.push(order._id);
      mailStatus(order);
    }

    if (updated.length > 0) {
      logAudit(req, {
        action: 'order.bulk-status',
        entityType: 'order',
        entityId: '',
        entityLabel: `${updated.length} order(s) → ${status}`,
        changes: { status, ids: updated },
      });
    }

    res.json({ updated, skipped, message: `${updated.length} order(s) updated to ${status}` });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Refund/return for delivered orders, optionally restocking the items.
export const refundOrder = async (req, res) => {
  try {
    const { reason = '', restock = false } = req.body || {};
    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (order.status !== 'delivered') {
      return res.status(400).json({ message: 'Only delivered orders can be refunded (current status: ' + order.status + ')' });
    }

    if (restock) {
      for (const item of order.items || []) {
        const qty = Number(item.quantity) || 0;
        if (!item.product || qty <= 0) continue;
        const before = await Product.findById(item.product);
        if (!before) continue;
        const stockBefore = Number(before.stock) || 0;
        const colorName = item.selectedColor || item.color || '';
        const sizeName = item.selectedSize || item.size || '';
        // Restock the exact variant's quantity when sized, otherwise the
        // chosen colour's own quantity, otherwise the shared product stock.
        if (colorName && Array.isArray(before.colors)) {
          const idx = before.colors.findIndex(
            (c) => (typeof c === 'string' ? c : c?.name || '') === colorName
          );
          if (idx >= 0) {
            const variant = typeof before.colors[idx] === 'string' ? { name: before.colors[idx] } : { ...before.colors[idx] };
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
              const patch = { colors, stock: total !== null ? total : stockBefore + qty };
              if (before.isActive === false && stockBefore === 0) patch.isActive = true;
              await Product.findByIdAndUpdate(item.product, patch, { new: true });
              continue;
            }
            const own = colorOwnStock(variant);
            if (own !== null) {
              variant.stock = own + qty;
              const colors = before.colors.map((c, i) => (i === idx ? variant : c));
              const total = productStockFromColors({ colors });
              const patch = { colors, stock: total !== null ? total : stockBefore + qty };
              // Mirror the offline-sale rule: an inactive product at zero
              // stock comes back once it has stock again.
              if (before.isActive === false && stockBefore === 0) patch.isActive = true;
              await Product.findByIdAndUpdate(item.product, patch, { new: true });
              continue;
            }
          }
        }
        const update = { $inc: { stock: qty } };
        if (before.isActive === false && stockBefore === 0) update.$set = { isActive: true };
        await Product.model.updateOne({ _id: item.product }, update);
      }
    }

    order.status = 'refunded';
    order.paymentStatus = 'refunded';
    order.refundReason = String(reason || '').slice(0, 300);
    order.refundedAt = new Date();
    await order.save();

    logAudit(req, {
      action: 'order.refund',
      entityType: 'order',
      entityId: order._id,
      entityLabel: order.orderNumber || String(order._id),
      changes: { reason: String(reason || ''), restock: Boolean(restock), total: order.total },
    });
    mailStatus(order);
    res.json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Orders CSV export (same filters as the admin list).
export const exportOrdersCsv = async (req, res) => {
  try {
    const { status, paymentStatus, search } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (search) {
      filter.$or = [
        { orderNumber: { $regex: search, $options: 'i' } },
        { 'shippingAddress.firstName': { $regex: search, $options: 'i' } },
        { 'shippingAddress.lastName': { $regex: search, $options: 'i' } },
        { 'shippingAddress.email': { $regex: search, $options: 'i' } },
        { 'shippingAddress.phone': { $regex: search, $options: 'i' } },
        { 'items.name': { $regex: search, $options: 'i' } },
      ];
    }

    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(5000);
    const header = ['Order', 'Date', 'Customer', 'Phone', 'Email', 'Status', 'Payment status', 'Payment method', 'Subtotal', 'Shipping', 'Tax', 'Total', 'Items', 'Tracking'];
    const lines = [header.join(',')];
    for (const o of orders) {
      const a = o.shippingAddress || {};
      lines.push([
        o.orderNumber || '',
        o.createdAt ? new Date(o.createdAt).toISOString().slice(0, 10) : '',
        `${a.firstName || ''} ${a.lastName || ''}`.trim(),
        a.phone || '',
        a.email || '',
        o.status || '',
        o.paymentStatus || '',
        o.paymentMethod || '',
        o.subtotal ?? '',
        o.shippingCost ?? '',
        o.tax ?? '',
        o.total ?? '',
        (o.items || []).reduce((s, i) => s + (Number(i.quantity) || 0), 0),
        o.trackingNumber || '',
      ].map(csvCell).join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
    res.send(lines.join('\n'));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    logAudit(req, {
      action: 'order.delete',
      entityType: 'order',
      entityId: order._id,
      entityLabel: order.orderNumber || String(order._id),
      changes: { status: order.status, total: order.total },
    });
    res.json({ message: 'Order deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
