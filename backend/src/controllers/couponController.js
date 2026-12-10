import Coupon from '../models/Coupon.js';
import { logAudit } from '../utils/audit.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const normalizeCode = (code) => String(code || '').trim().toUpperCase();

const couponLabel = (c) => c?.code || 'Coupon';

const validateCouponBody = (body) => {
  const code = normalizeCode(body?.code);
  if (!/^[A-Z0-9-_]{3,32}$/.test(code)) return 'Code must be 3–32 characters (letters, numbers, - or _)';
  const type = body?.type;
  if (type !== 'percent' && type !== 'fixed') return 'Type must be percent or fixed';
  const value = Number(body?.value);
  if (!Number.isFinite(value) || value <= 0) return 'Value must be greater than 0';
  if (type === 'percent' && value > 100) return 'Percent discount cannot exceed 100';
  const minOrder = body?.minOrder === undefined || body?.minOrder === '' ? 0 : Number(body.minOrder);
  if (!Number.isFinite(minOrder) || minOrder < 0) return 'Minimum order must be 0 or more';
  const usageLimit = body?.usageLimit === undefined || body?.usageLimit === '' ? 0 : Math.floor(Number(body.usageLimit));
  if (!Number.isFinite(usageLimit) || usageLimit < 0) return 'Usage limit must be 0 or more (0 = unlimited)';
  return null;
};

const buildCouponData = (body) => ({
  code: normalizeCode(body.code),
  description: String(body.description || '').trim().slice(0, 200),
  type: body.type,
  value: round2(Number(body.value)),
  minOrder: round2(Number(body.minOrder) || 0),
  expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
  usageLimit: body.usageLimit === undefined || body.usageLimit === '' ? 0 : Math.floor(Number(body.usageLimit)),
  usedCount: 0,
  isActive: body.isActive !== undefined ? body.isActive === true || body.isActive === 'true' : true,
});

const findByCode = async (code, excludeId) => {
  const escaped = normalizeCode(code).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const filter = { code: { $regex: `^${escaped}$`, $options: 'i' } };
  const found = await Coupon.findOne(filter);
  if (found && excludeId && String(found._id) !== String(excludeId)) return found;
  return found && !excludeId ? found : (found || null);
};

// Validates a code against current rules and computes the discount for a
// subtotal. Throws Error with a customer-safe message when invalid.
export const findValidCoupon = async (rawCode, subtotal) => {
  const code = normalizeCode(rawCode);
  if (!code) throw new Error('Enter a coupon code');

  const coupon = await Coupon.findOne({ code: { $regex: `^${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } });
  if (!coupon) throw new Error('Coupon code not found');
  if (coupon.isActive === false) throw new Error('This coupon is no longer active');
  if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) throw new Error('This coupon has expired');

  const sub = Number(subtotal) || 0;
  if (sub < (Number(coupon.minOrder) || 0)) {
    throw new Error(`This coupon needs a minimum order of ৳${Number(coupon.minOrder).toLocaleString('en-BD')}`);
  }
  if ((Number(coupon.usageLimit) || 0) > 0 && (Number(coupon.usedCount) || 0) >= Number(coupon.usageLimit)) {
    throw new Error('This coupon has reached its usage limit');
  }

  const discount = coupon.type === 'percent'
    ? round2(Math.min(sub, (sub * Number(coupon.value)) / 100))
    : round2(Math.min(sub, Number(coupon.value)));

  return { coupon, discount };
};

// Atomic usage increment; returns the updated coupon or null when the
// usage limit was hit between validation and redemption.
export const incrementCouponUsage = async (couponId) => {
  const current = await Coupon.findById(couponId);
  if (!current) return null;
  const limit = Number(current.usageLimit) || 0;
  const filter = limit > 0
    ? { _id: couponId, usedCount: { $lt: limit } }
    : { _id: couponId };
  return Coupon.model.findOneAndUpdate(filter, { $inc: { usedCount: 1 } }, { new: true }).lean();
};

export const getCoupons = async (req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    res.json(coupons);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createCoupon = async (req, res) => {
  try {
    const error = validateCouponBody(req.body || {});
    if (error) return res.status(400).json({ message: error });

    const existing = await findByCode(req.body.code, null);
    if (existing) return res.status(400).json({ message: 'A coupon with this code already exists' });

    const coupon = await Coupon.create(buildCouponData(req.body));
    logAudit(req, { action: 'coupon.create', entityType: 'coupon', entityId: coupon._id, entityLabel: couponLabel(coupon), changes: { type: coupon.type, value: coupon.value } });
    res.status(201).json(coupon);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateCoupon = async (req, res) => {
  try {
    const existing = await Coupon.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Coupon not found' });

    const merged = { ...existing.toObject(), ...req.body };
    const error = validateCouponBody(merged);
    if (error) return res.status(400).json({ message: error });

    const dup = await findByCode(merged.code, existing._id);
    if (dup) return res.status(400).json({ message: 'A coupon with this code already exists' });

    const coupon = await Coupon.findByIdAndUpdate(req.params.id, buildCouponData(merged), { new: true, runValidators: true });
    logAudit(req, { action: 'coupon.update', entityType: 'coupon', entityId: coupon._id, entityLabel: couponLabel(coupon), changes: { type: coupon.type, value: coupon.value, isActive: coupon.isActive } });
    res.json(coupon);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findByIdAndDelete(req.params.id);
    if (!coupon) return res.status(404).json({ message: 'Coupon not found' });
    logAudit(req, { action: 'coupon.delete', entityType: 'coupon', entityId: coupon._id, entityLabel: couponLabel(coupon), changes: {} });
    res.json({ message: 'Coupon deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const toggleCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findById(req.params.id);
    if (!coupon) return res.status(404).json({ message: 'Coupon not found' });
    coupon.isActive = coupon.isActive === false ? true : false;
    await coupon.save();
    logAudit(req, { action: 'coupon.toggle', entityType: 'coupon', entityId: coupon._id, entityLabel: couponLabel(coupon), changes: { isActive: coupon.isActive } });
    res.json(coupon);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Public: preview a code at checkout before placing the order.
export const validateCoupon = async (req, res) => {
  try {
    const { code, subtotal } = req.body || {};
    const { coupon, discount } = await findValidCoupon(code, subtotal);
    res.json({
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      discount,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
