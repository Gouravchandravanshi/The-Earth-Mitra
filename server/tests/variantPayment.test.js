const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Product = require('../models/Product');
const Order = require('../models/Order');
const CheckoutSession = require('../models/CheckoutSession');
const key = 'variant-payment-test-only';
process.env.RAZORPAY_KEY_SECRET = key;
let refunds = 0;
const paymentPath = require.resolve('../config/razorpay');
require.cache[paymentPath] = { id: paymentPath, filename: paymentPath, loaded: true, exports: {
  payments: { fetch: async () => ({ order_id: 'order_variant', amount: 70000, currency: 'INR', status: 'captured' }), refund: async () => { refunds++; } },
} };
const emailPath = require.resolve('../utils/orderConfirmationEmail');
require.cache[emailPath] = { id: emailPath, filename: emailPath, loaded: true, exports: { sendOrderConfirmationEmail: async () => {} } };
const { verifyGuestPayment } = require('../controllers/orderController');
const small = '507f1f77bcf86cd799439021', large = '507f1f77bcf86cd799439022';
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { this.data = data; return this; } });
const request = () => ({ body: { razorpay_order_id: 'order_variant', razorpay_payment_id: 'pay_variant', razorpay_signature: crypto.createHmac('sha256', key).update('order_variant|pay_variant').digest('hex') } });

function setup(t, largeStock = 3) {
  refunds = 0;
  const stocks = { [small]: 4, [large]: largeStock };
  const orders = [];
  const checkout = { _id: 'session', status: 'pending', totalAmount: 700, currency: 'INR', expiresAt: new Date(Date.now() + 60000),
    items: [{ product: 'product', variantId: small, variantName: '250 ml', variantStock: true, name: 'Oil - 250 ml', price: 100, qty: 2 }, { product: 'product', variantId: large, variantName: '1 L', variantStock: true, name: 'Oil - 1 L', price: 500, qty: 1 }],
  };
  t.mock.method(CheckoutSession, 'findOne', async () => checkout);
  t.mock.method(CheckoutSession, 'findOneAndUpdate', async () => checkout.status === 'pending' ? Object.assign(checkout, { status: 'processing' }) : null);
  t.mock.method(CheckoutSession, 'updateOne', async (_, update) => Object.assign(checkout, update.$set));
  t.mock.method(Product, 'updateOne', async (filter, update) => {
    const match = filter.variants.$elemMatch;
    if (match.stock && stocks[match._id] < match.stock.$gte) return { modifiedCount: 0 };
    stocks[match._id] += update.$inc['variants.$.stock'];
    return { modifiedCount: 1 };
  });
  t.mock.method(Order, 'create', async data => { const order = { ...data, _id: 'saved-order' }; orders.push(order); return order; });
  t.mock.method(Order, 'findById', async () => orders[0]);
  return { stocks, orders, checkout };
}

test('verified payment stores the chosen sizes and deducts each variant once', async t => {
  const { stocks, orders } = setup(t);
  const res = response(); await verifyGuestPayment(request(), res);
  assert.equal(res.statusCode, 201);
  assert.equal(stocks[small], 2); assert.equal(stocks[large], 2);
  assert.deepEqual(orders[0].items.map(item => [item.variantId, item.variantName, item.price]), [[small, '250 ml', 100], [large, '1 L', 500]]);
  const retry = response(); await verifyGuestPayment(request(), retry);
  assert.equal(retry.statusCode, 200); assert.equal(orders.length, 1);
  assert.equal(stocks[small], 2); assert.equal(refunds, 0);
});

test('a variant selling out before verification restores prior deductions and refunds payment', async t => {
  const { stocks, orders, checkout } = setup(t, 0);
  const res = response(); await verifyGuestPayment(request(), res);
  assert.equal(res.statusCode, 409);
  assert.equal(stocks[small], 4); assert.equal(stocks[large], 0);
  assert.equal(orders.length, 0); assert.equal(refunds, 1); assert.equal(checkout.status, 'refunded');
});
