import Notification from '../models/Notification.js';
import SiteSettings from '../models/SiteSettings.js';

export const getLowStockThreshold = async () => {
  try {
    const settings = await SiteSettings.getSingleton();
    const value = Number(settings?.lowStockThreshold);
    return Number.isFinite(value) && value >= 0 ? value : 10;
  } catch {
    return 10;
  }
};

// Fire-and-forget notification writer: never throws into the caller.
export const createNotification = async ({ type, title, message, link, refId }) => {
  try {
    await Notification.create({
      type: type || 'system',
      title: String(title || '').slice(0, 160),
      message: String(message || '').slice(0, 300),
      link: String(link || ''),
      refId: refId ? String(refId) : '',
      isRead: false,
    });
  } catch (error) {
    console.warn('[notify] failed:', error.message);
  }
};

// Low-stock alert, deduped: at most one unread alert per product until it
// is restocked above the threshold (admin opening it also clears the way
// for a future alert).
export const notifyLowStock = async (product, threshold) => {
  try {
    const stock = Number(product?.stock) || 0;
    const limit = threshold ?? (await getLowStockThreshold());
    if (!product?._id || stock > limit) return;

    const existing = await Notification.findOne({
      type: 'lowstock',
      refId: String(product._id),
      isRead: false,
    });
    if (existing) return;

    await createNotification({
      type: 'lowstock',
      title: stock === 0 ? 'Out of stock' : 'Low stock',
      message: stock === 0
        ? `${product.name} is out of stock${product.sku ? ` (${product.sku})` : ''}`
        : `${product.name} has ${stock} left${product.sku ? ` (${product.sku})` : ''}`,
      link: '/admin/inventory',
      refId: String(product._id),
    });
  } catch (error) {
    console.warn('[notify] low-stock failed:', error.message);
  }
};

// Chat alert, deduped while any chat notification is unread.
export const notifyNewChat = async (chat) => {
  try {
    const existing = await Notification.findOne({
      type: 'chat',
      refId: String(chat._id),
      isRead: false,
    });
    if (existing) return;

    const lastText = chat.messages?.[chat.messages.length - 1]?.text || '';
    await createNotification({
      type: 'chat',
      title: 'New customer message',
      message: `${chat.userName || 'Customer'}: ${String(lastText).slice(0, 120)}`,
      link: `/admin/chats?open=${chat._id}`,
      refId: String(chat._id),
    });
  } catch (error) {
    console.warn('[notify] chat failed:', error.message);
  }
};
