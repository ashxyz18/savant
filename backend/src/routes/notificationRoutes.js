import express from 'express';
import {
  getNotifications,
  getNotificationSummary,
  markNotificationRead,
  markAllNotificationsRead,
} from '../controllers/notificationController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Admin notifications (bell + sidebar badges) — admin only.
router.get('/summary', protect, adminOnly, getNotificationSummary);
router.get('/', protect, adminOnly, getNotifications);
router.patch('/read-all', protect, adminOnly, markAllNotificationsRead);
router.patch('/:id/read', protect, adminOnly, markNotificationRead);

export default router;
