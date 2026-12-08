import db from '../lib/db.js';

// Offline (in-shop) sales recorded from the Sell Generator. Kept separate
// from online Orders (which carry shipping/payment-gateway fields): a Sale is
// stock taken off the shelf in the physical store, so its only job besides
// the money trail is deducting Product.stock.
const Sale = db.defineCollection('sales');

export default Sale;
