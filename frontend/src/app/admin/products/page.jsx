'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import api from '../../../lib/api';
import { usableImages, primaryImageOf, productVariants } from '../../../lib/image';
import { printBarcodeLabel } from '../../../lib/barcode';
import { Plus, Edit3, Trash2, Search, X, Upload, ChevronLeft, ChevronRight, ToggleLeft, ToggleRight, Package, AlertTriangle, Barcode, Printer, CheckSquare, FileText, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import PageHeader from '../../../components/admin/PageHeader';
import SearchInput from '../../../components/admin/SearchInput';
import AdminPagination from '../../../components/admin/AdminPagination';
import { SkeletonRows } from '../../../components/admin/Skeleton';
import EmptyState from '../../../components/admin/EmptyState';
import { useConfirm } from '../../../components/admin/ConfirmDialog';

const initialParam = (key, fallback = '') => {
  if (typeof window === 'undefined') return fallback;
  return new URLSearchParams(window.location.search).get(key) || fallback;
};

const CATEGORIES = ['men', 'women', 'dresses', 'fragrances', 'backpacks', 'new', 'popular', 'sale', 'featured'];
const DRESS_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];

const SUBCATEGORIES = {
  men: ['Wallets', 'Belts', 'Bags', 'Accessories'],
  women: ['Handbags', 'Clutches', 'Wallets', 'Accessories'],
  dresses: ['Casual', 'Party', 'Maxi', 'Kurti', 'Abaya'],
  fragrances: ["Men's", "Women's", 'Unisex'],
  backpacks: ['Laptop', 'Travel', 'Casual'],
};
const UPLOAD_URL = (process.env.NEXT_PUBLIC_API_URL || 'https://savant-backend-kgxl.onrender.com/api').replace(/\/api\/?$/, '');

// A new product always starts with ONE visible colour row (name + swatch +
// qty + picture), so colours are never hidden behind the "+ Add colour"
// button. qty is blank by default = "shares the product Stock above".
// Each colour may also carry its OWN sizes (sizes: [{name, stock, sku}]);
// when any size has a quantity, that colour x size is an independent
// inventory item with its own barcode code.
const blankColorRow = () => ({ name: '', hex: '#000000', imageUrl: '', imageFile: null, imagePreview: '', stock: '', sizes: [] });
const blankSizeRow = () => ({ name: '', size: '', inch: '', type: 'size', stock: '', sku: '' });

// New product starts with as many visible colour rows as the Color Count
// field says (default 3), so the counter and the rows always agree. Blank
// rows are filtered out on submit, so creating a colourless product is safe.
const initialColorRows = (count) => {
  const n = Math.max(1, Math.min(12, parseInt(count, 10) || 1));
  return Array.from({ length: n }, () => blankColorRow());
};

