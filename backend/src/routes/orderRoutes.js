import express from 'express';
import {
  getOrders,
  getOrder,
  createOrder,
  updateOrderStatus,
  updatePaymentStatus,
  addTrackingNumber,
  bulkUpdateOrderStatus,
  refundOrder,
  exportOrdersCsv,
  deleteOrder,
  getMyOrders,
} from '../controllers/orderController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Public route for creating orders
router.post('/', createOrder);

// User's own orders (must be before /:id to avoid route conflict)
router.get('/my-orders', protect, getMyOrders);

// Admin routes
router.get('/', protect, adminOnly, getOrders);
// Must stay above /:id so "export.csv" is not treated as an order id.
router.get('/export.csv', protect, adminOnly, exportOrdersCsv);
router.patch('/bulk-status', protect, adminOnly, bulkUpdateOrderStatus);
router.get('/:id', protect, adminOnly, getOrder);
router.post('/:id/refund', protect, adminOnly, refundOrder);
router.patch('/:id/status', protect, adminOnly, updateOrderStatus);
router.patch('/:id/payment', protect, adminOnly, updatePaymentStatus);
router.patch('/:id/tracking', protect, adminOnly, addTrackingNumber);
router.delete('/:id', protect, adminOnly, deleteOrder);

export default router;
