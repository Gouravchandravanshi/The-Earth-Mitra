const mongoose = require('mongoose');

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const sellingPrice = item => item.discountPrice > 0 && item.discountPrice < item.price ? Number(item.discountPrice) : Number(item.price);

function validateVariants(variants) {
  if (!Array.isArray(variants) || variants.length > 100) return 'Provide up to 100 variants';
  const names = new Set(), ids = new Set(), skus = new Set();
  for (const variant of variants) {
    if (!variant || typeof variant.name !== 'string' || !variant.name.trim() || variant.name.length > 120) return 'Each variant needs a name (up to 120 characters)';
    const name = variant.name.trim().toLowerCase();
    if (names.has(name)) return 'Variant names must be unique within a product';
    names.add(name);
    if (variant._id != null) {
      if (!mongoose.isValidObjectId(variant._id) || ids.has(String(variant._id))) return 'Variant IDs must be valid and unique';
      ids.add(String(variant._id));
    }
    for (const field of ['price', 'mrp', 'discountPrice']) {
      if (field !== 'price' && (variant[field] == null || variant[field] === '')) continue;
      if (variant[field] == null || variant[field] === '' || typeof variant[field] === 'boolean' || !Number.isFinite(Number(variant[field])) || Number(variant[field]) < 0) return `Variant ${variant.name}: ${field} must be a non-negative number`;
    }
    if (variant.stock == null || variant.stock === '' || typeof variant.stock === 'boolean' || !Number.isInteger(Number(variant.stock)) || Number(variant.stock) < 0) return `Variant ${variant.name}: stock must be a non-negative integer`;
    if (variant.mrp != null && variant.mrp !== '' && Number(variant.mrp) < Number(variant.price)) return `Variant ${variant.name}: MRP cannot be lower than price`;
    if (Number(variant.discountPrice || 0) > Number(variant.price)) return `Variant ${variant.name}: discounted price cannot exceed price`;
    if (variant.sku != null && typeof variant.sku !== 'string') return 'Variant SKU must be text';
    const sku = variant.sku?.trim().toUpperCase();
    if (sku && skus.has(sku)) return 'Variant SKUs must be unique within a product';
    if (sku) skus.add(sku);
    if (variant.unit || variant.quantity != null && variant.quantity !== '') {
      if (!['ml', 'l', 'g', 'kg', 'unit'].includes(variant.unit) || !Number.isFinite(Number(variant.quantity)) || Number(variant.quantity) <= 0) return `Variant ${variant.name}: provide a positive size and a valid unit`;
    }
    if (variant.shippingParcel && Object.values(variant.shippingParcel).some(value => value != null && value !== '')) {
      try { require('./shiprocket').parcelValues(variant.shippingParcel); }
      catch { return `Variant ${variant.name}: provide all packed dimensions and weight`; }
    }
  }
  return null;
}

function resolveVariant(product, variantId) {
  if (!product) throw fail('A product in your cart is no longer available');
  const variants = product.variants || [];
  if (variants.length && !variantId) throw fail(`Choose a variant for ${product.name}`);
  const variant = variantId ? variants.find(item => String(item._id) === String(variantId)) : null;
  if (variantId && !variant) throw fail(`The selected variant of ${product.name} is no longer available`);
  const price = variant?.price != null
    ? sellingPrice(variant)
    : sellingPrice(product);
  if (!Number.isFinite(price) || price < 0) throw fail('This product has an invalid price');
  return {
    variant,
    price,
    stock: Number(variant?.stock ?? product.stock ?? 0),
    variantStock: variant?.stock != null,
    sku: variant?.sku || (variant ? `${product.sku || product._id}-${variant._id}` : product.sku || String(product._id)),
    shippingParcel: variant?.shippingParcel?.weightKg ? variant.shippingParcel : product.shippingParcel,
  };
}

function inventoryUpdate(item, restore = false) {
  const delta = restore ? item.qty : -item.qty;
  if (item.variantStock && item.variantId) {
    return [
      { _id: item.product, variants: { $elemMatch: { _id: item.variantId, ...(!restore ? { stock: { $gte: item.qty } } : {}) } } },
      { $inc: { 'variants.$.stock': delta, stock: delta } },
    ];
  }
  return [
    { _id: item.product, ...(item.variantId ? { 'variants._id': item.variantId } : {}), ...(!restore ? { stock: { $gte: item.qty } } : {}) },
    { $inc: { stock: delta } },
  ];
}

module.exports = { validateVariants, resolveVariant, inventoryUpdate };
