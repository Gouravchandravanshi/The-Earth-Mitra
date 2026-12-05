export const formatMoney = value => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const variantKey = (variant, index = 0) => String(variant?._id || index);
export const cartItemKey = product => `${product.id || product._id}:${product.variantId || ''}`;

export function variantOffer(product, variant) {
    const listPrice = Number(variant?.price ?? product.listPrice ?? product.price ?? 0);
    const discountPrice = Number(variant ? (variant.price != null ? variant.discountPrice || 0 : product.discountPrice || 0) : product.discountPrice || 0);
    const price = discountPrice > 0 && discountPrice < listPrice ? discountPrice : listPrice;
    const mrp = Number(variant?.mrp ?? (variant?.price != null ? variant.price : product.baseMrp ?? product.mrp ?? listPrice));
    const stock = variant?.stock ?? product.baseStock ?? product.stock;
    return { price, originalPrice: mrp > price ? mrp : null, mrp, stock, save: mrp > price ? Math.round((1 - price / mrp) * 100) : null };
}

export function defaultVariant(product) {
    return product.variants?.find(variant => Number(variant.stock ?? product.baseStock ?? product.stock ?? 0) > 0) || product.variants?.[0] || null;
}

export function withVariant(product, variant) {
    const offer = variantOffer(product, variant);
    return {
        ...product, ...offer,
        variantId: variant?._id || null,
        variantName: variant?.name || '',
        weight: variant?.name || product.weight || '',
        availability: { inStock: offer.stock == null || offer.stock > 0, quantity: offer.stock },
    };
}

export function unitPriceLabel(variant, price) {
    const quantity = Number(variant?.quantity);
    if (!(quantity > 0)) return '';
    const units = { ml: [1000, 'L'], l: [1, 'L'], g: [1000, 'kg'], kg: [1, 'kg'], unit: [1, 'unit'] };
    const unit = units[variant.unit];
    return unit ? `${formatMoney(price * unit[0] / quantity)}/${unit[1]}` : '';
}
