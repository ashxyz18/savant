import db from '../lib/db.js';

const Product = db.defineCollection('products', {
  indexes: [
    { key: { category: 1, isActive: 1, createdAt: -1 } },
    { key: { isActive: 1, featured: -1, createdAt: -1 } },
    { key: { price: 1 } },
    { key: { stock: 1 } },
    { key: { name: 'text', description: 'text', tags: 'text' } },
  ],
});

export default Product;
