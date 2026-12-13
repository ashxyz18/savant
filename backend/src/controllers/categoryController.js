import Category from '../models/Category.js';
import Product from '../models/Product.js';
import { uploadToCloudinary } from '../middleware/upload.js';
import { logAudit } from '../utils/audit.js';

// Admin uploads arrive via FormData, so booleans/numbers are strings. Store
// them in their real types (same pattern as banners/products) and normalize
// the slug the storefront matches tiles against.
const coerceCategoryFields = (data) => {
  const out = { ...data };
  // Default to active when omitted (products do the same) — an edit that
  // doesn't send the flag stays visible instead of silently deactivating.
  if (out.isActive !== undefined) out.isActive = out.isActive === true || out.isActive === 'true';
  else out.isActive = true;
  if (out.sortOrder !== undefined && out.sortOrder !== '') out.sortOrder = Number(out.sortOrder);
  if (typeof out.name === 'string') out.name = out.name.trim();
  if (typeof out.slug === 'string') out.slug = out.slug.trim().toLowerCase();
  return out;
};

export const getCategories = async (req, res) => {
  try {
    const categories = await Category.find().sort({ sortOrder: 1, name: 1 });

    // Update product counts
    for (const cat of categories) {
      const count = await Product.countDocuments({ category: cat.slug, isActive: true });
      cat.productCount = count;
      await cat.save();
    }

    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getCategory = async (req, res) => {
  try {
    const category = await Category.findOne({
      $or: [{ _id: req.params.id }, { slug: req.params.id }],
    });

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    res.json(category);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createCategory = async (req, res) => {
  try {
    const categoryData = coerceCategoryFields({ ...req.body });

    categoryData.slug = categoryData.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (req.file) {
      const result = await uploadToCloudinary(req.file);
      categoryData.image = result.secure_url;
    }

    const category = await Category.create(categoryData);
    logAudit(req, { action: 'category.create', entityType: 'category', entityId: category._id, entityLabel: category.name, changes: { slug: category.slug } });
    res.status(201).json(category);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Category with this name already exists' });
    }
    res.status(500).json({ message: error.message });
  }
};

export const updateCategory = async (req, res) => {
  try {
    const categoryData = coerceCategoryFields({ ...req.body });

    if (categoryData.name) {
      categoryData.slug = categoryData.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    if (req.file) {
      const result = await uploadToCloudinary(req.file);
      categoryData.image = result.secure_url;
    }

    const category = await Category.findByIdAndUpdate(
      req.params.id,
      categoryData,
      { new: true, runValidators: true }
    );

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    logAudit(req, { action: 'category.update', entityType: 'category', entityId: category._id, entityLabel: category.name, changes: { slug: category.slug } });
    res.json(category);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteCategory = async (req, res) => {
  try {
    const productCount = await Product.countDocuments({ category: req.params.id });
    if (productCount > 0) {
      return res.status(400).json({
        message: `Cannot delete category. ${productCount} products are assigned to it.`,
      });
    }

    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    logAudit(req, { action: 'category.delete', entityType: 'category', entityId: category._id, entityLabel: category.name, changes: { slug: category.slug } });
    res.json({ message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
