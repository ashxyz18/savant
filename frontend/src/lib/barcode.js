import api from './api';
import { variantBarcodeOf } from './image';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
}[char]));

const formatPrice = (value) => {
  const price = Number(value);
  if (!Number.isFinite(price)) return 'Price unavailable';
  return `৳${new Intl.NumberFormat('en-BD', { maximumFractionDigits: 2 }).format(price)}`;
};

// Opens a 70 × 50 mm retail sticker. The browser print dialog lets the
// merchant choose a different paper size if their label roll uses another one.
// Pass { color, size } to print that exact variant's label (unique barcode).
export const printBarcodeLabel = (product, variant = null) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return false;

  const hasVariant = !!(variant?.color && variant?.size);
  const variantSku = hasVariant ? variantBarcodeOf(product, variant.color, variant.size) : '';
  const name = escapeHtml(
    hasVariant
      ? `${product.name || 'Product'} — ${variant.color} / ${variant.size}`
      : product.name || 'Product'
  );
  const sku = escapeHtml(variantSku || product.sku || product._id);
  const price = escapeHtml(formatPrice(product.price));
  // A short barcode image with a higher scale fills the label horizontally
  // and gives the bars enough thickness for reliable shop-counter scanning.
  const barcodeUrl = hasVariant
    ? `${api.getBarcodeUrl(product._id, variant)}?width=4&height=20&displayValue=false`
    : `${api.getBarcodeUrl(product._id)}?width=4&height=20&displayValue=false`;

  printWindow.document.write(`<!doctype html>
    <html><head><title>Label — ${sku}</title>
    <style>
      @page { size: 70mm 50mm; margin: 0; }
      * { box-sizing: border-box; }
      html, body { width: 70mm; height: 50mm; margin: 0; padding: 0; }
      body { font-family: Arial, Helvetica, sans-serif; color: #111; }
      .label {
        width: 70mm; height: 50mm; padding: 3mm 4mm 2.5mm;
        display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto auto 1fr auto;
        border: .25mm solid #111; overflow: hidden;
      }
      .brand { font-size: 10px; font-weight: 800; letter-spacing: 1px; }
      .price { font-size: 18px; font-weight: 800; line-height: 1; text-align: right; }
      .name { grid-column: 1 / -1; margin-top: 1.5mm; font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .barcode { grid-column: 1 / -1; display: block; width: 100%; height: 23mm; object-fit: contain; align-self: center; image-rendering: crisp-edges; }
      .sku { grid-column: 1 / -1; font-family: "Courier New", monospace; font-size: 9px; font-weight: 700; text-align: center; letter-spacing: .4px; }
    </style></head><body><main class="label">
      <div class="brand">SAVANT</div>
      <div class="price">${price}</div>
      <div class="name">${name}</div>
      <img class="barcode" src="${barcodeUrl}" alt="Barcode for ${sku}" />
      <div class="sku">SKU: ${sku}</div>
    </main><script>window.onload = () => window.print();<\/script></body></html>`);
  printWindow.document.close();
  return true;
};
