import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import { cloudinary, isCloudinaryConfigured } from '../lib/cloudinary.js';
import { s3, isS3Configured, PutObjectCommand, S3_BUCKET_NAME } from '../lib/s3.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadDir = path.join(__dirname, '..', '..', 'uploads');

if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    const name = `img-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, name);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|webp|gif/;
  if (allowedTypes.test(file.mimetype)) {
    return cb(null, true);
  }
  cb(new Error('Only image files are allowed'));
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});

export const uploadMultiple = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
}).array('images', 5);

// Product create/update: gallery images plus one optional image per color
// variant (submitted in color order, referenced by index from the colors JSON).
export const uploadProductFiles = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
}).fields([
  { name: 'images', maxCount: 10 },
  { name: 'colorImages', maxCount: 12 },
]);

// Banner media: one image OR one video per banner, plus an optional second
// file for phones (`mobileMedia`) — wide desktop artwork gets cropped on
// both sides in the narrow mobile frame, so banners can carry portrait
// artwork that the storefront swaps in on small screens. Videos get a
// larger limit (50MB) and are never run through the Sharp image pipeline.
const bannerMediaFileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|webp|gif|mp4|webm|quicktime/;
  if (allowedTypes.test(file.mimetype)) {
    return cb(null, true);
  }
  cb(new Error('Only image or video files are allowed'));
};

export const uploadBannerMedia = multer({
  storage,
  fileFilter: bannerMediaFileFilter,
  limits: { fileSize: 50 * 1024 * 1024 },
}).fields([
  { name: 'media', maxCount: 1 },
  { name: 'image', maxCount: 1 },
  { name: 'video', maxCount: 1 },
  { name: 'mobileMedia', maxCount: 1 },
]);

// Resize + encode on the server before storing. Browsers downscaling huge
// originals with naive filters is a common cause of moire/aliasing shimmer
// on fine textures (leather grain, fabric). A high-quality Lanczos resize to
// a sane max size plus a very slight blur removes those high frequencies
// once, so every later display size stays clean.
const processImageFile = async (file) => {
  try {
    const input = await fs.promises.readFile(file.path);
    const output = await sharp(input)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .blur(0.5)
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();

    await fs.promises.writeFile(file.path, output);
    file.mimetype = 'image/jpeg';

    const jpgName = file.filename.replace(/\.[^.]+$/, '.jpg');
    if (jpgName !== file.filename) {
      const newPath = path.join(uploadDir, jpgName);
      await fs.promises.rename(file.path, newPath);
      file.path = newPath;
      file.filename = jpgName;
    }
    return true;
  } catch (e) {
    console.warn('[upload] image processing skipped:', e.message);
    return false;
  }
};

// Product pictures: normalize EVERY upload to a uniform square so the
// storefront never has to crop. The whole photo is kept (fit: contain),
// EXIF rotation is applied (phone photos), and the empty edges are filled
// with a blurred, enlarged copy of the photo itself — no white bars, no
// shifted/cropped product, regardless of the original aspect ratio.
const PRODUCT_IMAGE_SIZE = 1600;

const processProductImageFile = async (file) => {
  try {
    const input = await fs.promises.readFile(file.path);
    const base = sharp(input).rotate();
    const meta = await base.metadata();
    const srcW = meta.width || PRODUCT_IMAGE_SIZE;
    const srcH = meta.height || PRODUCT_IMAGE_SIZE;

    // Foreground: full photo contained in a square canvas (scaled to touch
    // the edges so every product photo fills its frame consistently,
    // never cropped). Small photos are upscaled slightly for consistency.
    const foreground = await sharp(input)
      .rotate()
      .resize({ width: PRODUCT_IMAGE_SIZE, height: PRODUCT_IMAGE_SIZE, fit: 'inside' })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();

    let output;
    if (srcW === srcH) {
      output = foreground;
    } else {
      // Background: the same photo stretched to cover the square, blurred
      // and darkened slightly so the foreground stands out.
      const background = await sharp(input)
        .rotate()
        .resize({ width: PRODUCT_IMAGE_SIZE, height: PRODUCT_IMAGE_SIZE, fit: 'cover' })
        .modulate({ brightness: 0.92 })
        .blur(24)
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
      output = await sharp(background)
        .composite([{ input: foreground, gravity: 'centre' }])
        .jpeg({ quality: 88, mozjpeg: true })
        .toBuffer();
    }

    await fs.promises.writeFile(file.path, output);
    file.mimetype = 'image/jpeg';

    const jpgName = file.filename.replace(/\.[^.]+$/, '.jpg');
    if (jpgName !== file.filename) {
      const newPath = path.join(uploadDir, jpgName);
      await fs.promises.rename(file.path, newPath);
      file.path = newPath;
      file.filename = jpgName;
    }
    return true;
  } catch (e) {
    console.warn('[upload] product image processing skipped:', e.message);
    return false;
  }
};

// Uploads the saved file to a persistent store when configured, returning a
// public HTTPS URL. Preference: S3 (then Cloudinary), with a local /uploads
// fallback (ephemeral on Render) so uploads never hard-fail.
export const uploadToCloudinary = async (file, { square = false } = {}) => {
  if (!file) return { secure_url: '' };

  // Videos must not go through Sharp — only process still images.
  // Product pictures opt into square normalization via { square: true };
  // banners/brands/categories keep their original aspect ratio.
  if (file.mimetype?.startsWith('image/')) {
    if (square) {
      await processProductImageFile(file);
    } else {
      await processImageFile(file);
    }
  }

  if (isS3Configured) {
    return uploadToS3(file);
  }

  if (isCloudinaryConfigured) {
    return cloudinary.uploader
      .upload(file.path, { folder: 'savant', resource_type: 'auto' })
      .then((result) => {
        fs.unlink(file.path, () => {});
        return { secure_url: result.secure_url };
      })
      .catch(() => ({ secure_url: `/uploads/${file.filename}` }));
  }

  return { secure_url: `/uploads/${file.filename}` };
};

const uploadToS3 = async (file) => {
  const ext = (path.extname(file.filename || file.originalname || '') || '.jpg').toLowerCase();
  const key = `savant/${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
  try {
    const body = fs.readFileSync(file.path);
    await s3.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: key,
        Body: body,
        ContentType: file.mimetype,
        ACL: 'public-read',
      })
    );
    fs.unlink(file.path, () => {});
    const endpoint = process.env.S3_PUBLIC_URL?.replace(/\/$/, '');
    return { secure_url: endpoint ? `${endpoint}/${key}` : `https://${S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}` };
  } catch (e) {
    return { secure_url: `/uploads/${file.filename}` };
  }
};
