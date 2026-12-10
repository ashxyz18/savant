import express from 'express';
import {
  getCustomers,
  getCustomer,
  setCustomerStatus,
} from '../controllers/customerController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Admin customers management — admin only.
router.get('/', protect, adminOnly, getCustomers);
router.get('/:id', protect, adminOnly, getCustomer);
router.patch('/:id/status', protect, adminOnly, setCustomerStatus);

export default router;
