import express from 'express';
import { getAuditLogs } from '../controllers/auditController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Audit trail viewer — admin only.
router.get('/', protect, adminOnly, getAuditLogs);

export default router;
