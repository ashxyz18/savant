import AdCampaign from '../models/AdCampaign.js';
import Product from '../models/Product.js';
import SiteSettings from '../models/SiteSettings.js';
import { postToFacebookPage, postToInstagramBusiness } from '../services/socialPoster.js';
import { logAudit } from '../utils/audit.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const nonNeg = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const CHANNELS = ['facebook', 'instagram', 'both', 'google', 'other'];
const OBJECTIVES = ['sales', 'traffic', 'awareness', 'engagement', 'leads', 'other'];
const STATUSES = ['draft', 'active', 'paused', 'ended'];

const campaignLabel = (c) => c?.name || 'Campaign';

const validateCampaignBody = (body) => {
  const name = String(body?.name || '').trim();
  if (!name || name.length > 120) return 'Campaign name is required (max 120 characters)';
  if (body.channel !== undefined && body.channel !== '' && !CHANNELS.includes(body.channel)) return 'Invalid channel';
  if (body.objective !== undefined && body.objective !== '' && !OBJECTIVES.includes(body.objective)) return 'Invalid objective';
  if (body.status !== undefined && body.status !== '' && !STATUSES.includes(body.status)) return 'Invalid status';
  for (const f of ['budget', 'spent', 'revenue']) {
    if (body[f] !== undefined && body[f] !== '' && (!Number.isFinite(Number(body[f])) || Number(body[f]) < 0)) return `${f} must be 0 or more`;
  }
  for (const f of ['impressions', 'clicks', 'conversions']) {
    if (body[f] !== undefined && body[f] !== '' && (!Number.isFinite(Number(body[f])) || Number(body[f]) < 0)) return `${f} must be 0 or more`;
  }
  if (body.startDate && body.endDate && new Date(body.endDate) < new Date(body.startDate)) return 'End date must be after start date';
  return null;
};

const buildCampaignData = (body, { keepStats = false } = {}) => {
  const data = {
    name: String(body.name || '').trim().slice(0, 120),
    channel: CHANNELS.includes(body.channel) ? body.channel : 'facebook',
    objective: OBJECTIVES.includes(body.objective) ? body.objective : 'sales',
    status: STATUSES.includes(body.status) ? body.status : 'draft',
    budget: round2(nonNeg(body.budget)),
    currency: 'BDT',
    productId: String(body.productId || ''),
    productName: String(body.productName || '').trim().slice(0, 120),
    couponCode: String(body.couponCode || '').trim().toUpperCase().slice(0, 32),
    headline: String(body.headline || '').trim().slice(0, 200),
    description: String(body.description || '').trim().slice(0, 1000),
    startDate: body.startDate ? new Date(body.startDate) : null,
    endDate: body.endDate ? new Date(body.endDate) : null,
    notes: String(body.notes || '').trim().slice(0, 1000),
  };
  if (keepStats) {
    data.spent = round2(nonNeg(body.spent));
    data.impressions = Math.floor(nonNeg(body.impressions));
    data.clicks = Math.floor(nonNeg(body.clicks));
    data.conversions = Math.floor(nonNeg(body.conversions));
    data.revenue = round2(nonNeg(body.revenue));
  }
  return data;
};

const withDerived = (c) => {
  const doc = typeof c?.toObject === 'function' ? c.toObject() : { ...c };
  const spent = Number(doc.spent) || 0;
  const revenue = Number(doc.revenue) || 0;
  const clicks = Number(doc.clicks) || 0;
  const impressions = Number(doc.impressions) || 0;
  return {
    ...doc,
    ctr: impressions > 0 ? round2((clicks / impressions) * 100) : 0,
    roas: spent > 0 ? round2(revenue / spent) : 0,
    budgetUsedPct: Number(doc.budget) > 0 ? Math.min(100, Math.round((spent / Number(doc.budget)) * 100)) : 0,
  };
};

