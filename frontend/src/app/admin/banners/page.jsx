'use client';

import React, { useState, useEffect } from 'react';
import api from '../../../lib/api';
import { Plus, Edit3, Trash2, X, Upload, Image as ImageIcon, Film, ToggleLeft, ToggleRight, Calendar, Link, ExternalLink, Smartphone } from 'lucide-react';
import { bannerMediaType, mobileBannerMediaType, hasMobileBannerMedia } from '../../../lib/image';
import toast from 'react-hot-toast';
import PageHeader from '../../../components/admin/PageHeader';
import { useConfirm } from '../../../components/admin/ConfirmDialog';

const UPLOAD_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://api.savant.com/api').replace('/api', '');

const POSITIONS = [
  { value: 'hero', label: 'Hero Banner' },
  { value: 'promo', label: 'Promo Banner' },
  { value: 'popup', label: 'Popup' },
  { value: 'footer', label: 'Footer' },
  { value: 'category', label: 'Category Page' },
];

// Recommended artwork sizes per position. The mobile size matters: wide
// desktop artwork is cropped on both sides in the narrow phone frame, so
// upload the portrait/mobile file as well (or keep key text/logo centred).
const POSITION_SIZE_GUIDE = {
  hero: 'Desktop 1920×800 · Mobile portrait 1080×1350 (4:5)',
  promo: 'Desktop 1920×700 · Mobile 1080×810 (4:3)',
  category: 'Desktop 1920×600 · Mobile 1080×608 (16:9)',
  popup: 'Desktop 1200×675 · Mobile 1080×608 (16:9)',
  footer: 'Desktop 1920×600 · Mobile 1080×608 (16:9)',
};

const POSITION_COLORS = {
  hero: 'bg-purple-500/20 text-purple-400',
  promo: 'bg-rose-500/20 text-rose-400',
  sidebar: 'bg-blue-500/20 text-blue-400',
  popup: 'bg-amber-500/20 text-amber-400',
  footer: 'bg-green-500/20 text-green-400',
  category: 'bg-pink-500/20 text-pink-400',
};

