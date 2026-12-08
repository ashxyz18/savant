import express from 'express';
import {
  createSale,
  getSales,
  getSale,
  deleteSale,
} from '../controllers/saleController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Offline shop sales (Sell Generator) — admin only, same as the rest of the
// admin panel. Creating a sale deducts website stock; deleting one undoes it.
router.post('/', protect, adminOnly, createSale);
router.get('/', protect, adminOnly, getSales);
router.get('/:id', protect, adminOnly, getSale);
router.delete('/:id', protect, adminOnly, deleteSale);

export default router;
