// Meta Pixel commerce event helpers.
//
// All events go through trackMetaPixel() (lib/metaPixelTest.js), which
// attaches { test_code } in a Test Events session and no-ops until the
// pixel has loaded — so these are safe to call anywhere, including during
// SSR-adjacent code paths guarded by window checks inside the helper.
//
// Parameter conventions (per Meta's standard events):
//   content_ids  — SKU when present, else product _id
//   contents     — [{ id, quantity, item_price }] (id matches content_ids)
//   content_type — 'product'
//   currency     — 'BDT' (store prices are BDT, see lib/format.js)
//   value        — line total for the event (price × quantity where relevant)
//
import { trackMetaPixel } from './metaPixelTest';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const metaProductId = (product) => product?.sku || product?._id || '';

export function trackViewContent(product) {
  if (!product) return;
  const id = metaProductId(product);
  trackMetaPixel('ViewContent', {
    content_ids: id ? [id] : [],
    content_type: 'product',
    content_name: product.name || '',
    currency: 'BDT',
    value: round2(product.price),
  });
}

export function trackAddToCart(product, quantity = 1) {
  if (!product) return;
  const id = metaProductId(product);
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  trackMetaPixel('AddToCart', {
    content_ids: id ? [id] : [],
    content_type: 'product',
    contents: id ? [{ id, quantity: qty, item_price: round2(product.price) }] : [],
    currency: 'BDT',
    value: round2((Number(product.price) || 0) * qty),
  });
}

export function trackAddToWishlist(product) {
  if (!product) return;
  const id = metaProductId(product);
  trackMetaPixel('AddToWishlist', {
    content_ids: id ? [id] : [],
    content_type: 'product',
    currency: 'BDT',
    value: round2(product.price),
  });
}

// items: cart lines ({ product, quantity }) — a single InitiateCheckout per
// checkout entry, with the full contents + total value.
export function trackInitiateCheckout(items, totalValue) {
  const lines = (items || []).filter((i) => i?.product);
  if (!lines.length) return;
  trackMetaPixel('InitiateCheckout', {
    content_ids: lines.map((i) => metaProductId(i.product)).filter(Boolean),
    content_type: 'product',
    contents: lines.map((i) => ({
      id: metaProductId(i.product),
      quantity: Math.max(1, Math.floor(Number(i.quantity) || 1)),
      item_price: round2(i.product.price),
    })).filter((c) => c.id),
    num_items: lines.reduce((s, i) => s + (Number(i.quantity) || 0), 0),
    currency: 'BDT',
    value: round2(totalValue),
  });
}

export function trackCompleteRegistration() {
  trackMetaPixel('CompleteRegistration', { status: true });
}

// --- Remaining applicable standard events -----------------------------------
// (Donate / Schedule / StartTrial / paid Subscribe / SubmitApplication /
//  FindLocation have no equivalent action on this storefront and are
//  intentionally not fired — firing them without a real action would
//  pollute Ads Manager reporting.)

// Search performed on the website (SearchOverlay "See all results", debounced
// live search, or arriving via /?search=…).
export function trackSearch(searchString) {
  const q = String(searchString || '').trim();
  if (!q) return;
  trackMetaPixel('Search', { search_string: q });
}

// Contact initiated with the business (chat message sent, or a WhatsApp /
// call / email link tapped). `method`: 'chat' | 'whatsapp' | 'phone' | 'email'.
export function trackContact(method = 'chat') {
  trackMetaPixel('Contact', method ? { method } : {});
}

// Lead: information submitted expecting later contact. Email newsletter
// signup in the footer; signup-as-customer is CompleteRegistration (above).
export function trackLead() {
  trackMetaPixel('Lead', {});
}

// CustomizeProduct: configuring a product (choosing a colour/size variant
// on the product page or in quick view).
export function trackCustomizeProduct(product, selection = {}) {
  if (!product) return;
  const id = metaProductId(product);
  trackMetaPixel('CustomizeProduct', {
    content_ids: id ? [id] : [],
    content_type: 'product',
    content_name: product.name || '',
    ...(selection.color ? { color: String(selection.color) } : {}),
    ...(selection.size ? { size: String(selection.size) } : {}),
    currency: 'BDT',
    value: round2(product.price),
  });
}

// AddPaymentInfo: customer reaches the payment step during checkout with
// payment information (COD selected / order about to be placed). Called
// alongside InitiateCheckout's contents so Ads Manager can optimize for it.
export function trackAddPaymentInfo(items, totalValue) {
  const lines = (items || []).filter((i) => i?.product);
  if (!lines.length) return;
  trackMetaPixel('AddPaymentInfo', {
    content_ids: lines.map((i) => metaProductId(i.product)).filter(Boolean),
    content_type: 'product',
    contents: lines.map((i) => ({
      id: metaProductId(i.product),
      quantity: Math.max(1, Math.floor(Number(i.quantity) || 1)),
      item_price: round2(i.product.price),
    })).filter((c) => c.id),
    currency: 'BDT',
    value: round2(totalValue),
  });
}

// order: the created order (items keep product ids/quantities/prices as
// sent). eventID = the order number, so the same purchase can be
// deduplicated against a future Conversions API event with the same ID.
export function trackPurchase(order, totalValue) {
  if (!order) return;
  const lines = (order.items || []).filter((i) => i?.product);
  const eventID = order.orderNumber || order._id || undefined;
  trackMetaPixel('Purchase', {
    content_ids: lines.map((i) => (typeof i.product === 'object' ? metaProductId(i.product) : String(i.product))).filter(Boolean),
    content_type: 'product',
    contents: lines.map((i) => ({
      id: typeof i.product === 'object' ? metaProductId(i.product) : String(i.product),
      quantity: Math.max(1, Math.floor(Number(i.quantity) || 1)),
      item_price: round2(i.price),
    })).filter((c) => c.id),
    num_items: lines.reduce((s, i) => s + (Number(i.quantity) || 0), 0),
    currency: 'BDT',
    value: round2(totalValue ?? order.total),
  }, eventID);
}