export default function AdminProductsPage() {
  const router = useRouter();
  const confirm = useConfirm();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(() => initialParam('search'));
  const [page, setPage] = useState(() => Math.max(1, parseInt(initialParam('page', '1'), 10) || 1));
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showBulkPrint, setShowBulkPrint] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  // Bulk print state
  const [selectedProducts, setSelectedProducts] = useState({}); // { productId: quantity }
  const [bulkPrintLoading, setBulkPrintLoading] = useState(false);

  // Form state
  const [form, setForm] = useState({
    name: '',
    description: '',
    shortDescription: '',
    price: '',
    originalPrice: '',
    category: 'new',
    subcategory: '',
    sku: '',
    material: 'Premium Leather',
    stock: '10',
    colorCount: '3',
    featured: false,
    isActive: true,
    tags: '',
    sizes: '',
    colors: initialColorRows('3'),
    warranty: '6 Months',
    dimensionHeight: '',
    dimensionWidth: '',
    dimensionDepth: '',
    dimensionUnit: 'inches',
  });
  const [imageFiles, setImageFiles] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);
  // Set true the moment the admin touches the edit form, so the fresh-fetch
  // refresh in openEdit never overwrites in-progress input (see openEdit).
  const editStartedRef = useRef(false);

  useEffect(() => {
    loadProducts();
  }, [page, search]);

  // Keep search/page in the URL (dashboard & global-search deep links).
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    router.replace(`/admin/products${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [search, page, router]);

  // Deep link: /admin/products?edit=<id> (Inventory "Edit" button).
  useEffect(() => {
    const editId = initialParam('edit');
    if (!editId) return;
    api.getProduct(editId)
      .then((product) => { if (product?._id) openEdit(product); })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadProducts = async () => {
    try {
      setLoading(true);
      const params = { page, limit: 12, isActive: null };
      if (search) params.search = search;
      const data = await api.getProducts(params);
      setProducts(data.products);
      setTotalPages(data.pagination.pages);
      setTotal(data.pagination.total);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setForm({
      name: '',
      description: '',
      shortDescription: '',
      price: '',
      originalPrice: '',
      category: 'new',
      subcategory: '',
      sku: '',
      material: 'Premium Leather',
      stock: '10',
      colorCount: '3',
      featured: false,
      isActive: true,
      tags: '',
      sizes: '',
      colors: initialColorRows('3'),
      warranty: '6 Months',
      dimensionHeight: '',
      dimensionWidth: '',
      dimensionDepth: '',
      dimensionUnit: 'inches',
    });
    setImageFiles([]);
    setExistingImages([]);
    setImagePreviews([]);
    setEditing(null);
  };

  const openCreate = () => {
    resetForm();
    setShowModal(true);
  };

  const openEdit = (product) => {
    // Show the modal immediately from the row snapshot, then refresh it with
    // a FRESH copy fetched from the API (the snapshot can be stale, e.g. after
    // another tab / the mobile app changed the product). The refresh ONLY
    // replaces the form if the admin hasn't started editing yet — re-applying
    // over in-progress input (typed colours, picked files) is exactly how a
    // newly added colour row + its photo used to get silently wiped.
    const applyProduct = (p) => {
      setEditing(p);
      setForm({
        name: p.name,
        description: p.description,
        shortDescription: p.shortDescription || '',
        price: p.price.toString(),
        originalPrice: p.originalPrice?.toString() || '',
        category: p.category,
        subcategory: p.subcategory || '',
        sku: p.sku || '',
        material: p.material || 'Premium Leather',
        stock: p.stock.toString(),
        colorCount: (p.colorCount || 3).toString(),
        featured: p.featured || false,
        isActive: p.isActive,
        tags: p.tags?.join(', ') || '',
        sizes: (p.sizes || []).join(', '),
        colors: (p.colors || []).map((c) => (typeof c === 'string'
          ? { name: c, hex: '', imageUrl: '', imageFile: null, imagePreview: '', stock: '', sizes: [] }
          : {
              name: c.name || '',
              hex: c.hex || '',
              imageUrl: c.image || '',
              imageFile: null,
              imagePreview: c.image ? (c.image.startsWith('http') ? c.image : `${UPLOAD_URL}${c.image}`) : '',
              stock: c.stock ?? '',
              sizes: (Array.isArray(c.sizes) ? c.sizes : []).map((s) =>
                typeof s === 'string'
                  ? { name: s, size: '', inch: '', type: 'size', stock: '', sku: '' }
                  : {
                      name: s?.name || '',
                      size: s?.size ?? '',
                      inch: s?.inch ?? '',
                      type: s?.type === 'inch' ? 'inch' : 'size',
                      stock: s?.stock ?? '',
                      sku: s?.sku || '',
                    }
              ),
            })),
        warranty: p.warranty || '6 Months',
        dimensionHeight: p.dimensions?.height || '',
        dimensionWidth: p.dimensions?.width || '',
        dimensionDepth: p.dimensions?.depth || '',
        dimensionUnit: p.dimensions?.unit || 'inches',
      });
      // Drop legacy corrupted entries (e.g. "[" / "]") so they can't be
      // re-saved or shown as broken thumbnails in the edit form.
      const cleanImages = usableImages(p.images);
      setExistingImages(cleanImages);
      setImagePreviews(cleanImages.map(img => img.startsWith('http') ? img : `${UPLOAD_URL}${img}`));
      setImageFiles([]);
      setShowModal(true);
    };

    editStartedRef.current = false;
    applyProduct(product);
    api.getProduct(product._id)
      .then((fresh) => {
        if (fresh?._id && !editStartedRef.current) applyProduct(fresh);
      })
      .catch(() => {});
  };

  const handleImageChange = (e) => {
    touchEdit();
    const files = Array.from(e.target.files);
    setImageFiles(prev => [...prev, ...files]);
    const newPreviews = files.map(f => URL.createObjectURL(f));
    setImagePreviews(prev => [...prev, ...newPreviews]);
  };

  const removeImage = (index) => {
    touchEdit();
    if (index < existingImages.length) {
      setExistingImages(prev => prev.filter((_, i) => i !== index));
    } else {
      const fileIndex = index - existingImages.length;
      setImageFiles(prev => prev.filter((_, i) => i !== fileIndex));
    }
    setImagePreviews(prev => prev.filter((_, i) => i !== index));
  };

  const touchEdit = () => { editStartedRef.current = true; };

  // Keep the visible colour rows in step with the Color Count field: raising
  // the count adds blank rows, lowering it trims only trailing BLANK rows
  // (named rows are never discarded implicitly — use the row's X to remove).
  const handleColorCountChange = (value) => {
    touchEdit();
    setForm((f) => {
      const wanted = Math.max(0, Math.min(12, parseInt(value, 10) || 0));
      let colors = [...(f.colors || [])];
      while (colors.length < wanted) colors.push({ ...blankColorRow(), stock: f.stock ?? '' });
      while (colors.length > wanted) {
        const last = colors[colors.length - 1];
        const isBlank = !last?.name?.trim() && !last?.imageFile && !last?.imageUrl;
        if (!isBlank) break;
        colors.pop();
      }
      return { ...f, colorCount: value, colors };
    });
  };

  const addColorRow = () => {
    touchEdit();
    setForm((f) => ({ ...f, colors: [...(f.colors || []), { ...blankColorRow(), stock: f.stock ?? '' }] }));
  };

  const updateColorRow = (idx, patch) => {
    touchEdit();
    setForm((f) => ({ ...f, colors: (f.colors || []).map((c, i) => (i === idx ? { ...c, ...patch } : c)) }));
  };

  const removeColorRow = (idx) => {
    touchEdit();
    setForm((f) => ({ ...f, colors: (f.colors || []).filter((_, i) => i !== idx) }));
  };

  // Per-colour size rows: [{ name, stock, sku }] under colors[idx].sizes.
  const addSizeRow = (colorIdx) => {
    touchEdit();
    setForm((f) => ({
      ...f,
      colors: (f.colors || []).map((c, i) =>
        i === colorIdx ? { ...c, sizes: [...(c.sizes || []), blankSizeRow()] } : c
      ),
    }));
  };

  const updateSizeRow = (colorIdx, sizeIdx, patch) => {
    touchEdit();
    setForm((f) => ({
      ...f,
      colors: (f.colors || []).map((c, i) =>
        i === colorIdx
          ? { ...c, sizes: (c.sizes || []).map((s, j) => (j === sizeIdx ? { ...s, ...patch } : s)) }
          : c
      ),
    }));
  };

  const removeSizeRow = (colorIdx, sizeIdx) => {
    touchEdit();
    setForm((f) => ({
      ...f,
      colors: (f.colors || []).map((c, i) =>
        i === colorIdx ? { ...c, sizes: (c.sizes || []).filter((_, j) => j !== sizeIdx) } : c
      ),
    }));
  };

  const toggleDressSize = (size) => {
    setForm((current) => {
      const selected = current.sizes.split(',').map((item) => item.trim()).filter(Boolean);
      const next = selected.includes(size)
        ? selected.filter((item) => item !== size)
        : [...selected, size];
      return { ...current, sizes: next.join(', ') };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const formData = new FormData();
      formData.append('name', form.name);
      formData.append('description', form.description);
      formData.append('shortDescription', form.shortDescription);
      formData.append('price', form.price);
      if (form.originalPrice) formData.append('originalPrice', form.originalPrice);
      formData.append('category', form.category);
      if (form.subcategory) formData.append('subcategory', form.subcategory);
      if (form.sku) formData.append('sku', form.sku);
      formData.append('material', form.material);
      if (form.warranty) formData.append('warranty', form.warranty);
      formData.append('stock', form.stock);
      formData.append('colorCount', form.colorCount);
      formData.append('featured', form.featured);
      formData.append('isActive', form.isActive);
      formData.append('tags', form.tags);
      if (form.sizes) formData.append('sizes', form.sizes);
      const dimensions = {};
      if (form.dimensionHeight) dimensions.height = form.dimensionHeight;
      if (form.dimensionWidth) dimensions.width = form.dimensionWidth;
      if (form.dimensionDepth) dimensions.depth = form.dimensionDepth;
      if (Object.keys(dimensions).length > 0) {
        dimensions.unit = form.dimensionUnit;
        formData.append('dimensions', JSON.stringify(dimensions));
      }
      // Colour variants: name + hex, with an optional per-colour picture.
      // Uploaded colour files go in row order; each colour references its
      // file by imageIndex, existing URLs are sent through unchanged.
      const validColors = (form.colors || []).filter((c) => c.name.trim());
      // Per-colour quantities: a typed qty (including 0) is sent so the colour
      // tracks its OWN stock; untouched (empty) means "share the product
      // stock" — shown in the form as the product total.
      // A colour row with a photo but no name is silently dropped by the
      // filter above (and by the API) — warn instead of losing the upload.
      const unnamedWithPhoto = (form.colors || []).filter((c) => !c.name.trim() && (c.imageFile || c.imageUrl));
      if (unnamedWithPhoto.length > 0) {
        toast.error('Please add a colour name for the colour(s) with a picture — unnamed colours are not saved');
        setSaving(false);
        return;
      }
      let colorFileIndex = 0;
      const colorsPayload = validColors.map((c) => {
        const entry = { name: c.name.trim(), hex: c.hex || '' };
        if (c.imageFile) entry.imageIndex = colorFileIndex++;
        else if (c.imageUrl) entry.image = c.imageUrl;
        if (c.stock !== undefined && c.stock !== null && c.stock !== '') {
          const own = Number(c.stock);
          if (Number.isFinite(own) && own >= 0) entry.stock = Math.floor(own);
        }
        // Per-colour size/inch variants: choose by Size (XL), by Inch (15"),
        // or both (XL · 15"). Each becomes its own inventory item with its
        // own qty + barcode code for THIS colour only.
        const normInch = (v) => {
          if (v === undefined || v === null || v === '') return '';
          const n = Number(String(v).replace(/[^0-9.]/g, ''));
          return Number.isFinite(n) && String(v).trim() !== '' ? String(n) : '';
        };
        const sizesPayload = (c.sizes || [])
          .map((s) => {
            const sizeName = String(s.size ?? '').trim();
            const inchVal = normInch(s.inch);
            const label = sizeName && inchVal
              ? `${sizeName} · ${inchVal}"`
              : sizeName || (inchVal ? `${inchVal}"` : '') || String(s.name || '').trim();
            if (!label) return null;
            const sizeEntry = { name: label, type: s.type === 'inch' ? 'inch' : 'size' };
            if (sizeName) sizeEntry.size = sizeName;
            if (inchVal) sizeEntry.inch = inchVal;
            if (s.stock !== undefined && s.stock !== null && s.stock !== '') {
              const own = Number(s.stock);
              if (Number.isFinite(own) && own >= 0) sizeEntry.stock = Math.floor(own);
            }
            if (String(s.sku || '').trim()) sizeEntry.sku = String(s.sku).trim();
            return sizeEntry;
          })
          .filter(Boolean);
        if (sizesPayload.length) entry.sizes = sizesPayload;
        return entry;
      });
      formData.append('colors', JSON.stringify(colorsPayload));
      validColors.filter((c) => c.imageFile).forEach((c) => formData.append('colorImages', c.imageFile));

      formData.append('existingImages', JSON.stringify(existingImages));
      imageFiles.forEach(f => formData.append('images', f));

      if (editing) {
        await api.updateProduct(editing._id, formData);
        toast.success('Product updated successfully');
      } else {
        await api.createProduct(formData);
        toast.success('Product created successfully');
      }

      setShowModal(false);
      resetForm();
      loadProducts();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);

  const importTemplate = () => {
    const sample = [
      {
        name: 'Classic Tote Bag',
        description: 'Timeless tote design perfect for work and weekend.',
        shortDescription: 'Timeless tote for work and weekend',
        price: 220,
        originalPrice: 280,
        category: 'women',
        subcategory: 'Handbags',
        material: 'Vegetable-Tanned Leather',
        stock: 15,
        colorCount: 3,
        featured: true,
        isActive: true,
        tags: 'tote, classic, work',
      },
    ];
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'products-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const parseImportFile = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const text = reader.result;
          if (file.name.endsWith('.csv')) {
            resolve(parseCSV(text));
          } else {
            const data = JSON.parse(text);
            resolve(Array.isArray(data) ? data : data.products);
          }
        } catch (e) {
          reject(e);
        }
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  };

  const parseCSV = (csv) => {
    const lines = csv.trim().split('\n');
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.trim());
    const boolFields = ['featured', 'isActive'];
    return lines.slice(1).map((line) => {
      const cells = line.split(',');
      const obj = {};
      headers.forEach((h, i) => {
        let v = (cells[i] || '').trim();
        if (boolFields.includes(h)) v = v.toLowerCase() === 'true' || v === '1';
        else if (!isNaN(v) && v !== '') v = Number(v);
        obj[h] = v;
      });
      return obj;
    });
  };

  const handleImport = async () => {
    if (!importFile) {
      toast.error('Choose a JSON or CSV file first');
      return;
    }
    setImporting(true);
    try {
      const products = await parseImportFile(importFile);
      if (!products || products.length === 0) {
        toast.error('No products found in file');
        return;
      }
      const result = await api.bulkCreateProducts(products);
      toast.success(
        `Imported ${result.created} product(s)` +
          (result.skipped ? `, skipped ${result.skipped} duplicate(s)` : '') +
          (result.errors ? `, ${result.errors} error(s)` : '')
      );
      setShowImport(false);
      setImportFile(null);
      loadProducts();
    } catch (error) {
      toast.error(error.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const openDuplicate = (product) => {
    openEdit(product);
    setEditing(null);
    setForm((f) => ({ ...f, sku: '', name: `${f.name} (Copy)` }));
    toast('Duplicating — review and save as a new product');
  };

  const handleDelete = async (product) => {
    const ok = await confirm({
      title: `Delete “${product.name}”?`,
      message: 'This permanently deletes the product from the store. This cannot be undone.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteProduct(product._id);
      toast.success('Product deleted');
      loadProducts();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const selectedIds = Object.keys(selectedProducts);

  const handleBulkToggle = async (isActive) => {
    if (selectedIds.length === 0) return;
    try {
      const result = await api.bulkToggleProducts(selectedIds, isActive);
      toast.success(`${result.modified} product(s) ${isActive ? 'activated' : 'deactivated'}`);
      setSelectedProducts({});
      loadProducts();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const ok = await confirm({
      title: `Delete ${selectedIds.length} product(s)?`,
      message: 'This permanently deletes the selected products. This cannot be undone.',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      const result = await api.bulkDeleteProducts(selectedIds);
      toast.success(`${result.deleted} product(s) deleted`);
      setSelectedProducts({});
      loadProducts();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleToggleStatus = async (product) => {
    try {
      const isActive = !product.isActive;
      await api.toggleProductStatus(product._id, { isActive });
      toast.success(`Product is now ${isActive ? 'live' : 'hidden'}`);
      loadProducts();
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handlePrintBarcode = (product) => {
    if (!printBarcodeLabel(product)) {
      toast.error('Allow pop-ups to print a barcode label');
    }
  };

  const toggleProductSelection = (productId) => {
    setSelectedProducts(prev => {
      const next = { ...prev };
      if (next[productId]) {
        delete next[productId];
      } else {
        next[productId] = 1;
      }
      return next;
    });
  };

  const updateProductQuantity = (productId, quantity) => {
    const qty = Math.max(1, Math.min(parseInt(quantity) || 1, 100));
    setSelectedProducts(prev => ({ ...prev, [productId]: qty }));
  };

  const selectAllProducts = () => {
    const allSelected = Object.keys(selectedProducts).length === products.length;
    if (allSelected) {
      setSelectedProducts({});
    } else {
      const next = {};
      products.forEach(p => { next[p._id] = 1; });
      setSelectedProducts(next);
    }
  };

  const handleBulkPrint = async () => {
    // One label set per selected variant: a product with colour x size
    // variants prints one unique barcode per variant; a product without
    // variants prints its single product barcode (legacy behaviour).
    const items = [];
    Object.entries(selectedProducts).forEach(([id, quantity]) => {
      const product = products.find(p => p._id === id);
      if (!product) return;
      const variants = productVariants(product).filter((v) => v.color && v.size);
      if (variants.length > 0) {
        variants.forEach((v) => items.push({ id, sku: product.sku, name: product.name, price: product.price, quantity, color: v.color, size: v.size }));
      } else {
        items.push({ id, sku: product.sku, name: product.name, price: product.price, quantity });
      }
    });

    if (items.length === 0) {
      toast.error('No products selected');
      return;
    }

    setBulkPrintLoading(true);
    try {
      await api.printBulkBarcodes(items);
      // The sheet auto-opens the print dialog once loaded (see its inline script).
      setShowBulkPrint(false);
      setSelectedProducts({});
      toast.success('Bulk barcodes generated');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBulkPrintLoading(false);
    }
  };

  const getCategoryBadge = (cat) => {
    const styles = {
      men: 'bg-indigo-500/20 text-indigo-400',
      women: 'bg-pink-500/20 text-pink-400',
      dresses: 'bg-rose-500/20 text-rose-400',
      fragrances: 'bg-amber-500/20 text-amber-400',
      backpacks: 'bg-teal-500/20 text-teal-400',
      new: 'bg-green-500/20 text-green-400',
      popular: 'bg-blue-500/20 text-blue-400',
      sale: 'bg-red-500/20 text-red-400',
      featured: 'bg-purple-500/20 text-purple-400',
    };
    return styles[cat] || 'bg-neutral-500/20 text-neutral-400';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        subtitle={`${total} total products`}
        actions={(
          <>
          <div className="flex items-center gap-3">
          <button
            onClick={() => setShowBulkPrint(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white font-medium rounded-xl transition-colors"
          >
            <Printer className="w-5 h-5" />
            Bulk Print Barcodes
            {Object.keys(selectedProducts).length > 0 && (
              <span className="ml-2 px-2 py-0.5 bg-primary-500 text-white text-xs rounded-full">
                {Object.keys(selectedProducts).length}
              </span>
            )}
          </button>
          <button
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white font-medium rounded-xl transition-colors"
          >
            <Upload className="w-5 h-5" />
            Bulk Import
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#7B1E3B] hover:bg-[#651828] text-white font-medium rounded-xl transition-all shadow-md"
          >
            <Plus className="w-5 h-5" />
            Add Product
          </button>
          </div>
          </>
        )}
      />

      {/* Search */}
      <SearchInput
        placeholder="Search products..."
        value={search}
        onChange={(v) => { setSearch(v); setPage(1); }}
      />

      {/* Bulk actions bar (selection also drives barcode printing) */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-primary-500/10 border border-primary-500/30 rounded-2xl px-5 py-3.5">
          <p className="text-sm font-semibold text-white mr-1">{selectedIds.length} selected</p>
          <button type="button" onClick={() => setShowBulkPrint(true)} className="px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold rounded-lg transition-colors">
            Print barcodes
          </button>
          <button type="button" onClick={() => handleBulkToggle(true)} className="px-3.5 py-2 bg-green-600 hover:bg-green-500 text-white text-xs font-bold rounded-lg transition-colors">
            Activate
          </button>
          <button type="button" onClick={() => handleBulkToggle(false)} className="px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold rounded-lg transition-colors">
            Deactivate
          </button>
          <button type="button" onClick={handleBulkDelete} className="px-3.5 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg transition-colors">
            Delete
          </button>
          <button type="button" onClick={() => setSelectedProducts({})} className="px-3.5 py-2 text-neutral-300 hover:text-white text-xs font-medium transition-colors">
            Clear
          </button>
        </div>
      )}

      {/* Products Table */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="text-center px-4 py-4 text-sm font-medium text-neutral-400 w-12">
                  <input
                    type="checkbox"
                    checked={Object.keys(selectedProducts).length === products.length && products.length > 0}
                    onChange={selectAllProducts}
                    className="w-4 h-4 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500 cursor-pointer"
                  />
                </th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Product</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">SKU</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Category</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Price</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Sizes</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Stock</th>
                <th className="text-left px-6 py-4 text-sm font-medium text-neutral-400">Status</th>
                <th className="text-right px-6 py-4 text-sm font-medium text-neutral-400">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-6">
                    <SkeletonRows rows={6} />
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <EmptyState
                      icon={Package}
                      title="No products found"
                      message="Try a different search, or add your first product."
                      action={(
                        <button type="button" onClick={openCreate} className="px-4 py-2 bg-[#7B1E3B] hover:bg-[#651828] text-white text-sm font-bold rounded-lg transition-colors">
                          Add product
                        </button>
                      )}
                    />
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product._id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                    <td className="text-center px-4 py-4">
                      <input
                        type="checkbox"
                        checked={!!selectedProducts[product._id]}
                        onChange={() => toggleProductSelection(product._id)}
                        className="w-4 h-4 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500 cursor-pointer"
                      />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-neutral-800 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {primaryImageOf(product) ? (
                            <img src={primaryImageOf(product).startsWith('http') ? primaryImageOf(product) : `${(process.env.NEXT_PUBLIC_API_URL || 'https://api.savant.com/api').replace('/api', '')}${primaryImageOf(product)}`} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-lg font-bold text-neutral-500">{product.name?.charAt(0) || 'R'}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-white font-medium truncate">{product.name}</p>
                          <p className="text-neutral-500 text-sm truncate">{product.material}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-neutral-300 font-mono text-sm">{product.sku || '—'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium w-fit ${getCategoryBadge(product.category)}`}>
                          {product.category}
                        </span>
                        {product.subcategory && (
                          <span className="text-neutral-500 text-xs">{product.subcategory}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-white font-medium">৳{product.price}</p>
                        {product.originalPrice && (
                          <p className="text-neutral-500 text-sm line-through">৳{product.originalPrice}</p>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        {product.sizes && product.sizes.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {product.sizes.slice(0, 4).map((size, i) => (
                              <span key={i} className="inline-flex px-2 py-0.5 rounded-md text-xs font-medium bg-neutral-800 text-neutral-300 border border-neutral-700">
                                {size}
                              </span>
                            ))}
                            {product.sizes.length > 4 && (
                              <span className="text-xs text-neutral-500">+{product.sizes.length - 4}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-neutral-600 text-sm">—</span>
                        )}
                        {product.dimensions && (product.dimensions.height || product.dimensions.width) && (
                          <span className="text-xs text-neutral-500">
                            {[product.dimensions.height, product.dimensions.width, product.dimensions.depth].filter(Boolean).join(' × ')} {product.dimensions.unit || 'in'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span className={`font-medium ${product.stock <= 5 ? 'text-red-400' : product.stock <= 10 ? 'text-yellow-400' : 'text-white'}`}>
                          {product.stock}
                        </span>
                        {product.stock <= 0 ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/20 text-red-400">Out</span>
                        ) : product.stock <= 10 ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-yellow-500/20 text-yellow-400">Low</span>
                        ) : null}
                        {product.stock <= 5 && <AlertTriangle className="w-4 h-4 text-red-400" />}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <button onClick={() => handleToggleStatus(product)} className="text-neutral-400 hover:text-white transition-colors">
                        {product.isActive ? (
                          <ToggleRight className="w-8 h-8 text-green-400" />
                        ) : (
                          <ToggleLeft className="w-8 h-8 text-neutral-600" />
                        )}
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handlePrintBarcode(product)}
                          className="p-2 text-neutral-400 hover:text-blue-400 hover:bg-neutral-800 rounded-lg transition-colors"
                          title="Print barcode label"
                        >
                          <Barcode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDuplicate(product)}
                          className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                          title="Duplicate product"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(product)}
                          className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                          title="Edit product"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(product)}
                          className="p-2 text-neutral-400 hover:text-red-400 hover:bg-neutral-800 rounded-lg transition-colors"
                          title="Delete product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-6 pb-5">
          <AdminPagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowModal(false)} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 bg-neutral-900 border-b border-neutral-800 px-6 py-4 flex items-center justify-between z-10">
              <h2 className="text-xl font-bold text-white">
                {editing ? 'Edit Product' : 'Create Product'}
              </h2>
              <button onClick={() => setShowModal(false)} className="text-neutral-400 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSubmit} onInput={touchEdit} onChange={touchEdit} className="p-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Left Column */}
                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-2">Product Name *</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))}
                      required
                      className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-2">Description *</label>
                    <textarea
                      value={form.description}
                      onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))}
                      required
                      rows={4}
                      className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-2">Short Description</label>
                    <input
                      type="text"
                      value={form.shortDescription}
                      onChange={(e) => setForm(f => ({ ...f, shortDescription: e.target.value }))}
                      className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                       <label className="block text-sm font-medium text-neutral-300 mb-2">Price (৳) *</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.price}
                        onChange={(e) => setForm(f => ({ ...f, price: e.target.value }))}
                        required
                        className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                       <label className="block text-sm font-medium text-neutral-300 mb-2">Original Price (৳)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.originalPrice}
                        onChange={(e) => setForm(f => ({ ...f, originalPrice: e.target.value }))}
                        className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-neutral-300 mb-2">Category *</label>
                      <select
                        value={form.category}
                        onChange={(e) => setForm(f => ({ ...f, category: e.target.value, subcategory: '' }))}
                        className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      >
                        {CATEGORIES.map(cat => (
                          <option key={cat} value={cat}>{cat.charAt(0).toUpperCase() + cat.slice(1)}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-300 mb-2">Subcategory</label>
                      <select
                        value={form.subcategory}
                        onChange={(e) => setForm(f => ({ ...f, subcategory: e.target.value }))}
                        className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        disabled={!SUBCATEGORIES[form.category]}
                      >
                        <option value="">None</option>
                        {(SUBCATEGORIES[form.category] || []).map(sub => (
                          <option key={sub} value={sub}>{sub}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-neutral-300 mb-2">SKU (Product ID)</label>
                      <div className="relative">
                        <input
                          type="text"
                          value={form.sku}
                          onChange={(e) => setForm(f => ({ ...f, sku: e.target.value }))}
                          placeholder="Auto-generated on create"
                          className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                        />
                        {!editing && (
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-neutral-500">Auto</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-300 mb-2">Material</label>
                      <input
                        type="text"
                        value={form.material}
                        onChange={(e) => setForm(f => ({ ...f, material: e.target.value }))}
                        className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-300 mb-2">Warranty Period</label>
                      <input
                        type="text"
                        value={form.warranty}
                        onChange={(e) => setForm(f => ({ ...f, warranty: e.target.value }))}
                        placeholder="e.g. 6 Months, 1 Year, 2 Years"
                        className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-neutral-300 mb-2">Stock * <span className="text-neutral-500 font-normal">(shared total — or set qty per colour below)</span></label>
                      <input
                        type="number"
                        value={form.stock}
                        onChange={(e) => setForm(f => ({ ...f, stock: e.target.value }))}
                        required
                        className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-300 mb-2">Color Count</label>
                      <input
                        type="number"
                        value={form.colorCount}
                        onChange={(e) => handleColorCountChange(e.target.value)}
                        className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-2">Tags (comma separated)</label>
                    <input
                      type="text"
                      value={form.tags}
                      onChange={(e) => setForm(f => ({ ...f, tags: e.target.value }))}
                      placeholder="leather, bag, luxury"
                      className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                  </div>

                  {/* Sizes */}
                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-2">
                      Available Sizes
                      <span className="text-neutral-500 font-normal ml-1">(comma separated)</span>
                    </label>
                    <input
                      type="text"
                      value={form.sizes}
                      onChange={(e) => setForm(f => ({ ...f, sizes: e.target.value }))}
                      placeholder='e.g. S, M, L, XL or 32&quot;, 34&quot;, 36&quot;, 38&quot;'
                      className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                    />
                    <p className="text-xs text-neutral-500 mt-1">For belts: 32&quot;, 34&quot;, 36&quot; · For bags: S, M, L</p>
                    {form.category === 'dresses' && (
                      <div className="mt-3">
                        <p className="text-xs font-medium text-neutral-300 mb-2">Dress sizes</p>
                        <div className="flex flex-wrap gap-2">
                          {DRESS_SIZES.map((size) => {
                            const selected = form.sizes.split(',').map((item) => item.trim()).includes(size);
                            return (
                              <button
                                key={size}
                                type="button"
                                onClick={() => toggleDressSize(size)}
                                className={`min-w-10 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${selected ? 'border-primary-500 bg-primary-500 text-white' : 'border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-500'}`}
                              >
                                {size}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Colours */}
                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-2">
                      Colour Variants
                      <span className="text-neutral-500 font-normal ml-1">(each colour: own picture + own quantity)</span>
                    </label>
                    <div className="space-y-2.5">
                      {(form.colors || []).map((col, idx) => {
                        // Preview URL is stored on the row when the file is picked
                        // (never created during render — that leaked a new blob
                        // URL on every re-render and could lose the association).
                        const preview = col.imagePreview
                          ? col.imagePreview
                          : col.imageUrl ? (col.imageUrl.startsWith('http') ? col.imageUrl : `${UPLOAD_URL}${col.imageUrl}`) : null;
                        const sizeLabel = (s) => {
                          const sz = String(s?.size ?? '').trim();
                          const inchRaw = String(s?.inch ?? '').replace(/[^0-9.]/g, '');
                          const inchVal = inchRaw !== '' && Number.isFinite(Number(inchRaw)) ? String(Number(inchRaw)) : '';
                          if (sz && inchVal) return `${sz} · ${inchVal}"`;
                          if (sz) return sz;
                          if (inchVal) return `${inchVal}"`;
                          return String(s?.name || '').trim();
                        };
                        const sizedRows = (col.sizes || []).filter((s) => sizeLabel(s));
                        const sizeQtySum = sizedRows.reduce((acc, s) => {
                          const n = Number(s.stock);
                          return acc + (s.stock !== '' && s.stock != null && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
                        }, 0);
                        const codePart = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 16);
                        return (
                          <div key={idx} className="p-2.5 rounded-xl bg-neutral-800/60 border border-neutral-700/60">
                            <div className="flex items-center gap-2.5">
                            <input
                              type="color"
                              value={col.hex || '#000000'}
                              onChange={(e) => updateColorRow(idx, { hex: e.target.value })}
                              className="w-10 h-10 rounded-lg bg-transparent cursor-pointer flex-shrink-0"
                              title="Swatch colour"
                            />
                            <input
                              type="text"
                              value={col.name}
                              onChange={(e) => updateColorRow(idx, { name: e.target.value })}
                              placeholder="Colour name (e.g. Tan Brown)"
                              className="flex-1 min-w-0 px-3 py-2.5 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
                            />
                            <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={col.stock ?? ''}
                                onChange={(e) => updateColorRow(idx, { stock: e.target.value })}
                                placeholder="Qty"
                                title="Quantity for this colour only (leave empty to share the product stock above, or use per-size quantities below)"
                                disabled={sizedRows.length > 0}
                                className="w-16 px-2 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm text-center placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:opacity-40"
                              />
                              <span className="text-[9px] uppercase tracking-wide text-neutral-500">qty</span>
                            </div>
                            <label className="flex-shrink-0 w-10 h-10 rounded-lg border border-neutral-700 overflow-hidden cursor-pointer hover:border-primary-500 transition-colors flex items-center justify-center bg-neutral-900" title="Upload picture for this colour">
                              {preview ? (
                                <img src={preview} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <Upload className="w-4 h-4 text-neutral-500" />
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) updateColorRow(idx, { imageFile: f, imageUrl: '', imagePreview: URL.createObjectURL(f) });
                                }}
                              />
                            </label>
                            <button type="button" onClick={() => removeColorRow(idx)} className="p-2 text-neutral-400 hover:text-red-400 flex-shrink-0" title="Remove colour">
                              <X className="w-4 h-4" />
                            </button>
                            </div>
                            {/* Per-colour sizes: each is its own inventory item */}
                            <div className="mt-2.5 pl-1">
                              {(col.sizes || []).map((sz, sIdx) => (
                                <div key={sIdx} className="flex items-center gap-2 mb-1.5 flex-wrap">
                                  <div className="flex rounded-lg border border-neutral-700 overflow-hidden flex-shrink-0" title="Choose by Size or by Inch for this variant">
                                    {['size', 'inch'].map((t) => (
                                      <button
                                        key={t}
                                        type="button"
                                        onClick={() => updateSizeRow(idx, sIdx, { type: t })}
                                        className={`px-2.5 py-2 text-[11px] font-bold uppercase tracking-wide transition-colors ${(sz.type === 'inch' ? 'inch' : 'size') === t ? 'bg-primary-600 text-white' : 'bg-neutral-900 text-neutral-400 hover:text-white'}`}
                                      >
                                        {t}
                                      </button>
                                    ))}
                                  </div>
                                  <input
                                    type="text"
                                    value={sz.size ?? ''}
                                    onChange={(e) => updateSizeRow(idx, sIdx, { size: e.target.value })}
                                    placeholder='Size (e.g. XL)'
                                    title="Size name for this colour (used when Type = Size; also pairs with Inch)"
                                    className="w-24 px-2.5 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
                                  />
                                  <div className="relative flex-shrink-0">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={sz.inch ?? ''}
                                      onChange={(e) => updateSizeRow(idx, sIdx, { inch: e.target.value })}
                                      placeholder='Inch (15)'
                                      title='Inch for this colour (e.g. 15 = 15")'
                                      className="w-24 px-2.5 py-2 pr-6 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
                                    />
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-500 text-xs pointer-events-none">&quot;</span>
                                  </div>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={sz.stock ?? ''}
                                    onChange={(e) => updateSizeRow(idx, sIdx, { stock: e.target.value })}
                                    placeholder="Qty"
                                    title="Quantity (pieces) for this colour + size/inch"
                                    className="w-16 px-2 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm text-center placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
                                  />
                                  <input
                                    type="text"
                                    value={sz.sku || ''}
                                    onChange={(e) => updateSizeRow(idx, sIdx, { sku: e.target.value })}
                                    placeholder={form.sku && col.name && sizeLabel(sz) ? [codePart(form.sku), codePart(col.name), codePart(sizeLabel(sz))].filter(Boolean).join('-') : 'Barcode / SKU (auto)'}
                                    title="Unique barcode for this colour + variant (leave blank = auto-generated)"
                                    className="flex-1 min-w-[140px] px-2.5 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-xs font-mono placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
                                  />
                                  <button type="button" onClick={() => removeSizeRow(idx, sIdx)} className="p-1.5 text-neutral-500 hover:text-red-400 flex-shrink-0" title="Remove size">
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                              <div className="flex items-center gap-3 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => addSizeRow(idx)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-neutral-600 text-neutral-400 text-[11px] font-medium hover:border-primary-500 hover:text-white transition-colors"
                                >
                                  <Plus className="w-3 h-3" /> Add size for this colour
                                </button>
                                {sizedRows.length > 0 && (
                                  <span className="text-[11px] text-neutral-500">
                                    Colour total = <span className="text-neutral-300 font-semibold">{sizeQtySum} pcs</span> (sum of sizes) · e.g. Black: XL·15&quot; ×10, L·14&quot; ×10, M·12&quot; ×12
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={addColorRow}
                      className="mt-2.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-dashed border-neutral-600 text-neutral-300 text-xs font-medium hover:border-primary-500 hover:text-white transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add another colour
                    </button>
                    {(form.colors || []).length === 0 && (
                      <p className="text-xs text-neutral-500 mt-2">No colours yet — type a colour name above/add one here (optional).</p>
                    )}
                    <p className="text-xs text-neutral-500 mt-1.5">Each colour can have its OWN variants — pick Size or Inch for each row (or fill both to pair them, e.g. XL · 15&quot;) and give it a quantity: that colour × size/inch becomes its own inventory item with its own barcode. Example — Black, total 32 pcs: XL · 15&quot; ×10 + L · 14&quot; ×10 + M · 12&quot; ×12. Or type a number in the colour qty box to track the whole colour. Leave both empty to share the product Stock above.</p>
                  </div>

                  {/* Dimensions */}
                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-2">
                      Product Dimensions
                      <span className="text-neutral-500 font-normal ml-1">(H × W × D)</span>
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      <div>
                        <input
                          type="text"
                          value={form.dimensionHeight}
                          onChange={(e) => setForm(f => ({ ...f, dimensionHeight: e.target.value }))}
                          placeholder="Height"
                          className="w-full px-3 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          value={form.dimensionWidth}
                          onChange={(e) => setForm(f => ({ ...f, dimensionWidth: e.target.value }))}
                          placeholder="Width"
                          className="w-full px-3 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          value={form.dimensionDepth}
                          onChange={(e) => setForm(f => ({ ...f, dimensionDepth: e.target.value }))}
                          placeholder="Depth"
                          className="w-full px-3 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
                        />
                      </div>
                      <div>
                        <select
                          value={form.dimensionUnit}
                          onChange={(e) => setForm(f => ({ ...f, dimensionUnit: e.target.value }))}
                          className="w-full px-3 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm"
                        >
                          <option value="inches">in</option>
                          <option value="cm">cm</option>
                          <option value="mm">mm</option>
                        </select>
                      </div>
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">Bag: Height × Width × Depth · Tote: 14 × 16 × 6 inches</p>
                  </div>

                  <div className="flex flex-wrap gap-6">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.featured}
                        onChange={(e) => setForm(f => ({ ...f, featured: e.target.checked }))}
                        className="w-5 h-5 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500"
                      />
                      <span className="text-neutral-300">Featured</span>
                    </label>
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.isActive}
                        onChange={(e) => setForm(f => ({ ...f, isActive: e.target.checked }))}
                        className="w-5 h-5 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500"
                      />
                      <span className="text-neutral-300">Live on website</span>
                    </label>
                  </div>
                </div>

                {/* Right Column - Images */}
                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-2">Product Images</label>
                    <div className="grid grid-cols-3 gap-3">
                      {imagePreviews.map((src, index) => (
                        <div key={index} className="relative group aspect-square rounded-xl overflow-hidden bg-neutral-800">
                          <img src={src} alt="" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeImage(index)}
                            className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <label className="aspect-square rounded-xl border-2 border-dashed border-neutral-700 flex flex-col items-center justify-center cursor-pointer hover:border-primary-500 hover:bg-neutral-800/50 transition-colors">
                        <Upload className="w-6 h-6 text-neutral-500 mb-1" />
                        <span className="text-xs text-neutral-500">Upload</span>
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          onChange={handleImageChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <p className="text-xs text-neutral-500 mt-2">PNG, JPG, WEBP up to 5MB. Max 5 images.</p>
                  </div>
                </div>
              </div>

              {/* Submit */}
              <div className="flex items-center justify-end gap-3 mt-8 pt-6 border-t border-neutral-800">
                {editing && (
                  <button
                    type="button"
                    onClick={() => handlePrintBarcode(editing)}
                    className="px-6 py-2.5 bg-blue-500 hover:bg-blue-600 text-white font-medium rounded-xl transition-colors flex items-center gap-2"
                  >
                    <Printer className="w-4 h-4" />
                    Print Barcode
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-6 py-2.5 text-neutral-400 hover:text-white font-medium rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editing ? 'Update Product' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowImport(false)} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-white">Bulk Import Products</h2>
              <button onClick={() => setShowImport(false)} className="text-neutral-400 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            <p className="text-sm text-neutral-400 mb-4">
              Upload a <span className="text-neutral-200">.json</span> or <span className="text-neutral-200">.csv</span> file.
              Each row needs at least a <span className="text-neutral-200">name</span> and <span className="text-neutral-200">price</span>.
              Duplicate names (by slug) are skipped.
            </p>

            <label className="block text-sm font-medium text-neutral-300 mb-2">File</label>
            <input
              type="file"
              accept=".json,.csv"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-primary-500 file:text-white file:cursor-pointer"
            />

            <button
              onClick={importTemplate}
              className="mt-3 text-sm text-primary-400 hover:text-primary-300 underline"
            >
              Download JSON template
            </button>

            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="px-6 py-2.5 text-neutral-400 hover:text-white font-medium rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={importing}
                className="px-6 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors disabled:opacity-50"
              >
                {importing ? 'Importing...' : 'Import Products'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Print Barcodes Modal */}
      {showBulkPrint && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => { setShowBulkPrint(false); setSelectedProducts({}); }} />
          <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-2xl p-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-white">Bulk Print Barcodes</h2>
              <button onClick={() => { setShowBulkPrint(false); setSelectedProducts({}); }} className="text-neutral-400 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            <p className="text-sm text-neutral-400 mb-4">
              Tick the products on this page and set how many barcodes to print for each (with price). 48 barcodes per A4 page (12 rows × 4 columns).
            </p>

            <div className="space-y-3 max-h-96 overflow-y-auto">
              {products.map((product) => {
                const selected = !!selectedProducts[product._id];
                return (
                  <div key={product._id} className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${selected ? 'bg-neutral-800 border-primary-500/60' : 'bg-neutral-800/50 border-neutral-700'}`}>
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleProductSelection(product._id)}
                        className="w-4 h-4 rounded border-neutral-600 bg-neutral-800 text-primary-500 focus:ring-primary-500 cursor-pointer flex-shrink-0"
                      />
                      <div className="w-10 h-10 bg-neutral-700 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {primaryImageOf(product) ? (
                          <img src={primaryImageOf(product).startsWith('http') ? primaryImageOf(product) : `${(process.env.NEXT_PUBLIC_API_URL || 'https://api.savant.com/api').replace('/api', '')}${primaryImageOf(product)}`} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-sm font-bold text-neutral-500">{product.name?.charAt(0) || 'R'}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-white font-medium truncate">{product.name}</p>
                        <p className="text-neutral-500 text-xs font-mono">{product.sku || '—'} · ৳{Number(product.price || 0).toLocaleString('en-BD')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <label className="text-neutral-300 text-sm w-20">Quantity:</label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        disabled={!selected}
                        value={selectedProducts[product._id] || 1}
                        onChange={(e) => updateProductQuantity(product._id, e.target.value)}
                        className="w-20 px-3 py-2 bg-neutral-700 border border-neutral-600 rounded-lg text-white text-center focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-40"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {products.length === 0 && (
              <div className="text-center py-8 text-neutral-500">
                <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>No products on this page — add a product first, then print its barcode here.</p>
              </div>
            )}

            <div className="flex items-center justify-between mt-6 pt-4 border-t border-neutral-800">
              <div className="text-sm text-neutral-400">
                {Object.keys(selectedProducts).length} product(s) selected, {Object.values(selectedProducts).reduce((a, b) => a + b, 0)} total barcode(s)
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => { setShowBulkPrint(false); setSelectedProducts({}); }}
                  className="px-6 py-2.5 text-neutral-400 hover:text-white font-medium rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleBulkPrint}
                  disabled={bulkPrintLoading || Object.keys(selectedProducts).length === 0}
                  className="px-6 py-2.5 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors disabled:opacity-50"
                >
                  {bulkPrintLoading ? 'Generating...' : 'Generate & Print'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