export const getCampaigns = async (req, res) => {
  try {
    const { status, channel, search } = req.query || {};
    const filter = {};
    if (status && STATUSES.includes(status)) filter.status = status;
    if (channel && CHANNELS.includes(channel)) filter.channel = channel;
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { headline: rx }, { couponCode: rx }, { productName: rx }];
    }
    const campaigns = await AdCampaign.find(filter).sort({ createdAt: -1 });
    res.json((campaigns || []).map(withDerived));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getCampaignSummary = async (req, res) => {
  try {
    const campaigns = await AdCampaign.find();
    const active = (campaigns || []).filter((c) => c.status === 'active');
    const sum = (list, f) => list.reduce((a, c) => a + (Number(c[f]) || 0), 0);
    const spent = round2(sum(campaigns, 'spent'));
    const revenue = round2(sum(campaigns, 'revenue'));
    res.json({
      total: campaigns.length,
      active: active.length,
      paused: (campaigns || []).filter((c) => c.status === 'paused').length,
      draft: (campaigns || []).filter((c) => c.status === 'draft').length,
      ended: (campaigns || []).filter((c) => c.status === 'ended').length,
      budget: round2(sum(campaigns, 'budget')),
      spent,
      revenue,
      impressions: sum(campaigns, 'impressions'),
      clicks: sum(campaigns, 'clicks'),
      conversions: sum(campaigns, 'conversions'),
      roas: spent > 0 ? round2(revenue / spent) : 0,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createCampaign = async (req, res) => {
  try {
    const error = validateCampaignBody(req.body || {});
    if (error) return res.status(400).json({ message: error });
    const data = buildCampaignData(req.body, { keepStats: true });
    if (data.productId && !data.productName) {
      const product = await Product.findById(data.productId).catch(() => null);
      if (product) data.productName = product.name || '';
    }
    const campaign = await AdCampaign.create(data);
    logAudit(req, { action: 'campaign.create', entityType: 'campaign', entityId: campaign._id, entityLabel: campaignLabel(campaign), changes: { channel: data.channel, status: data.status, budget: data.budget } });
    res.status(201).json(withDerived(campaign));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateCampaign = async (req, res) => {
  try {
    const existing = await AdCampaign.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Campaign not found' });
    // The custom db layer returns plain docs (no Mongoose .toObject()).
    const existingDoc = typeof existing.toObject === 'function' ? existing.toObject() : { ...existing };
    const merged = { ...existingDoc, ...req.body };
    const error = validateCampaignBody(merged);
    if (error) return res.status(400).json({ message: error });
    const data = buildCampaignData(merged, { keepStats: true });
    data.lastPostedAt = existing.lastPostedAt || null;
    data.postHistory = existing.postHistory || [];
    const campaign = await AdCampaign.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
    logAudit(req, { action: 'campaign.update', entityType: 'campaign', entityId: campaign._id, entityLabel: campaignLabel(campaign), changes: { status: data.status, spent: data.spent, budget: data.budget } });
    res.json(withDerived(campaign));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteCampaign = async (req, res) => {
  try {
    const campaign = await AdCampaign.findByIdAndDelete(req.params.id);
    if (!campaign) return res.status(404).json({ message: 'Campaign not found' });
    logAudit(req, { action: 'campaign.delete', entityType: 'campaign', entityId: campaign._id, entityLabel: campaignLabel(campaign), changes: {} });
    res.json({ message: 'Campaign deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const setCampaignStatus = async (req, res) => {
  try {
    const status = String(req.body?.status || '').trim();
    if (!STATUSES.includes(status)) return res.status(400).json({ message: 'Status must be draft, active, paused or ended' });
    const campaign = await AdCampaign.findById(req.params.id);
    if (!campaign) return res.status(404).json({ message: 'Campaign not found' });
    campaign.status = status;
    await campaign.save();
    logAudit(req, { action: 'campaign.status', entityType: 'campaign', entityId: campaign._id, entityLabel: campaignLabel(campaign), changes: { status } });
    res.json(withDerived(campaign));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Push the linked product to Facebook Page and/or Instagram using the tokens
// already configured in Settings (socialPoster). Records the attempt so the
// Ads Manager shows when each campaign was last posted.
export const postCampaign = async (req, res) => {
  try {
    const campaign = await AdCampaign.findById(req.params.id);
    if (!campaign) return res.status(404).json({ message: 'Campaign not found' });
    if (!campaign.productId) return res.status(400).json({ message: 'Link a product to this campaign before posting' });

    const product = await Product.findById(campaign.productId);
    if (!product) return res.status(404).json({ message: 'Linked product not found' });

    const postProduct = typeof product.toObject === 'function' ? product.toObject() : product;
    if (campaign.headline) postProduct.name = campaign.headline;

    const settings = await SiteSettings.getSingleton();
    const social = settings?.socialAutoPost || {};
    const config = {
      fbPageId: social.fbPageId || process.env.FB_PAGE_ID,
      fbAccessToken: social.fbAccessToken || process.env.FB_PAGE_TOKEN,
      igAccountId: social.igAccountId || process.env.IG_ACCOUNT_ID,
      captionTemplate: social.captionTemplate,
    };

    const results = [];
    const channel = campaign.channel;
    if (channel === 'facebook' || channel === 'both') {
      try {
        const r = await postToFacebookPage(postProduct, config);
        results.push({ channel: 'facebook', ok: true, id: r.postId || '' });
      } catch (e) {
        results.push({ channel: 'facebook', ok: false, error: e.message });
      }
    }
    if (channel === 'instagram' || channel === 'both') {
      try {
        const r = await postToInstagramBusiness(postProduct, config);
        results.push({ channel: 'instagram', ok: true, id: r.mediaId || '' });
      } catch (e) {
        results.push({ channel: 'instagram', ok: false, error: e.message });
      }
    }
    if (results.length === 0) {
      return res.status(400).json({ message: `Channel "${channel}" cannot be posted automatically — use Facebook/Instagram channels` });
    }

    const okCount = results.filter((r) => r.ok).length;
    campaign.lastPostedAt = new Date();
    campaign.postHistory = [
      { at: new Date(), by: req.user?.email || '', results },
      ...(campaign.postHistory || []),
    ].slice(0, 20);
    if (okCount > 0 && campaign.status === 'draft') campaign.status = 'active';
    await campaign.save();

    logAudit(req, { action: 'campaign.post', entityType: 'campaign', entityId: campaign._id, entityLabel: campaignLabel(campaign), changes: { results } });
    res.json({ campaign: withDerived(campaign), results, posted: okCount > 0 });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
