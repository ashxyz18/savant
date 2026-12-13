import express from 'express';
import {
  getCampaigns,
  getCampaignSummary,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  setCampaignStatus,
  postCampaign,
} from '../controllers/adController.js';
import { protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// Admin-only Ads Manager (all routes require an admin token).
// Summary must stay above /:id so "summary" is not treated as an id.
router.get('/summary', protect, adminOnly, getCampaignSummary);
router.get('/', protect, adminOnly, getCampaigns);
router.post('/', protect, adminOnly, createCampaign);
router.put('/:id', protect, adminOnly, updateCampaign);
router.delete('/:id', protect, adminOnly, deleteCampaign);
router.patch('/:id/status', protect, adminOnly, setCampaignStatus);
router.post('/:id/post', protect, adminOnly, postCampaign);

export default router;
