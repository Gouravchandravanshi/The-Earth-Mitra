const test = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const Category = require('../models/Category');
const controller = require('../controllers/productController');
const { validateVariants, resolveVariant, inventoryUpdate } = require('../services/productVariants');

const id = '507f1f77bcf86cd799439021';
const small = { _id: id, name: '250 ml', price: 100, mrp: 125, discountPrice: 90, stock: 4, quantity: 250, unit: 'ml' };
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { this.data = data; return this; } });

test('variant validation rejects duplicate names, IDs, invalid pricing and fractional stock', () => {
  assert.equal(validateVariants([small]), null);
  for (const variants of [[small, { ...small }], [{ ...small, stock: 1.5 }], [{ ...small, price: -1 }], [{ ...small, mrp: 80 }], [{ ...small, discountPrice: 101 }], [{ ...small, quantity: 0 }], [{ ...small, name: '' }]]) assert.ok(validateVariants(variants));
});

test('product create and edit round-trip stable variant IDs, decimal prices and unit sizes', async t => {
  let saved;
  t.mock.method(Category, 'exists', async () => true);
  t.mock.method(Product.prototype, 'save', async function () { await this.validate(); saved = this; return this; });
  const res = response();
  await controller.createProduct({ body: { name: 'Variant test', description: 'Product', category: '507f1f77bcf86cd799439031', variants: [small, { name: '1 L', price: 400.25, mrp: 500, stock: 2, quantity: 1, unit: 'l' }] } }, res);
  assert.equal(res.statusCode, 201, JSON.stringify(res.data));
  assert.equal(saved.price, 100); assert.equal(saved.stock, 6);
  assert.equal(String(saved.variants[0]._id), id);
  const largeId = String(saved.variants[1]._id);
  t.mock.method(Product, 'findById', async () => saved);
  const update = response();
  await controller.updateProduct({ params: { id: String(saved._id) }, body: { variants: [{ ...saved.variants[1].toObject(), price: 399.75, stock: 8 }] } }, update);
  assert.equal(update.statusCode, 200);
  assert.equal(saved.variants.length, 1); assert.equal(String(saved.variants[0]._id), largeId);
  assert.equal(saved.price, 399.75); assert.equal(saved.stock, 8); assert.equal(saved.variants[0].unit, 'l');
});

test('legacy variants and products without variants retain their fallback prices and stock', () => {
  const product = { name: 'Oil', price: 200, discountPrice: 170, stock: 5, variants: [{ _id: id, name: '500 ml' }] };
  assert.equal(resolveVariant(product, id).price, 170);
  assert.equal(resolveVariant(product, id).stock, 5);
  assert.equal(resolveVariant(product, id).variantStock, false);
  assert.throws(() => resolveVariant(product, null), /Choose a variant/);
  assert.equal(resolveVariant({ ...product, variants: [] }, null).price, 170);
});

test('inventory changes target the selected variant atomically and restore the same stock on failure', () => {
  const item = { product: 'product-id', variantId: id, variantStock: true, qty: 2 };
  const [filter, update] = inventoryUpdate(item);
  assert.deepEqual(filter.variants.$elemMatch, { _id: id, stock: { $gte: 2 } });
  assert.deepEqual(update.$inc, { 'variants.$.stock': -2, stock: -2 });
  assert.deepEqual(inventoryUpdate(item, true)[1].$inc, { 'variants.$.stock': 2, stock: 2 });
});

test('storefront variant prices, unit prices and cart keys stay distinct', async () => {
  const { withVariant, unitPriceLabel, cartItemKey } = await import('../../client/src/utils/productVariants.js');
  const product = { id: 'product', price: 100, listPrice: 100, baseStock: 8, variants: [small] };
  const selected = withVariant(product, small);
  assert.equal(selected.price, 90); assert.equal(selected.originalPrice, 125); assert.equal(selected.stock, 4);
  assert.equal(unitPriceLabel(small, 90), '₹360.00/L');
  assert.notEqual(cartItemKey(selected), cartItemKey(withVariant(product, { ...small, _id: 'large' })));
  assert.equal(withVariant(product, { ...small, discountPrice: 0, price: 105.75 }).price, 105.75);
});
