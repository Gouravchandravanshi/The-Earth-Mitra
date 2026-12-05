const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { resolveVariant } = require('../services/productVariants');

const fields = 'name price discountPrice images stock variants eco_certified';
const matches = (item, productId, variantId) => String(item.product?._id || item.product) === String(productId) && String(item.variantId || '') === String(variantId || '');
const validQty = value => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 100;
const sendError = (res, error) => res.status(error.status || 500).json({ message: error.status ? error.message : 'Unable to update cart' });

async function sendCart(res, cart) {
  if (!cart) return res.json({ items: [], total: 0 });
  await cart.populate('items.product', fields);
  const items = cart.items.map(item => {
    const line = item.toObject ? item.toObject() : { ...item };
    try {
      const offer = resolveVariant(item.product, item.variantId);
      return { ...line, price: offer.price, variantName: offer.variant?.name || '', stock: offer.stock, unavailable: offer.stock < item.qty };
    } catch { return { ...line, price: 0, unavailable: true }; }
  });
  return res.json({ items, total: Math.round(items.reduce((sum, item) => sum + item.price * item.qty, 0) * 100) / 100 });
}
const getCart = async (req, res) => {
  try { return await sendCart(res, await Cart.findOne({ user: req.user._id })); }
  catch (error) { return sendError(res, error); }
};
const addToCart = async (req, res) => {
  try {
    const { productId, variantId = null, qty = 1 } = req.body || {};
    if (!mongoose.isValidObjectId(productId) || !validQty(qty) || (variantId && !mongoose.isValidObjectId(variantId))) return res.status(400).json({ message: 'Invalid cart item or quantity' });
    const product = await Product.findById(productId);
    const offer = resolveVariant(product, variantId);
    let cart = await Cart.findOne({ user: req.user._id });
    const item = cart?.items.find(item => matches(item, productId, variantId));
    const quantity = Number(qty) + (item?.qty || 0);
    if (!validQty(quantity) || quantity > offer.stock) return res.status(409).json({ message: 'Requested quantity exceeds available stock or the 100 item limit' });
    if (!cart) cart = await Cart.create({ user: req.user._id, items: [{ product: productId, variantId, qty: quantity }] });
    else {
      if (item) item.qty = quantity;
      else cart.items.push({ product: productId, variantId, qty: quantity });
      await cart.save();
    }
    return await sendCart(res, cart);
  } catch (error) { return sendError(res, error); }
};
const updateCartItem = async (req, res) => {
  try {
    const { productId } = req.params;
    const { qty, variantId = null } = req.body || {};
    if (!validQty(qty) || !mongoose.isValidObjectId(productId) || (variantId && !mongoose.isValidObjectId(variantId))) return res.status(400).json({ message: 'Invalid cart item or quantity' });
    const cart = await Cart.findOne({ user: req.user._id });
    const item = cart?.items.find(item => matches(item, productId, variantId));
    if (!item) return res.status(404).json({ message: 'Item not in cart' });
    const offer = resolveVariant(await Product.findById(productId), variantId);
    if (Number(qty) > offer.stock) return res.status(409).json({ message: 'Insufficient stock for this variant' });
    item.qty = Number(qty);
    await cart.save();
    return await sendCart(res, cart);
  } catch (error) { return sendError(res, error); }
};
const removeFromCart = async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: 'Cart not found' });
    const variantId = req.query?.variantId || req.body?.variantId || null;
    cart.items = cart.items.filter(item => !matches(item, req.params.productId, variantId));
    await cart.save();
    return await sendCart(res, cart);
  } catch (error) { return sendError(res, error); }
};
const clearCart = async (req, res) => {
  try { await Cart.findOneAndDelete({ user: req.user._id }); return res.json({ message: 'Cart cleared' }); }
  catch (error) { return sendError(res, error); }
};
module.exports = { getCart, addToCart, updateCartItem, removeFromCart, clearCart };
