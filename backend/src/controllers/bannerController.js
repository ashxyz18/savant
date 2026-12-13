import Banner from '../models/Banner.js';
import { uploadToCloudinary } from '../middleware/upload.js';
import { logAudit } from '../utils/audit.js';

const bannerLabel = (b) => `${b?.title || 'Banner'} (${b?.position || '?'})`;

// Multer .fields() shape ({media:[]|image:[]|video:[]}) or legacy .single() file.
const uploadedBannerFile = (req) => {
  if (req.file) return req.file;
  if (Array.isArray(req.files)) return req.files[0] || null;
  return req.files?.media?.[0] || req.files?.video?.[0] || req.files?.image?.[0] || null;
};

const mediaTypeOfFile = (file) => (file?.mimetype?.startsWith('video/') ? 'video' : 'image');

// FormData serializes booleans/numbers to strings. Normalize on write so
// storefront filters (isActive=true, numeric sortOrder) always match, and
// tolerate legacy string values on read.
const coerceBannerFields = (data) => {
  const out = { ...data };
  if (out.isActive !== undefined) out.isActive = out.isActive === true || out.isActive === 'true';
  if (out.sortOrder !== undefined && out.sortOrder !== '') out.sortOrder = Number(out.sortOrder);
  for (const f of ['title', 'subtitle', 'description', 'link', 'buttonText', 'position']) {
    if (typeof out[f] === 'string') out[f] = out[f].trim();
  }
  if (out.position) out.position = out.position.toLowerCase();
  for (const f of ['startDate', 'endDate']) {
    if (out[f] !== undefined && out[f] !== '' && out[f] !== null) out[f] = new Date(out[f]);
  }
  return out;
};

export const getBanners = async (req, res) => {
  try {
    const { position, isActive } = req.query;
    const filter = {};
    if (position) filter.position = position;
    // Accept both stored forms (legacy string "true" rows + new booleans).
    if (isActive === 'true' || isActive === true) filter.isActive = { $in: [true, 'true'] };
    else if (isActive === 'false' || isActive === false) filter.isActive = { $in: [false, 'false'] };

    const banners = await Banner.find(filter).sort({ sortOrder: 1, createdAt: -1 });
    res.json(banners);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getBanner = async (req, res) => {
  try {
    const banner = await Banner.findById(req.params.id);
    if (!banner) {
      return res.status(404).json({ message: 'Banner not found' });
    }
    res.json(banner);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createBanner = async (req, res) => {
  try {
    const bannerData = coerceBannerFields({ ...req.body });
    delete bannerData.clearMedia;

    const file = uploadedBannerFile(req);
    if (file) {
      const result = await uploadToCloudinary(file);
      const type = mediaTypeOfFile(file);
      bannerData.mediaType = type;
      if (type === 'video') {
        bannerData.videoUrl = result.secure_url;
        bannerData.image = typeof bannerData.image === 'string' && bannerData.image.startsWith('http') ? bannerData.image : '';
      } else {
        bannerData.image = result.secure_url;
        bannerData.videoUrl = '';
      }
    } else {
      bannerData.mediaType = bannerData.mediaType === 'video' && bannerData.videoUrl ? 'video' : 'image';
    }

    const banner = await Banner.create(bannerData);
    logAudit(req, { action: 'banner.create', entityType: 'banner', entityId: banner._id, entityLabel: bannerLabel(banner), changes: { position: banner.position, isActive: banner.isActive } });
    res.status(201).json(banner);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateBanner = async (req, res) => {
  try {
    const bannerData = coerceBannerFields({ ...req.body });
    const clearMedia = bannerData.clearMedia === true || bannerData.clearMedia === 'true';
    delete bannerData.clearMedia;

    const file = uploadedBannerFile(req);
    if (file) {
      const result = await uploadToCloudinary(file);
      const type = mediaTypeOfFile(file);
      bannerData.mediaType = type;
      if (type === 'video') {
        bannerData.videoUrl = result.secure_url;
        if (typeof bannerData.image === 'string' && bannerData.image.startsWith('/uploads/')) bannerData.image = '';
      } else {
        bannerData.image = result.secure_url;
        bannerData.videoUrl = '';
      }
    } else if (clearMedia) {
      bannerData.mediaType = 'image';
      bannerData.videoUrl = '';
      bannerData.image = '';
    } else {
      // No new file: drop media fields so the existing media is preserved.
      delete bannerData.mediaType;
      delete bannerData.videoUrl;
      delete bannerData.image;
    }

    const banner = await Banner.findByIdAndUpdate(
      req.params.id,
      bannerData,
      { new: true, runValidators: true }
    );

    if (!banner) {
      return res.status(404).json({ message: 'Banner not found' });
    }

    logAudit(req, { action: 'banner.update', entityType: 'banner', entityId: banner._id, entityLabel: bannerLabel(banner), changes: { position: banner.position, isActive: banner.isActive } });
    res.json(banner);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteBanner = async (req, res) => {
  try {
    const banner = await Banner.findByIdAndDelete(req.params.id);
    if (!banner) {
      return res.status(404).json({ message: 'Banner not found' });
    }
    logAudit(req, { action: 'banner.delete', entityType: 'banner', entityId: banner._id, entityLabel: bannerLabel(banner), changes: { position: banner.position } });
    res.json({ message: 'Banner deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const toggleBannerStatus = async (req, res) => {
  try {
    const banner = await Banner.findById(req.params.id);
    if (!banner) {
      return res.status(404).json({ message: 'Banner not found' });
    }
    banner.isActive = !banner.isActive;
    await banner.save();
    logAudit(req, { action: 'banner.toggle', entityType: 'banner', entityId: banner._id, entityLabel: bannerLabel(banner), changes: { isActive: banner.isActive } });
    res.json(banner);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
