import User from '../models/User.js';
import Order from '../models/Order.js';
import { logAudit } from '../utils/audit.js';

const publicCustomer = (user) => {
  const obj = user?.toObject ? user.toObject() : { ...user };
  delete obj.password;
  return obj;
};

// Registered storefront users may have no `role` field at all (register
// doesn't set one) — treat "customer" and missing role as customers,
// everything that is not an explicit admin.
const CUSTOMER_ROLE_FILTER = {
  $or: [{ role: 'customer' }, { role: null }, { role: { $exists: false } }],
};
const isCustomer = (user) => !!user && user.role !== 'admin';

// Checkout stores the customer's real phone + delivery address on each
// order's `shippingAddress` (required at checkout), while the account's own
// `phone` is optional and often empty (social login, older registrations).
// Surface the most recent order's shipping details on the customer so the
// admin can actually see a number and an address.
const hasShippingDetails = (a) =>
  !!a && ['phone', 'address', 'city'].some((f) => String(a[f] || '').trim());

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Latest shippingAddress per user id (orders are newest-first, so the first
// detail-bearing order for each user wins). Also indexed by checkout email
// so guest-checkout orders placed with the account email still resolve.
const latestShippingByUser = async (userIds, emails = []) => {
  const byUser = new Map();
  const cleanEmails = [...new Set(emails.filter(Boolean).map((e) => String(e).toLowerCase()))];
  if (!userIds.length && !cleanEmails.length) return byUser;

  const or = [];
  if (userIds.length) or.push({ user: { $in: userIds.map(String) } });
  if (cleanEmails.length) or.push({ 'shippingAddress.email': { $in: cleanEmails } });

  const orders = await Order.find(or.length === 1 ? or[0] : { $or: or })
    .sort({ createdAt: -1 })
    .limit(1000);

  for (const order of orders) {
    const addr = order?.shippingAddress;
    if (!hasShippingDetails(addr)) continue;
    const key = String(order.user || '');
    if (key && !byUser.has(key)) byUser.set(key, addr);
    const emailKey = `email:${String(addr.email || '').toLowerCase()}`;
    if (addr.email && !byUser.has(emailKey)) byUser.set(emailKey, addr);
  }
  return byUser;
};

// Attach the effective phone/address to a customer payload: prefer what the
// customer actually orders with, fall back to the account profile.
const enrichCustomer = (user, shippingAddress) => {
  const obj = publicCustomer(user);
  const addr = shippingAddress || null;
  return {
    ...obj,
    phone: obj.phone || addr?.phone || '',
    shippingAddress: addr,
  };
};

export const getCustomers = async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

    // Search matches the account AND the phone/address used at checkout: a
    // customer whose account phone is empty is still findable by the number
    // (or address) on their orders.
    let matchingOrderUserIds = [];
    if (search) {
      const rx = escapeRegex(search);
      const ords = await Order.find({
        $or: [
          { 'shippingAddress.phone': { $regex: rx, $options: 'i' } },
          { 'shippingAddress.email': { $regex: rx, $options: 'i' } },
          { 'shippingAddress.address': { $regex: rx, $options: 'i' } },
          { 'shippingAddress.city': { $regex: rx, $options: 'i' } },
          { 'shippingAddress.firstName': { $regex: rx, $options: 'i' } },
          { 'shippingAddress.lastName': { $regex: rx, $options: 'i' } },
        ],
      }).limit(200);
      matchingOrderUserIds = [...new Set(ords.map((o) => String(o.user || '')).filter(Boolean))];
    }

    const filter = search
      ? {
          $and: [
            CUSTOMER_ROLE_FILTER,
            {
              $or: [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { phone: { $regex: search, $options: 'i' } },
                ...(matchingOrderUserIds.length ? [{ _id: { $in: matchingOrderUserIds } }] : []),
              ],
            },
          ],
        }
      : { ...CUSTOMER_ROLE_FILTER };

    const total = await User.countDocuments(filter);
    const users = await User.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum);

    const ids = users.map((u) => String(u._id));
    const aggregates = ids.length
      ? await Order.model.aggregate([
          { $match: { user: { $in: ids } } },
          {
            $group: {
              _id: '$user',
              orderCount: { $sum: 1 },
              totalSpent: {
                $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$total', 0] },
              },
            },
          },
        ])
      : [];
    const byUser = new Map(aggregates.map((a) => [String(a._id), a]));

    // Latest checkout phone/address per customer (see latestShippingByUser).
    const shippingByUser = await latestShippingByUser(
      users.map((u) => u._id),
      users.map((u) => u.email)
    );

    const customers = users.map((u) => {
      const addr =
        shippingByUser.get(String(u._id)) ||
        shippingByUser.get(`email:${String(u.email || '').toLowerCase()}`) ||
        null;
      return {
        ...enrichCustomer(u, addr),
        orderCount: byUser.get(String(u._id))?.orderCount || 0,
        totalSpent: byUser.get(String(u._id))?.totalSpent || 0,
      };
    });

    res.json({
      customers,
      pagination: {
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum),
        limit: limitNum,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getCustomer = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!isCustomer(user)) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const orders = await Order.find({ user: String(user._id) })
      .sort({ createdAt: -1 })
      .limit(20);

    // Latest checkout address (fall back to a guest order with this email).
    let latestAddress = (orders || []).find((o) => hasShippingDetails(o?.shippingAddress))?.shippingAddress || null;
    if (!latestAddress && user.email) {
      const guest = await Order.findOne({ 'shippingAddress.email': String(user.email).toLowerCase() })
        .sort({ createdAt: -1 })
        .limit(1);
      if (guest && hasShippingDetails(guest.shippingAddress)) latestAddress = guest.shippingAddress;
    }

    res.json({ customer: enrichCustomer(user, latestAddress), orders });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const setCustomerStatus = async (req, res) => {
  try {
    const { isActive } = req.body || {};
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ message: 'isActive (boolean) is required' });
    }

    const user = await User.findById(req.params.id);
    if (!isCustomer(user)) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    user.isActive = isActive;
    await user.save();

    logAudit(req, {
      action: isActive ? 'customer.unblock' : 'customer.block',
      entityType: 'customer',
      entityId: user._id,
      entityLabel: user.name || user.email || String(user._id),
      changes: { isActive },
    });

    // Return the enriched shape so the admin list keeps the phone/address
    // it already showed (the frontend merges this over the row).
    const shipping = await latestShippingByUser([user._id], [user.email]);
    const addr =
      shipping.get(String(user._id)) ||
      shipping.get(`email:${String(user.email || '').toLowerCase()}`) ||
      null;
    res.json(enrichCustomer(user, addr));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