export default function AdminBannersPage() {
  const confirm = useConfirm();
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterPosition, setFilterPosition] = useState('all');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [form, setForm] = useState({
    title: '',
    subtitle: '',
    description: '',
    link: '',
    buttonText: '',
    position: 'hero',
    isActive: true,
    sortOrder: '0',
    startDate: '',
    endDate: '',
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [mediaPreviewType, setMediaPreviewType] = useState('image');
  const [clearMedia, setClearMedia] = useState(false);
  // Optional phone-only artwork (shown below the sm breakpoint on the
  // storefront instead of the side-cropped desktop file).
  const [mobileImageFile, setMobileImageFile] = useState(null);
  const [mobileImagePreview, setMobileImagePreview] = useState('');
  const [mobileMediaPreviewType, setMobileMediaPreviewType] = useState('image');
  const [clearMobileMedia, setClearMobileMedia] = useState(false);

  useEffect(() => {
    loadBanners();
  }, []);

  const loadBanners = async () => {
    try {
      setLoading(true);
      const data = await api.getBanners();
      setBanners(data);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setForm({
      title: '',
      subtitle: '',
      description: '',
      link: '',
      buttonText: '',
      position: 'hero',
      isActive: true,
      sortOrder: '0',
      startDate: '',
      endDate: '',
    });
    setImageFile(null);
    setImagePreview('');
    setMediaPreviewType('image');
    setClearMedia(false);
    setMobileImageFile(null);
    setMobileImagePreview('');
    setMobileMediaPreviewType('image');
    setClearMobileMedia(false);
    setEditing(null);
  };

  const openCreateModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (banner) => {
    setForm({
      title: banner.title || '',
      subtitle: banner.subtitle || '',
      description: banner.description || '',
      link: banner.link || '',
      buttonText: banner.buttonText || '',
      position: banner.position || 'hero',
      isActive: banner.isActive,
      sortOrder: String(banner.sortOrder || 0),
      startDate: banner.startDate ? new Date(banner.startDate).toISOString().split('T')[0] : '',
      endDate: banner.endDate ? new Date(banner.endDate).toISOString().split('T')[0] : '',
    });
    const type = bannerMediaType(banner);
    setMediaPreviewType(type);
    setImagePreview(type === 'video' ? (banner.videoUrl || '') : (banner.image || ''));
    setImageFile(null);
    setClearMedia(false);
    const mobileType = mobileBannerMediaType(banner);
    setMobileMediaPreviewType(mobileType);
    setMobileImagePreview(mobileType === 'video' ? (banner.mobileVideoUrl || '') : (banner.mobileImage || ''));
    setMobileImageFile(null);
    setClearMobileMedia(false);
    setEditing(banner._id);
    setShowModal(true);
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    if (!isVideo && !file.type.startsWith('image/')) {
      toast.error('Please choose an image or video file');
      return;
    }
    if (isVideo && file.size > 50 * 1024 * 1024) {
      toast.error('Video must be 50MB or smaller');
      return;
    }
    if (!isVideo && file.size > 10 * 1024 * 1024) {
      toast.error('Image must be 10MB or smaller');
      return;
    }
    setImageFile(file);
    setMediaPreviewType(isVideo ? 'video' : 'image');
    setClearMedia(false);
    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleMobileImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    if (!isVideo && !file.type.startsWith('image/')) {
      toast.error('Please choose an image or video file');
      return;
    }
    if (isVideo && file.size > 50 * 1024 * 1024) {
      toast.error('Video must be 50MB or smaller');
      return;
    }
    if (!isVideo && file.size > 10 * 1024 * 1024) {
      toast.error('Image must be 10MB or smaller');
      return;
    }
    setMobileImageFile(file);
    setMobileMediaPreviewType(isVideo ? 'video' : 'image');
    setClearMobileMedia(false);
    const reader = new FileReader();
    reader.onloadend = () => setMobileImagePreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const formData = new FormData();
      formData.append('title', form.title);
      formData.append('subtitle', form.subtitle);
      formData.append('description', form.description);
      formData.append('link', form.link);
      formData.append('buttonText', form.buttonText);
      formData.append('position', form.position);
      formData.append('isActive', String(form.isActive));
      formData.append('sortOrder', form.sortOrder);
      if (form.startDate) formData.append('startDate', form.startDate);
      if (form.endDate) formData.append('endDate', form.endDate);
      if (imageFile) formData.append('media', imageFile);
      if (!imageFile && clearMedia) formData.append('clearMedia', 'true');
      if (mobileImageFile) formData.append('mobileMedia', mobileImageFile);
      if (!mobileImageFile && clearMobileMedia) formData.append('clearMobileMedia', 'true');

      if (editing) {
        await api.updateBanner(editing, formData);
        toast.success('Banner updated successfully');
      } else {
        await api.createBanner(formData);
        toast.success('Banner created successfully');
      }

      setShowModal(false);
      resetForm();
      loadBanners();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({ title: 'Delete this banner?', message: 'It will be removed from the storefront immediately. This cannot be undone.', confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      await api.deleteBanner(id);
      toast.success('Banner deleted');
      loadBanners();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleToggleStatus = async (banner) => {
    try {
      await api.toggleBannerStatus(banner._id);
      toast.success(`Banner ${banner.isActive ? 'deactivated' : 'activated'}`);
      loadBanners();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const filteredBanners = filterPosition === 'all'
    ? banners
    : banners.filter((b) => b.position === filterPosition);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Banners"
        subtitle={`${banners.length} total banners`}
        actions={(
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors"
          >
            <Plus size={18} />
            Add Banner
          </button>
        )}
      />

      {/* Position Filter */}
      <div className="flex flex-wrap gap-2 mb-6">
        <button
          onClick={() => setFilterPosition('all')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            filterPosition === 'all'
              ? 'bg-primary-600 text-white'
              : 'bg-neutral-800 text-neutral-400 hover:text-white'
          }`}
        >
          All
        </button>
        {POSITIONS.map((pos) => (
          <button
            key={pos.value}
            onClick={() => setFilterPosition(pos.value)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              filterPosition === pos.value
                ? 'bg-primary-600 text-white'
                : 'bg-neutral-800 text-neutral-400 hover:text-white'
            }`}
          >
            {pos.label}
          </button>
        ))}
      </div>

      {/* Banners Grid */}
      {filteredBanners.length === 0 ? (
        <div className="text-center py-12">
          <ImageIcon size={48} className="mx-auto text-neutral-600 mb-4" />
          <p className="text-neutral-400">No banners found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredBanners.map((banner) => (
            <div
              key={banner._id}
              className={`bg-neutral-900 border rounded-xl overflow-hidden transition-all ${
                banner.isActive ? 'border-neutral-700' : 'border-neutral-800 opacity-60'
              }`}
            >
              {/* Banner Image/Video */}
              <div className="relative h-40 bg-neutral-800">
                {bannerMediaType(banner) === 'video' && banner.videoUrl ? (
                  <>
                    <video
                      src={banner.videoUrl.startsWith('http') ? banner.videoUrl : `${UPLOAD_URL}${banner.videoUrl}`}
                      className="w-full h-full object-cover"
                      muted
                      loop
                      playsInline
                      autoPlay
                      preload="metadata"
                    />
                    <span className="absolute bottom-3 right-3 flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-black/70 text-white">
                      <Film size={12} /> VIDEO
                    </span>
                  </>
                ) : banner.image ? (
                  <img
                    src={banner.image.startsWith('http') ? banner.image : `${UPLOAD_URL}${banner.image}`}
                    alt={banner.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <ImageIcon size={40} className="text-neutral-600" />
                  </div>
                )}
                {/* Position Badge */}
                <span
                  className={`absolute top-3 left-3 px-2 py-1 rounded-md text-xs font-medium ${
                    POSITION_COLORS[banner.position] || 'bg-neutral-500/20 text-neutral-400'
                  }`}
                >
                  {POSITIONS.find((p) => p.value === banner.position)?.label || banner.position}
                </span>
                {/* Status Badge */}
                <span
                  className={`absolute top-3 right-3 px-2 py-1 rounded-md text-xs font-medium ${
                    banner.isActive
                      ? 'bg-green-500/20 text-green-400'
                      : 'bg-red-500/20 text-red-400'
                  }`}
                >
                  {banner.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>

              {/* Banner Info */}
              <div className="p-4">
                <h3 className="text-white font-semibold text-lg mb-1">{banner.title}</h3>
                {banner.subtitle && (
                  <p className="text-neutral-400 text-sm mb-2">{banner.subtitle}</p>
                )}
                {banner.description && (
                  <p className="text-neutral-500 text-xs mb-3 line-clamp-2">{banner.description}</p>
                )}

                <div className="flex flex-wrap gap-3 text-xs text-neutral-400 mb-4">
                  {banner.buttonText && (
                    <span className="flex items-center gap-1">
                      <ExternalLink size={12} />
                      {banner.buttonText}
                    </span>
                  )}
                  {banner.link && (
                    <span className="flex items-center gap-1">
                      <Link size={12} />
                      {banner.link.length > 25 ? banner.link.substring(0, 25) + '...' : banner.link}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Calendar size={12} />
                    Sort: {banner.sortOrder}
                  </span>
                  {hasMobileBannerMedia(banner) && (
                    <span className="flex items-center gap-1 text-emerald-400" title="Separate mobile artwork uploaded — phones show it instead of the cropped desktop file">
                      <Smartphone size={12} />
                      Mobile image
                    </span>
                  )}
                </div>

                {/* Date Range */}
                {(banner.startDate || banner.endDate) && (
                  <div className="flex items-center gap-1 text-xs text-neutral-500 mb-4">
                    <Calendar size={12} />
                    {banner.startDate
                      ? new Date(banner.startDate).toLocaleDateString()
                      : '...'}
                    {' — '}
                    {banner.endDate
                      ? new Date(banner.endDate).toLocaleDateString()
                      : '...'}
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-2 pt-3 border-t border-neutral-800">
                  <button
                    onClick={() => handleToggleStatus(banner)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-neutral-800 hover:bg-neutral-700 text-neutral-300"
                    title={banner.isActive ? 'Deactivate' : 'Activate'}
                  >
                    {banner.isActive ? (
                      <ToggleRight size={16} className="text-green-400" />
                    ) : (
                      <ToggleLeft size={16} className="text-neutral-500" />
                    )}
                    {banner.isActive ? 'Active' : 'Inactive'}
                  </button>
                  <button
                    onClick={() => openEditModal(banner)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-neutral-800 hover:bg-neutral-700 text-neutral-300"
                  >
                    <Edit3 size={14} />
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(banner._id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-red-500/10 hover:bg-red-500/20 text-red-400"
                  >
                    <Trash2 size={14} />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-neutral-800">
              <h2 className="text-lg font-semibold text-white">
                {editing ? 'Edit Banner' : 'Create Banner'}
              </h2>
              <button
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                }}
                className="text-neutral-400 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                  Title <span className="text-neutral-500 font-normal">(optional — leave empty to show only your image/video)</span>
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white placeholder-neutral-500 focus:outline-none focus:border-primary-500"
                  placeholder="Banner title (optional)"
                />
              </div>

              {/* Subtitle */}
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                  Subtitle
                </label>
                <input
                  type="text"
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white placeholder-neutral-500 focus:outline-none focus:border-primary-500"
                  placeholder="Banner subtitle"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                  Description
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white placeholder-neutral-500 focus:outline-none focus:border-primary-500 resize-none"
                  placeholder="Banner description"
                />
              </div>

              {/* Position & Sort Order */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                    Position <span className="text-red-400">*</span>{' '}
                    <span className="text-neutral-500 font-normal">
                      — {(POSITION_SIZE_GUIDE[form.position] || POSITION_SIZE_GUIDE.hero)}
                    </span>
                  </label>
                  <select
                    value={form.position}
                    onChange={(e) => setForm({ ...form, position: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-primary-500"
                  >
                    {POSITIONS.map((pos) => (
                      <option key={pos.value} value={pos.value}>
                        {pos.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white placeholder-neutral-500 focus:outline-none focus:border-primary-500"
                    min="0"
                  />
                </div>
              </div>

              {/* Link & Button Text */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                    Link URL <span className="text-neutral-500 font-normal">(whole banner becomes clickable)</span>
                  </label>
                  <input
                    type="text"
                    value={form.link}
                    onChange={(e) => setForm({ ...form, link: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white placeholder-neutral-500 focus:outline-none focus:border-primary-500"
                    placeholder="/products or https://..."
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                    Button Text
                  </label>
                  <input
                    type="text"
                    value={form.buttonText}
                    onChange={(e) => setForm({ ...form, buttonText: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white placeholder-neutral-500 focus:outline-none focus:border-primary-500"
                    placeholder="Shop Now"
                  />
                </div>
              </div>

              {/* Date Range */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-primary-500"
                  />
                </div>
              </div>

              {/* Image/Video Upload */}
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                  Banner Image or Video
                </label>
                <p className="text-xs text-neutral-500 mb-2">
                  Upload one image **or** one video. Multiple active banners in the same position rotate every 4 seconds on the storefront.
                </p>
                <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-neutral-700 border-dashed rounded-lg hover:border-neutral-600 transition-colors">
                  <div className="space-y-2 text-center">
                    {imagePreview ? (
                      <div className="relative">
                        {mediaPreviewType === 'video' ? (
                          <video
                            src={imagePreview.startsWith('http') || imagePreview.startsWith('data:') || imagePreview.startsWith('blob:') ? imagePreview : `${UPLOAD_URL}${imagePreview}`}
                            className="mx-auto h-32 w-auto max-w-full rounded-lg object-cover"
                            controls
                            muted
                            loop
                            playsInline
                          />
                        ) : (
                          <img
                            src={imagePreview.startsWith('http') || imagePreview.startsWith('data:') || imagePreview.startsWith('blob:') ? imagePreview : `${UPLOAD_URL}${imagePreview}`}
                            alt="Preview"
                            className="mx-auto h-32 w-auto rounded-lg object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setImagePreview('');
                            setImageFile(null);
                            setMediaPreviewType('image');
                            if (editing) setClearMedia(true);
                          }}
                          className="absolute -top-2 -right-2 p-1 bg-red-500 rounded-full text-white hover:bg-red-600"
                          title="Remove media"
                        >
                          <X size={14} />
                        </button>
                        <p className="text-[11px] text-neutral-400 mt-1 flex items-center justify-center gap-1">
                          {mediaPreviewType === 'video' ? <><Film size={12} /> Video banner — autoplays muted & loops</> : <><ImageIcon size={12} /> Image banner</>}
                        </p>
                      </div>
                    ) : (
                      <Upload className="mx-auto h-10 w-10 text-neutral-500" />
                    )}
                    <div className="flex text-sm text-neutral-400 justify-center">
                      <label className="relative cursor-pointer rounded-md font-medium text-primary-400 hover:text-primary-300">
                        <span>Upload image or video</span>
                        <input
                          type="file"
                          accept="image/*,video/*"
                          onChange={handleImageChange}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    <p className="text-xs text-neutral-500">Images: PNG, JPG, GIF, WebP up to 10MB · Videos: MP4, WebM up to 50MB</p>
                  </div>
                </div>
              </div>

              {/* Mobile Image/Video Upload (optional) */}
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1.5">
                  Mobile Image or Video <span className="text-neutral-500 font-normal">(optional — phones only)</span>
                </label>
                <p className="text-xs text-neutral-500 mb-2">
                  Wide desktop artwork loses both side edges on phones. Upload a portrait version here and phones will show it
                  instead — without one, phones show the full desktop image uncropped (letterboxed). Recommended mobile size:{' '}
                  {(POSITION_SIZE_GUIDE[form.position] || POSITION_SIZE_GUIDE.hero).split('· ')[1] || POSITION_SIZE_GUIDE.hero}
                </p>
                <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-neutral-700 border-dashed rounded-lg hover:border-neutral-600 transition-colors">
                  <div className="space-y-2 text-center">
                    {mobileImagePreview ? (
                      <div className="relative">
                        {mobileMediaPreviewType === 'video' ? (
                          <video
                            src={mobileImagePreview.startsWith('http') || mobileImagePreview.startsWith('data:') || mobileImagePreview.startsWith('blob:') ? mobileImagePreview : `${UPLOAD_URL}${mobileImagePreview}`}
                            className="mx-auto h-32 w-auto max-w-full rounded-lg object-cover"
                            controls
                            muted
                            loop
                            playsInline
                          />
                        ) : (
                          <img
                            src={mobileImagePreview.startsWith('http') || mobileImagePreview.startsWith('data:') || mobileImagePreview.startsWith('blob:') ? mobileImagePreview : `${UPLOAD_URL}${mobileImagePreview}`}
                            alt="Mobile preview"
                            className="mx-auto h-32 w-auto rounded-lg object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMobileImagePreview('');
                            setMobileImageFile(null);
                            setMobileMediaPreviewType('image');
                            if (editing) setClearMobileMedia(true);
                          }}
                          className="absolute -top-2 -right-2 p-1 bg-red-500 rounded-full text-white hover:bg-red-600"
                          title="Remove mobile media"
                        >
                          <X size={14} />
                        </button>
                        <p className="text-[11px] text-neutral-400 mt-1 flex items-center justify-center gap-1">
                          {mobileMediaPreviewType === 'video' ? <><Film size={12} /> Mobile video — phones only, autoplays muted & loops</> : <><Smartphone size={12} /> Mobile image — phones only</>}
                        </p>
                      </div>
                    ) : (
                      <Smartphone className="mx-auto h-10 w-10 text-neutral-500" />
                    )}
                    <div className="flex text-sm text-neutral-400 justify-center">
                      <label className="relative cursor-pointer rounded-md font-medium text-primary-400 hover:text-primary-300">
                        <span>Upload mobile image or video</span>
                        <input
                          type="file"
                          accept="image/*,video/*"
                          onChange={handleMobileImageChange}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    <p className="text-xs text-neutral-500">Images: PNG, JPG, GIF, WebP up to 10MB · Videos: MP4, WebM up to 50MB</p>
                  </div>
                </div>
              </div>

              {/* Active Toggle */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, isActive: !form.isActive })}
                  className="flex items-center gap-2"
                >
                  {form.isActive ? (
                    <ToggleRight size={24} className="text-green-400" />
                  ) : (
                    <ToggleLeft size={24} className="text-neutral-500" />
                  )}
                  <span className="text-sm text-neutral-300">
                    {form.isActive ? 'Active' : 'Inactive'}
                  </span>
                </button>
              </div>

              {/* Submit */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2 text-sm font-medium text-neutral-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
                >
                  {saving ? 'Saving...' : editing ? 'Update Banner' : 'Create Banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
