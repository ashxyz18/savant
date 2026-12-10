import SiteSettings from '../models/SiteSettings.js';
import { logAudit } from '../utils/audit.js';
import { getTransporter } from '../utils/email.js';

const SECRET_RE = /password|token|secret/i;
const MASK = '••••••••';
const isMasked = (v) => typeof v === 'string' && v.includes('•');

// The settings document also holds SMTP passwords and social access tokens,
// and GET /settings is public — never return secret values, only markers.
const maskSettings = (settings) => {
  const obj = settings?.toObject ? settings.toObject() : { ...settings };
  for (const [key, value] of Object.entries(obj)) {
    if (SECRET_RE.test(key) && value) {
      obj[key] = MASK;
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      obj[key] = { ...value };
      for (const [nestedKey, nestedValue] of Object.entries(obj[key])) {
        if (SECRET_RE.test(nestedKey) && nestedValue) obj[key][nestedKey] = MASK;
      }
    }
  }
  return obj;
};

export const getSettings = async (req, res) => {
  try {
    const settings = await SiteSettings.getSingleton();
    res.json(maskSettings(settings));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateSettings = async (req, res) => {
  try {
    const settings = await SiteSettings.getSingleton();

    // Update top-level fields
    const topLevelFields = [
      'phone', 'email', 'whatsapp',
      'siteName', 'tagline', 'description', 'logo', 'favicon',
      'footerText', 'copyrightText',
      'announcement', 'deliveryInsideDhaka', 'deliveryOutsideDhaka', 'lowStockThreshold',
    ];

    topLevelFields.forEach((field) => {
      const value = req.body[field];
      if (value === undefined || isMasked(value)) return; // masked = "keep stored secret"
      if (field === 'lowStockThreshold') {
        const n = Number(value);
        settings[field] = Number.isFinite(n) ? Math.min(999, Math.max(0, Math.floor(n))) : value;
      } else if (field === 'deliveryInsideDhaka' || field === 'deliveryOutsideDhaka') {
        const n = Number(value);
        settings[field] = value === '' ? '' : (Number.isFinite(n) && n >= 0 ? n : value);
      } else {
        settings[field] = value;
      }
    });

    // Update nested objects
    const nestedFields = ['address', 'businessHours', 'socialLinks', 'seo', 'currency', 'smtp', 'socialAutoPost'];

    nestedFields.forEach((field) => {
      if (req.body[field] && typeof req.body[field] === 'object') {
        if (!settings[field]) settings[field] = {};
        Object.keys(req.body[field]).forEach((key) => {
          const value = req.body[field][key];
          if (isMasked(value)) return; // keep stored secret
          settings[field][key] = value;
        });
      }
    });

    await settings.save();
    logAudit(req, {
      action: 'settings.update',
      entityType: 'settings',
      entityId: settings._id,
      entityLabel: 'Site settings',
      changes: { fields: Object.keys(req.body || {}) },
    });
    res.json(maskSettings(settings));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Send a test email through the configured SMTP transport (Email settings page).
export const testEmail = async (req, res) => {
  try {
    const to = String(req.body?.to || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return res.status(400).json({ message: 'Enter a valid recipient email address' });
    }

    const settings = await SiteSettings.getSingleton();
    const smtp = settings.smtp || {};
    const fromEmail = smtp.fromEmail || process.env.SMTP_USER || 'support@savantbd.com';
    const fromName = smtp.fromName || 'SAVANT';

    const transporter = await getTransporter();
    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to,
      subject: 'SAVANT — test email',
      html: '<p>This is a test email from your SAVANT admin panel. SMTP is working correctly.</p>',
    });

    res.json({ message: `Test email sent to ${to}` });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to send test email — check SMTP settings' });
  }
};

export const testSocialPost = async (req, res) => {
  try {
    const { platform = 'facebook' } = req.body;
    const settings = await SiteSettings.getSingleton();
    const config = settings?.socialAutoPost || {};

    const dummyProduct = {
      _id: 'test_product',
      name: 'SAVANT Test Product',
      price: 2500,
      sku: 'SAV-TEST-01',
      sizes: ['M', 'L'],
      images: ['https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=800'],
      shortDescription: 'Test social auto-post publishing from SAVANT Admin Panel',
    };

    const socialConfig = {
      fbPageId: config.fbPageId || process.env.FB_PAGE_ID,
      fbAccessToken: config.fbAccessToken || process.env.FB_PAGE_TOKEN,
      igAccountId: config.igAccountId || process.env.IG_ACCOUNT_ID,
      captionTemplate: config.captionTemplate,
    };

    const { postToFacebookPage, postToInstagramBusiness } = await import('../services/socialPoster.js');

    if (platform === 'instagram') {
      const resIg = await postToInstagramBusiness(dummyProduct, socialConfig);
      return res.json({ message: 'Successfully published test post to Instagram!', mediaId: resIg.mediaId });
    } else {
      const resFb = await postToFacebookPage(dummyProduct, socialConfig);
      return res.json({ message: 'Successfully published test post to Facebook Page!', postId: resFb.postId });
    }
  } catch (error) {
    res.status(400).json({ message: error.message || 'Social post test failed' });
  }
};
