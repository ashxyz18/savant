import db from '../lib/db.js';

// Discount codes: percent or fixed amount off the order subtotal.
// usageLimit 0 = unlimited. usedCount is incremented atomically at redeem.
const Coupon = db.defineCollection('coupons');

export default Coupon;
