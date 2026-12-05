const test = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const Cart = require('../models/Cart');
const controller = require('../controllers/cartController');
const id = '507f1f77bcf86cd799439011', small = '507f1f77bcf86cd799439021', large = '507f1f77bcf86cd799439022';
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { this.data = data; return this; } });

test('cart adds, prices, updates and removes individual sizes without merging them', async t => {
  const product = { _id: id, name: 'Oil', price: 100, stock: 6, variants: [{ _id: small, name: '250 ml', price: 100, stock: 4 }, { _id: large, name: '1 L', price: 400, stock: 2 }] };
  const cart = { items: [], save: async () => {}, populate: async () => { cart.items.forEach(item => { item.product = product; }); } };
  t.mock.method(Product, 'findById', async () => product);
  t.mock.method(Cart, 'findOne', async () => cart);
  for (const variantId of [small, large, small]) {
    const res = response(); await controller.addToCart({ user: { _id: 'user' }, body: { productId: id, variantId, qty: 1 } }, res);
    assert.equal(res.statusCode, 200);
  }
  assert.equal(cart.items.length, 2); assert.equal(cart.items[0].qty, 2);
  const get = response(); await controller.getCart({ user: { _id: 'user' } }, get);
  assert.equal(get.data.total, 600);
  const excess = response(); await controller.updateCartItem({ user: { _id: 'user' }, params: { productId: id }, body: { variantId: large, qty: 3 } }, excess);
  assert.equal(excess.statusCode, 409); assert.equal(cart.items[1].qty, 1);
  const remove = response(); await controller.removeFromCart({ user: { _id: 'user' }, params: { productId: id }, query: { variantId: small } }, remove);
  assert.equal(remove.data.items.length, 1); assert.equal(remove.data.items[0].variantId, large); assert.equal(remove.data.total, 400);
});
