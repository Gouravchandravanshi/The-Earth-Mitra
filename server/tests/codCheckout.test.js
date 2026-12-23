const test = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const Order = require('../models/Order');
const CheckoutSession = require('../models/CheckoutSession');
const shipping = require('../services/shippingSettings');

const emailPath = require.resolve('../utils/orderConfirmationEmail');
let emails = 0, deliveryCalls = [], codAvailable = true;
require.cache[emailPath] = { id: emailPath, filename: emailPath, loaded: true, exports: { sendOrderConfirmationEmail: async () => { emails++; } } };
shipping.checkCheckoutDelivery = async (items, pin, cod) => {
  deliveryCalls.push({ pin, cod });
  if (!codAvailable) throw Object.assign(new Error('Cash on Delivery is not available for this PIN code.'), { status: 422 });
  return shipping.packedCart(items);
};
const { createCodOrder } = require('../controllers/orderController');

const productId = '507f1f77bcf86cd799439012';
const checkoutKey = '3b241101-e2bb-4255-8caf-4136c566a962';
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { this.data = data; return this; } });
const request = (extra = {}) => ({ body: { checkoutKey, items: [{ productId, qty: 2, price: 0.01 }], email: 'Buyer@example.test',
  shippingAddress: { firstName: 'Test', lastName: 'Buyer', street: 'Street one', city: 'Bhopal', state: 'MP', pincode: '462001', phone: '9999999999' }, ...extra } });
const place = async (extra) => { const res = response(); await createCodOrder(request(extra), res); return res; };

function setup(t, { stock = 5, recent = 0 } = {}) {
  emails = 0; deliveryCalls = []; codAvailable = true;
  delete process.env.SHIPROCKET_CHECKOUT_CHECK_ENABLED;
  const state = { stock, orders: [], sessions: new Map(), failOrder: false };
  const product = { _id: productId, name: 'Test rice', price: 120, stock: 5, shippingParcel: { weightKg: 1, lengthCm: 20, breadthCm: 10, heightCm: 5 } };
  t.mock.method(Product, 'find', () => ({ select: async () => [product] }));
  t.mock.method(Product, 'updateOne', async (filter, update) => {
    if (filter.stock && state.stock < filter.stock.$gte) return { modifiedCount: 0 };
    state.stock += update.$inc.stock; return { modifiedCount: 1 };
  });
  t.mock.method(Order, 'countDocuments', async () => recent);
  t.mock.method(Order, 'create', async data => { if (state.failOrder) throw new Error('db down'); const order = { ...data, _id: `order-${state.orders.length + 1}` }; state.orders.push(order); return order; });
  t.mock.method(Order, 'findById', async id => state.orders.find(order => order._id === id));
  t.mock.method(CheckoutSession, 'findOne', async ({ razorpayOrderId }) => state.sessions.get(razorpayOrderId) || null);
  t.mock.method(CheckoutSession, 'create', async data => {
    if (state.sessions.has(data.razorpayOrderId)) throw Object.assign(new Error('duplicate'), { code: 11000 });
    const session = { ...data, _id: data.razorpayOrderId }; state.sessions.set(session._id, session); return session;
  });
  t.mock.method(CheckoutSession, 'updateOne', async ({ _id }, update) => Object.assign(state.sessions.get(_id), update.$set));
  t.mock.method(CheckoutSession, 'deleteOne', async ({ _id }) => state.sessions.delete(_id));
  return state;
}

test('COD order uses server prices, checks COD couriers, takes stock and stays unpaid', async t => {
  const state = setup(t);
  const res = await place();
  assert.equal(res.statusCode, 201);
  const [order] = state.orders;
  assert.equal(order.paymentMethod, 'COD'); assert.equal(order.paymentInfo.status, 'pending');
  assert.equal(order.totalAmount, 289); assert.equal(order.guestEmail, 'buyer@example.test');
  assert.deepEqual(order.parcel, { weightKg: 2, lengthCm: 20, breadthCm: 10, heightCm: 10 });
  assert.deepEqual(deliveryCalls, [{ pin: '462001', cod: true }]);
  assert.equal(state.stock, 3); assert.equal(emails, 1);
});

test('repeating or double clicking the same checkout places one order', async t => {
  const state = setup(t);
  const results = await Promise.all([place(), place()]);
  const retry = await place();
  assert.equal(state.orders.length, 1); assert.equal(state.stock, 3); assert.equal(emails, 1);
  assert.ok(results.some(res => res.statusCode === 201));
  assert.equal(retry.statusCode, 200); assert.equal(retry.data.order._id, 'order-1');
});

test('unavailable COD, bad key, bad address and too many open COD orders place nothing', async t => {
  const state = setup(t, { recent: 3 });
  assert.equal((await place()).statusCode, 429);
  assert.equal((await place({ checkoutKey: { $ne: null } })).statusCode, 400);
  assert.equal((await place({ shippingAddress: { pincode: '1' } })).statusCode, 400);
  codAvailable = false;
  assert.equal((await place()).statusCode, 422);
  assert.equal(state.orders.length, 0); assert.equal(state.stock, 5); assert.equal(state.sessions.size, 0);
});

test('a failed save returns the stock and the same checkout can be retried', async t => {
  const state = setup(t); state.failOrder = true;
  assert.equal((await place()).statusCode, 500);
  assert.equal(state.stock, 5);
  state.failOrder = false;
  assert.equal((await place()).statusCode, 201); assert.equal(state.stock, 3);
});

test('stock sold out at the last moment gives a clear message', async t => {
  const state = setup(t, { stock: 1 });
  const res = await place();
  assert.equal(res.statusCode, 409); assert.match(res.data.message, /no longer available/); assert.equal(state.stock, 1);
});
