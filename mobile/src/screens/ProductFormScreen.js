import React, { useState } from 'react';
import {
  View, Text, TextInput, ScrollView, StyleSheet, TouchableOpacity,
  Switch, Image, Alert, ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api, CATEGORIES } from '../api';

const inputStyle = {
  backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d',
  borderRadius: 12, color: '#fff', paddingHorizontal: 14, paddingVertical: 12, fontSize: 15,
};

export default function ProductFormScreen({ navigation, route }) {
  const product = route.params?.product || null;
  const editing = !!product;

  const [name, setName] = useState(product?.name || '');
  const [price, setPrice] = useState(product?.price != null ? String(product.price) : '');
  const [originalPrice, setOriginalPrice] = useState(product?.originalPrice ? String(product.originalPrice) : '');
  const [category, setCategory] = useState(product?.category || 'women');
  const [subcategory, setSubcategory] = useState(product?.subcategory || '');
  const [stock, setStock] = useState(product?.stock != null ? String(product.stock) : '10');
  const [material, setMaterial] = useState(product?.material || '');
  const [warranty, setWarranty] = useState(product?.warranty || '');
  const [description, setDescription] = useState(product?.description || '');
  const [isActive, setIsActive] = useState(product ? !!product.isActive : true);
  const [featured, setFeatured] = useState(!!product?.featured);
  const [pickedImages, setPickedImages] = useState([]);
  const [saving, setSaving] = useState(false);
  // Colours with per-colour sizes: [{name, stock, sizes:[{name,stock,sku}]}].
  // Seeded from the product so editing never drops existing variants.
  const [colorRows, setColorRows] = useState(() =>
    (product?.colors || []).map((c) =>
      typeof c === 'string'
        ? { name: c, stock: '', sizes: [] }
        : {
            name: c?.name || '',
            stock: c?.stock ?? '',
            sizes: (Array.isArray(c?.sizes) ? c.sizes : []).map((s) =>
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
          }
    )
  );
  const updateColorRow = (idx, patch) =>
    setColorRows((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  const addColorRow = () => setColorRows((prev) => [...prev, { name: '', stock: '', sizes: [] }]);
  const removeColorRow = (idx) => setColorRows((prev) => prev.filter((_, i) => i !== idx));
  const addSizeRow = (colorIdx) =>
    setColorRows((prev) =>
      prev.map((c, i) => (i === colorIdx ? { ...c, sizes: [...(c.sizes || []), { name: '', size: '', inch: '', type: 'size', stock: '', sku: '' }] } : c))
    );
  const updateSizeRow = (colorIdx, sizeIdx, patch) =>
    setColorRows((prev) =>
      prev.map((c, i) =>
        i === colorIdx
          ? { ...c, sizes: (c.sizes || []).map((s, j) => (j === sizeIdx ? { ...s, ...patch } : s)) }
          : c
      )
    );
  const removeSizeRow = (colorIdx, sizeIdx) =>
    setColorRows((prev) =>
      prev.map((c, i) => (i === colorIdx ? { ...c, sizes: (c.sizes || []).filter((_, j) => j !== sizeIdx) } : c))
    );

  const pickImages = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos permission', 'Allow photo access so you can add product pictures.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 5,
      quality: 0.85,
    });
    if (!result.canceled && result.assets?.length) {
      setPickedImages((prev) => [...prev, ...result.assets].slice(0, 5));
    }
  };

  const save = async () => {
    if (!name.trim() || !price) {
      Alert.alert('Missing fields', 'Product name and price are required.');
      return;
    }
    const values = {
      name: name.trim(),
      price,
      originalPrice,
      category,
      subcategory,
      stock,
      material,
      warranty,
      description,
      isActive: isActive ? 'true' : 'false',
      featured: featured ? 'true' : 'false',
    };
    // Colours + per-colour sizes (each colour x size = own inventory item
    // with its own barcode). Only sent when the admin touched this section;
    // otherwise the product's existing colours stay untouched on update.
    const normInch = (v) => {
      if (v === undefined || v === null || v === '') return '';
      const n = Number(String(v).replace(/[^0-9.]/g, ''));
      return Number.isFinite(n) && String(v).trim() !== '' ? String(n) : '';
    };
    const colorsPayload = colorRows
      .filter((c) => String(c.name || '').trim())
      .map((c) => {
        const entry = { name: String(c.name).trim() };
        if (c.stock !== '' && c.stock != null) entry.stock = String(c.stock);
        const sizes = (c.sizes || [])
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
            if (s.stock !== '' && s.stock != null) sizeEntry.stock = String(s.stock);
            if (String(s.sku || '').trim()) sizeEntry.sku = String(s.sku).trim();
            return sizeEntry;
          })
          .filter(Boolean);
        if (sizes.length) entry.sizes = sizes;
        return entry;
      });
    if (colorsPayload.length > 0 || colorRows.length > 0) {
      values.colors = JSON.stringify(colorsPayload);
    }
    setSaving(true);
    try {
      if (editing) {
        // New picked photos replace the gallery; none picked = keep existing.
        await api.updateProduct(product._id, values, pickedImages);
        Alert.alert('Saved', 'Product updated.');
      } else {
        await api.createProduct(values, pickedImages);
        Alert.alert('Created', 'Product added.');
      }
      navigation.goBack();
    } catch (e) {
      Alert.alert('Save failed', e.message);
    } finally {
      setSaving(false);
    }
  };

  const Field = ({ label, ...props }) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={inputStyle} placeholderTextColor="#7a5f6e" {...props} />
    </View>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{editing ? 'Edit product' : 'Add product'}</Text>
      {editing && product.sku ? <Text style={styles.sku}>SKU {product.sku}</Text> : null}

      <Field label="Product name *" value={name} onChangeText={setName} placeholder="e.g. Swift leather hand bag" />
      <View style={styles.row}>
        <View style={[styles.field, { flex: 1 }]}>
          <Text style={styles.label}>Price (৳) *</Text>
          <TextInput style={inputStyle} value={price} onChangeText={setPrice} keyboardType="numeric" placeholder="6000" placeholderTextColor="#7a5f6e" />
        </View>
        <View style={[styles.field, { flex: 1 }]}>
          <Text style={styles.label}>Old price (৳)</Text>
          <TextInput style={inputStyle} value={originalPrice} onChangeText={setOriginalPrice} keyboardType="numeric" placeholder="Optional" placeholderTextColor="#7a5f6e" />
        </View>
      </View>
      <View style={styles.row}>
        <View style={[styles.field, { flex: 1 }]}>
          <Text style={styles.label}>Stock</Text>
          <TextInput style={inputStyle} value={stock} onChangeText={setStock} keyboardType="numeric" placeholder="10" placeholderTextColor="#7a5f6e" />
        </View>
        <View style={[styles.field, { flex: 1 }]}>
          <Text style={styles.label}>Subcategory</Text>
          <TextInput style={inputStyle} value={subcategory} onChangeText={setSubcategory} placeholder="Handbags" placeholderTextColor="#7a5f6e" />
        </View>
      </View>

      <Text style={styles.label}>Category</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
        {CATEGORIES.map((c) => (
          <TouchableOpacity
            key={c}
            style={[styles.chip, category === c && styles.chipActive]}
            onPress={() => setCategory(c)}
          >
            <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.label}>Colours &amp; sizes (each colour × size = own inventory + barcode)</Text>
      {colorRows.map((c, idx) => (
        <View key={idx} style={styles.colorCard}>
          <View style={styles.colorRow}>
            <TextInput
              style={[inputStyle, styles.colorNameInput]}
              value={c.name}
              onChangeText={(v) => updateColorRow(idx, { name: v })}
              placeholder="Colour (e.g. Black)"
              placeholderTextColor="#7a5f6e"
            />
            <TextInput
              style={[inputStyle, styles.colorQtyInput]}
              value={String(c.stock ?? '')}
              onChangeText={(v) => updateColorRow(idx, { stock: v })}
              placeholder="Qty"
              placeholderTextColor="#7a5f6e"
              keyboardType="numeric"
            />
            <TouchableOpacity style={styles.removeBtn} onPress={() => removeColorRow(idx)} activeOpacity={0.8}>
              <Text style={styles.removeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
          {(c.sizes || []).map((s, sIdx) => (
            <View key={sIdx} style={styles.sizeRow}>
              <View style={styles.typeToggle}>
                <TouchableOpacity
                  style={[styles.typeBtn, (s.type === 'inch' ? 'inch' : 'size') === 'size' ? styles.typeBtnActive : null]}
                  onPress={() => updateSizeRow(idx, sIdx, { type: 'size' })}
                  activeOpacity={0.8}
                >
                  <Text style={styles.typeBtnText}>Size</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.typeBtn, (s.type === 'inch' ? 'inch' : 'size') === 'inch' ? styles.typeBtnActive : null]}
                  onPress={() => updateSizeRow(idx, sIdx, { type: 'inch' })}
                  activeOpacity={0.8}
                >
                  <Text style={styles.typeBtnText}>Inch</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={[inputStyle, styles.sizeNameInput]}
                value={s.size ?? ''}
                onChangeText={(v) => updateSizeRow(idx, sIdx, { size: v })}
                placeholder="Size (XL)"
                placeholderTextColor="#7a5f6e"
              />
              <TextInput
                style={[inputStyle, styles.sizeInchInput]}
                value={String(s.inch ?? '')}
                onChangeText={(v) => updateSizeRow(idx, sIdx, { inch: v })}
                placeholder='Inch (15.6")'
                placeholderTextColor="#7a5f6e"
                keyboardType="decimal-pad"
              />
              <TextInput
                style={[inputStyle, styles.sizeQtyInput]}
                value={String(s.stock ?? '')}
                onChangeText={(v) => updateSizeRow(idx, sIdx, { stock: v })}
                placeholder="Qty"
                placeholderTextColor="#7a5f6e"
                keyboardType="numeric"
              />
              <TouchableOpacity style={styles.removeBtn} onPress={() => removeSizeRow(idx, sIdx)} activeOpacity={0.8}>
                <Text style={styles.removeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}
          {(c.sizes || []).map((s, sIdx) => (
            <TextInput
              key={`sku-${sIdx}`}
              style={[inputStyle, styles.sizeSkuInput, { marginTop: 6, marginBottom: 6 }]}
              value={s.sku || ''}
              onChangeText={(v) => updateSizeRow(idx, sIdx, { sku: v })}
              placeholder="Barcode/SKU (auto)"
              placeholderTextColor="#7a5f6e"
              autoCapitalize="characters"
            />
          ))}
          <TouchableOpacity style={styles.addSizeBtn} onPress={() => addSizeRow(idx)} activeOpacity={0.8}>
            <Text style={styles.addSizeBtnText}>＋ Size for this colour</Text>
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity style={styles.addColorBtn} onPress={addColorRow} activeOpacity={0.8}>
        <Text style={styles.addColorBtnText}>＋ Add colour</Text>
      </TouchableOpacity>
      <Text style={styles.hint}>Leave colour qty empty to share the product Stock above, or give each size its own qty — the colour total becomes the size sum.</Text>

      <Field label="Material" value={material} onChangeText={setMaterial} placeholder="Premium leather" />
      <Field label="Warranty" value={warranty} onChangeText={setWarranty} placeholder="6 Months" />
      <View style={styles.field}>
        <Text style={styles.label}>Description</Text>
        <TextInput
          style={[inputStyle, { minHeight: 80, textAlignVertical: 'top' }]}
          value={description} onChangeText={setDescription}
          placeholder="Short product description" placeholderTextColor="#7a5f6e" multiline
        />
      </View>

      <Text style={styles.label}>Photos (up to 5)</Text>
      <View style={styles.photoRow}>
        {(product?.images || []).map((uri, i) => (
          <Image key={`old-${i}`} source={{ uri }} style={styles.photo} />
        ))}
        {pickedImages.map((img, i) => (
          <Image key={`new-${i}`} source={{ uri: img.uri }} style={styles.photo} />
        ))}
      </View>
      <TouchableOpacity style={styles.pickBtn} onPress={pickImages} activeOpacity={0.85}>
        <Text style={styles.pickBtnText}>＋ Add photos from gallery</Text>
      </TouchableOpacity>
      {editing && pickedImages.length > 0 ? (
        <Text style={styles.hint}>New photos will replace the current gallery when you save.</Text>
      ) : null}

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Live on website</Text>
        <Switch value={isActive} onValueChange={setIsActive} trackColor={{ false: '#4a2b3d', true: '#7B1E3B' }} />
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Featured</Text>
        <Switch value={featured} onValueChange={setFeatured} trackColor={{ false: '#4a2b3d', true: '#7B1E3B' }} />
      </View>

      <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving} activeOpacity={0.85}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>{editing ? 'Update product' : 'Create product'}</Text>}
      </TouchableOpacity>
      {editing && (
        <TouchableOpacity style={styles.barcodeBtn} onPress={() => navigation.navigate('Barcode', { product })} activeOpacity={0.85}>
          <Text style={styles.barcodeBtnText}>▥ View / print barcode</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1a0b12' },
  content: { padding: 18, paddingBottom: 40 },
  title: { color: '#f4ece0', fontSize: 22, fontWeight: '800' },
  sku: { color: '#a8899b', marginTop: 4, fontFamily: 'monospace' },
  field: { marginTop: 14 },
  row: { flexDirection: 'row', gap: 12 },
  label: { color: '#d9c3a0', fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 6, marginTop: 14 },
  chips: { marginTop: 2, marginBottom: 4 },
  chip: { borderWidth: 1, borderColor: '#4a2b3d', backgroundColor: '#2e1622', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8 },
  chipActive: { backgroundColor: '#7B1E3B', borderColor: '#7B1E3B' },
  chipText: { color: '#a8899b', fontWeight: '700', textTransform: 'capitalize' },
  chipTextActive: { color: '#fff' },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  photo: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#2e1622' },
  pickBtn: { marginTop: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: '#7B1E3B', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  pickBtnText: { color: '#f4ece0', fontWeight: '700' },
  hint: { color: '#a8899b', fontSize: 12, marginTop: 8 },
  colorCard: { backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 12, padding: 12, marginTop: 10 },
  colorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  colorNameInput: { flex: 1 },
  colorQtyInput: { width: 70 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  typeToggle: { flexDirection: 'row', borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#4a2b3d' },
  typeBtn: { paddingHorizontal: 10, paddingVertical: 10, backgroundColor: '#2e1622' },
  typeBtnActive: { backgroundColor: '#7B1E3B' },
  typeBtnText: { color: '#f4ece0', fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  sizeNameInput: { width: 84 },
  sizeInchInput: { width: 84 },
  sizeQtyInput: { width: 64 },
  sizeSkuInput: { flex: 1 },
  removeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  removeBtnText: { color: '#ff9a9a', fontSize: 14, fontWeight: '800' },
  addSizeBtn: { marginTop: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: '#7B1E3B', borderRadius: 10, paddingVertical: 9, alignItems: 'center' },
  addSizeBtnText: { color: '#d9c3a0', fontWeight: '700', fontSize: 13 },
  addColorBtn: { marginTop: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: '#7B1E3B', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  addColorBtnText: { color: '#d9c3a0', fontWeight: '800', fontSize: 14 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 12, padding: 14, marginTop: 12 },
  switchLabel: { color: '#f4ece0', fontWeight: '700' },
  saveBtn: { backgroundColor: '#7B1E3B', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 24 },
  saveText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  barcodeBtn: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  barcodeBtnText: { color: '#f4ece0', fontWeight: '700' },
});
