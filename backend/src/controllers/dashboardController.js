import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import Sale from '../models/Sale.js';

export const getDashboardStats = async (req, res) => {
  try {
    const today = new Date();
    const rangeDays = Math.min(90, Math.max(7, parseInt(req.query.rangeDays, 10) || 30));
    const rangeStart = new Date(today.getTime() - rangeDays * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfLastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const endOfLastMonth = new Date(today.getFullYear(), today.getMonth(), 0);
    const startOfToday = new Date(today);
    startOfToday.setHours(0, 0, 0, 0);

    // All queries are independent — run them in parallel instead of
    // awaiting ~20 round trips one after another.
    const [
      totalRevenue,
      monthlyRevenue,
      offlineTotal,
      offlineMonthly,
      offlineToday,
      lastMonthRevenue,
      totalOrders,
      monthlyOrders,
      pendingOrders,
      recentOrders,
      totalProducts,
      lowStockProducts,
      outOfStockProducts,
      totalCustomers,
      newCustomers,
      revenueChart,
      offlineDailyChart,
      ordersByStatus,
      topProducts,
      recentOrdersList,
      categoryDistribution,
      todayRevenue,
      todayOrders,
    ] = await Promise.all([
      // Total revenue (paid orders)
      Order.aggregate([
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      // Monthly revenue
      Order.aggregate([
        { $match: { paymentStatus: 'paid', createdAt: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      // Offline shop sales (Sell Generator) count as revenue too
      Sale.aggregate([
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]),
      Sale.aggregate([
        { $match: { createdAt: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]),
      Sale.aggregate([
        { $match: { createdAt: { $gte: startOfToday } } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ]),
      // Last month revenue
      Order.aggregate([
        {
          $match: {
            paymentStatus: 'paid',
            createdAt: { $gte: startOfLastMonth, $lte: endOfLastMonth },
          },
        },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      // Order counts
      Order.countDocuments(),
      Order.countDocuments({ createdAt: { $gte: startOfMonth } }),
      Order.countDocuments({ status: 'pending' }),
      Order.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      // Product stats
      Product.countDocuments({ isActive: true }),
      Product.countDocuments({ stock: { $lte: 10 }, isActive: true }),
      Product.countDocuments({ stock: 0, isActive: true }),
      // Customer stats (registered users may have no role field — count
      // everyone who is not an explicit admin)
      User.countDocuments({ role: { $ne: 'admin' } }),
      User.countDocuments({
        role: { $ne: 'admin' },
        createdAt: { $gte: startOfMonth },
      }),
      // Revenue by day (selected range), online orders
      Order.aggregate([
        {
          $match: {
            paymentStatus: 'paid',
            createdAt: { $gte: rangeStart },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenue: { $sum: '$total' },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      // Offline sales by day (selected range), merged into the chart below
      Sale.aggregate([
        { $match: { createdAt: { $gte: rangeStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenue: { $sum: '$total' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      // Orders by status
      Order.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      // Top selling products
      Order.aggregate([
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.name' },
            totalSold: { $sum: '$items.quantity' },
            revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          },
        },
        { $sort: { totalSold: -1 } },
        { $limit: 5 },
      ]),
      // Recent orders
      Order.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('user', 'name email'),
      // Category distribution
      Product.aggregate([
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
          },
        },
      ]),
      // Today (online): paid revenue + order count
      Order.aggregate([
        { $match: { paymentStatus: 'paid', createdAt: { $gte: startOfToday } } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]),
      Order.countDocuments({ createdAt: { $gte: startOfToday } }),
    ]);

    // Merge offline daily totals into the revenue chart by date.
    const offlineByDate = new Map(offlineDailyChart.map((d) => [d._id, d.revenue]));
    const mergedRevenueChart = revenueChart.map((d) => ({
      ...d,
      offline: offlineByDate.get(d._id) || 0,
    }));
    const onlineDates = new Set(revenueChart.map((d) => d._id));
    for (const d of offlineDailyChart) {
      if (!onlineDates.has(d._id)) {
        mergedRevenueChart.push({ _id: d._id, revenue: 0, orders: 0, offline: d.revenue });
      }
    }
    mergedRevenueChart.sort((a, b) => String(a._id).localeCompare(String(b._id)));

    const currentMonthRev = (monthlyRevenue[0]?.total || 0) + (offlineMonthly[0]?.total || 0);
    const lastMonthRev = lastMonthRevenue[0]?.total || 0;
    const revenueGrowth = lastMonthRev > 0
      ? (((currentMonthRev - lastMonthRev) / lastMonthRev) * 100).toFixed(1)
      : 100;

    res.json({
      revenue: {
        total: (totalRevenue[0]?.total || 0) + (offlineTotal[0]?.total || 0),
        monthly: currentMonthRev,
        growth: Number(revenueGrowth),
      },
      today: {
        revenue: todayRevenue[0]?.total || 0,
        orders: todayOrders || 0,
      },
      offlineSales: {
        total: offlineTotal[0]?.total || 0,
        monthly: offlineMonthly[0]?.total || 0,
        today: offlineToday[0]?.total || 0,
        todayCount: offlineToday[0]?.count || 0,
        totalCount: offlineTotal[0]?.count || 0,
      },
      orders: {
        total: totalOrders,
        monthly: monthlyOrders,
        pending: pendingOrders,
        recent: recentOrders,
      },
      products: {
        total: totalProducts,
        lowStock: lowStockProducts,
        outOfStock: outOfStockProducts,
      },
      customers: {
        total: totalCustomers,
        new: newCustomers,
      },
      charts: {
        revenue: mergedRevenueChart,
        ordersByStatus,
        categoryDistribution,
      },
      topProducts,
      recentOrders: recentOrdersList,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
