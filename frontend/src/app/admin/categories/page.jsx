'use client';

import React, { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { Plus, Edit3, Trash2, X, Upload, Tags, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import PageHeader from '../../../components/admin/PageHeader';
import { useConfirm } from '../../../components/admin/ConfirmDialog';

const UPLOAD_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://api.savant.com/api').replace('/api', '');

export default function AdminCategoriesPage() {
  const confirm = useConfirm();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [form, setForm] = useState({
    name: '',
    description: '',
    icon: 'tag',
    sortOrder: '0',
    isActive: true,
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      setLoading(true);
      const data = await api.getCategories();
      setCategories(data);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setForm({ name: '', description: '', icon: 'tag', sortOrder: '0', isActive: true });
    setImageFile(null);
    setImagePreview('');
    setEditing(null);
  };

  const openCreate = () => {
    resetForm();
    setShowModal(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setForm({
      name: cat.name,
      description: cat.description || '',
      icon: cat.icon || 'tag',
      sortOrder: (cat.sortOrder || 0).toString(),
      // Missing isActive (seeded rows) counts as active, matching the card.
      isActive: cat.isActive !== false,
    });
    if (cat.image) {
      setImagePreview(cat.image.startsWith('http') ? cat.image : `${UPLOAD_URL}${cat.image}`);
    } else {
      setImagePreview('');
    }
    setImageFile(null);
    setShowModal(true);
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const formData = new FormData();
      formData.append('name', form.name);
      formData.append('description', form.description);
      formData.append('icon', form.icon);
      formData.append('sortOrder', form.sortOrder);
      formData.append('isActive', form.isActive);
      if (imageFile) formData.append('image', imageFile);

      if (editing) {
        await api.updateCategory(editing._id, formData);
        toast.success('Category updated');
      } else {
        await api.createCategory(formData);
        toast.success('Category created');
      }

      setShowModal(false);
      resetForm();
      loadCategories();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({ title: 'Delete this category?', message: 'This cannot be undone.', confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.deleteCategory(id);
      toast.success('Category deleted');
      loadCategories();
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        subtitle={`${categories.length} categories`}
        actions={(
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors"
          >
            <Plus className="w-5 h-5" />
            Add Category
          </button>
        )}
      />

      {/* Categories Grid */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-2 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
        </div>
      ) : categories.length === 0 ? (
        <div className="text-center py-12 text-neutral-500">
          <Tags className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p>No categories yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => {
            // Missing isActive (seeded rows) means active — only an explicit
            // false hides the category.
            const isActive = cat.isActive !== false;
            const productCount = cat.productCount || 0;
            return (
              <div
                key={cat._id}
                className={`bg-neutral-900 border rounded-2xl overflow-hidden transition-colors group flex flex-col ${
                  isActive ? 'border-neutral-800 hover:border-neutral-700' : 'border-neutral-800 opacity-60'
                }`}
              >
                {/* Collection picture (top) — fixed height so every card aligns */}
                <div className="relative h-36 bg-neutral-800">
                  {cat.image ? (
                    <img
                      src={cat.image.startsWith('http') ? cat.image : `${UPLOAD_URL}${cat.image}`}
                      alt={cat.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-1.5 border-b border-dashed border-neutral-700 text-neutral-500">
                      <Upload className="w-6 h-6 opacity-60" />
                      <p className="text-[11px] font-medium">No collection picture</p>
                      <p className="text-[10px] opacity-70">Edit this category to upload one</p>
                    </div>
                  )}
                  <span className={`absolute top-3 right-3 inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full backdrop-blur-sm ${isActive ? 'bg-green-500/90 text-white' : 'bg-neutral-700/90 text-neutral-200'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white' : 'bg-neutral-400'}`} />
                    {isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="p-5 flex flex-col flex-1">
                  {/* Name + icon */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 shrink-0 bg-neutral-800 rounded-xl flex items-center justify-center text-xl" title={`Icon: ${cat.icon || ''}`}>
                        {cat.icon || '🏷️'}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-white font-semibold leading-tight truncate">{cat.name}</h3>
                        <p className="text-neutral-500 text-xs font-mono mt-0.5">/{cat.slug || '—'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => openEdit(cat)}
                        className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                        title="Edit category"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(cat._id)}
                        className="p-2 text-neutral-400 hover:text-red-400 hover:bg-neutral-800 rounded-lg transition-colors"
                        title="Delete category"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Description — fixed 2-line slot keeps cards aligned */}
                  <p className="text-neutral-400 text-sm mt-3 line-clamp-2 min-h-[2.5rem]">
                    {cat.description || <span className="text-neutral-600 italic">No description</span>}
                  </p>

                  {/* Meta row */}
                  <div className="flex items-center gap-2 mt-4 pt-4 border-t border-neutral-800 text-xs">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium ${productCount > 0 ? 'bg-primary-500/15 text-primary-300' : 'bg-neutral-800 text-neutral-400'}`}>
                      <Package size={12} />
                      {productCount} product{productCount === 1 ? '' : 's'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-neutral-800 text-neutral-400 font-medium">
                      Sort #{cat.sortOrder ?? 0}
                    </span>
                    {!cat.image && (
                      <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 font-medium border border-amber-500/20">
                        No picture
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowModal(false)} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-lg">
            <div className="border-b border-neutral-800 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">{editing ? 'Edit Category' : 'Create Category'}</h2>
              <button onClick={() => setShowModal(false)} className="text-neutral-400 hover:text-white">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-2">Category Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))}
                  required
                  className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-2">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))}
                  rows={3}
                  className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-2">Icon (emoji)</label>
                  <input
                    type="text"
                    value={form.icon}
                    onChange={(e) => setForm(f => ({ ...f, icon: e.target.value }))}
                    className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-2">Sort Order</label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm(f => ({ ...f, sortOrder: e.target.value }))}
                    className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-2">Category Image</label>
                <p className="text-xs text-neutral-500 mb-2">
                  This exact picture appears on the storefront “Shop by collection” card for this category. If empty, the first featured product photo is used instead.
                </p>
                {imagePreview ? (
                  <div className="relative mb-3 rounded-xl overflow-hidden bg-neutral-800">
                    <img src={imagePreview} alt="Preview" className="w-full h-40 object-cover" />
                    <button
                      type="button"
                      onClick={() => { setImageFile(null); setImagePreview(''); }}
                      className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-full"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : null}
                <label className="flex items-center justify-center gap-2 px-4 py-3 bg-neutral-800 border border-dashed border-neutral-700 rounded-xl cursor-pointer hover:border-primary-500 transition-colors">
                  <Upload className="w-5 h-5 text-neutral-500" />
                  <span className="text-neutral-400 text-sm">Upload Image</span>
                  <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                </label>
              </div>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm(f => ({ ...f, isActive: e.target.checked }))}
                  className="w-5 h-5 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500"
                />
                <span className="text-neutral-300">Active</span>
              </label>

              <div className="flex justify-end gap-3 pt-4 border-t border-neutral-800">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2.5 text-neutral-400 hover:text-white transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-6 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors disabled:opacity-50">
                  {saving ? 'Saving...' : editing ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
