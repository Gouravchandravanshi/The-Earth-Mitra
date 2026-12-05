import { formatMoney, unitPriceLabel, variantKey, variantOffer } from '../utils/productVariants';

export default function VariantSelector({ product, selectedKey, onChange }) {
    if (!product.variants?.length) return null;
    return <fieldset className="my-6">
        <legend className="mb-3 text-sm font-semibold text-brand-charcoal">Select variant</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {product.variants.map((variant, index) => {
                const key = variantKey(variant, index);
                const selected = selectedKey === key;
                const offer = variantOffer(product, variant);
                const perUnit = unitPriceLabel(variant, offer.price);
                return <label key={key} className="group cursor-pointer">
                    <input type="radio" name={`variant-${product.id || product._id}`} value={key} checked={selected} onChange={() => onChange(key)} className="peer sr-only" />
                    <span className={`flex h-full flex-col overflow-hidden rounded-lg border-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-green ${selected ? 'border-brand-green bg-brand-light/40' : 'border-brand-border bg-white group-hover:border-brand-green'}`}>
                        <span className={`block px-3 py-2 text-sm font-semibold ${selected ? 'bg-brand-green text-white' : 'bg-brand-surface text-brand-charcoal group-hover:bg-brand-light'}`}>{variant.name}</span>
                        <span className="flex flex-1 flex-col gap-1 px-3 py-3">
                            <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1"><span className="text-lg font-bold text-brand-green">{formatMoney(offer.price)}</span>{perUnit && <span className="text-xs font-semibold text-brand-green">{perUnit}</span>}</span>
                            <span className="text-xs text-brand-muted">MRP <span className={offer.originalPrice ? 'line-through' : ''}>{formatMoney(offer.mrp)}</span></span>
                            {offer.stock === 0 && <span className="text-xs font-medium text-red-700">Out of stock</span>}
                        </span>
                    </span>
                </label>;
            })}
        </div>
    </fieldset>;
}
