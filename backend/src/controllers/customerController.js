import User from '../models/User.js';
import Order from '../models/Order.js';
import { logAudit } from '../utils/audit.js';

const publicCustomer = (user) => {
  const obj = user?.toObject ? user.toObject() : { ...user };
  delete obj.password;
  return obj;
};

export const getCustomers = async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const filter = { role: 'customer' };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const total = await User.countDocuments(filter);
    const users = await User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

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

    const customers = users.map((u) => ({
      ...publicCustomer(u),
      orderCount: byUser.get(String(u._id))?.orderCount || 0,
      totalSpent: byUser.get(String(u._id))?.totalSpent || 0,
    }));

    res.json({
      customers,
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

export const getCustomer = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user || user.role !== 'customer') {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const orders = await Order.find({ user: String(user._id) })
      .sort({ createdAt: -1 })
      .limit(20);

    res.json({ customer: publicCustomer(user), orders });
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
    if (!user || user.role !== 'customer') {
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

    res.json(publicCustomer(user));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
