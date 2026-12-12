import express from 'express';
import {
  getProducts,
  getProduct,
  getProductByBarcode,
  createProduct,
  bulkCreateProducts,
  bulkToggleProducts,
  bulkDeleteProducts,
  adjustProductStock,
  exportProductsCsv,
  updateProduct,
  deleteProduct,
  toggleProductStatus,
  getLowStockProducts,
  generateBarcode,
  generateBulkBarcodes,
} from '../controllers/productController.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { upload, uploadProductFiles } from '../middleware/upload.js';

const router = express.Router();

// Public routes
router.get('/', getProducts);
router.get('/low-stock', getLowStockProducts);
// Barcode/SKU scan lookup (Sell Generator camera + HID scanners) — admin only.
router.get('/barcode/:code', protect, adminOnly, getProductByBarcode);
// CSV export (must stay above /:id).
router.get('/export.csv', protect, adminOnly, exportProductsCsv);
router.get('/:id/barcode', generateBarcode);
router.get('/:id', getProduct);
router.post('/barcodes/bulk', generateBulkBarcodes);

// Admin routes
router.post('/', protect, adminOnly, uploadProductFiles, createProduct);
router.post('/bulk', protect, adminOnly, bulkCreateProducts);
router.patch('/bulk-status', protect, adminOnly, bulkToggleProducts);
router.post('/bulk-delete', protect, adminOnly, bulkDeleteProducts);
router.patch('/:id/stock', protect, adminOnly, adjustProductStock);
router.put('/:id', protect, adminOnly, uploadProductFiles, updateProduct);
router.delete('/:id', protect, adminOnly, deleteProduct);
router.patch('/:id/toggle-status', protect, adminOnly, toggleProductStatus);

export default router;
