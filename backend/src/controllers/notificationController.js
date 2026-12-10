import Notification from '../models/Notification.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Chat from '../models/Chat.js';
import { getLowStockThreshold } from '../utils/notify.js';

export const getNotifications = async (req, res) => {
  try {
    const { unreadOnly, limit = 20 } = req.query;
    const filter = {};
    if (unreadOnly === 'true') filter.isRead = false;

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(Number(limit));
    const unread = await Notification.countDocuments({ isRead: false });

    res.json({ notifications, unread });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getNotificationSummary = async (req, res) => {
  try {
    const threshold = await getLowStockThreshold();
    const [unread, pendingOrders, lowStock, openChats] = await Promise.all([
      Notification.countDocuments({ isRead: false }),
      Order.countDocuments({ status: 'pending' }),
      Product.countDocuments({ stock: { $lte: threshold }, isActive: true }),
      Chat.find({ $or: [{ status: 'open' }, { status: { $exists: false } }] }).select('messages'),
    ]);

    let unreadChats = 0;
    for (const chat of openChats || []) {
      for (const msg of chat.messages || []) {
        if (msg.sender === 'customer' && !msg.read) unreadChats++;
      }
    }

    res.json({ unread, pendingOrders, lowStock, unreadChats });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const markNotificationRead = async (req, res) => {
  try {
    const notification = await Notification.findByIdAndUpdate(req.params.id, { isRead: true });
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    res.json(notification);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const markAllNotificationsRead = async (req, res) => {
  try {
    await Notification.model.updateMany({ isRead: false }, { $set: { isRead: true } });
    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
