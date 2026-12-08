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

  const pickImages = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos permission', 'Allow photo access so you can add product pictures.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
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
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#241019', borderWidth: 1, borderColor: '#3a2230', borderRadius: 12, padding: 14, marginTop: 12 },
  switchLabel: { color: '#f4ece0', fontWeight: '700' },
  saveBtn: { backgroundColor: '#7B1E3B', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 24 },
  saveText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  barcodeBtn: { backgroundColor: '#2e1622', borderWidth: 1, borderColor: '#4a2b3d', borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  barcodeBtnText: { color: '#f4ece0', fontWeight: '700' },
});
