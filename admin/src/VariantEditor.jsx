import { Plus, Trash2 } from 'lucide-react'
import { Btn } from './ui.jsx'

export function prepareVariants(product) {
  return (product?.variants || []).map(variant => ({ ...variant,
    price: variant.price ?? product.price ?? '', mrp: variant.mrp ?? variant.price ?? product.mrp ?? product.price ?? '',
    discountPrice: variant.price == null ? product.discountPrice ?? '' : variant.discountPrice ?? '',
    stock: variant.stock ?? (product.variants.length === 1 ? product.stock ?? 0 : ''),
  }))
}

export function serializeVariants(variants) {
  return variants.map(variant => ({
    ...(variant._id ? { _id: variant._id } : {}), name: variant.name.trim(), sku: variant.sku?.trim() || '',
    price: Number(variant.price), mrp: Number(variant.mrp), discountPrice: Number(variant.discountPrice || 0), stock: Number(variant.stock),
    ...(variant.quantity !== '' && variant.quantity != null ? { quantity: Number(variant.quantity), unit: variant.unit || 'ml' } : {}),
    ...(variant.attributes ? { attributes: variant.attributes } : {}),
    ...(Object.values(variant.shippingParcel || {}).some(value => value !== '' && value != null)
      ? { shippingParcel: Object.fromEntries(['weightKg', 'lengthCm', 'breadthCm', 'heightCm'].map(key => [key, Number(variant.shippingParcel?.[key])])) } : {}),
  }))
}

const fields = [
  ['name', 'Name', 'text', true], ['sku', 'SKU (optional)', 'text', false],
  ['price', 'Price (₹)', 'number', true], ['mrp', 'MRP (₹)', 'number', true],
  ['discountPrice', 'Discounted price (₹)', 'number', false], ['stock', 'Stock', 'number', true],
  ['quantity', 'Size for unit price (optional)', 'number', false],
]
const parcelFields = [['weightKg', 'Packed weight (kg)'], ['lengthCm', 'Length (cm)'], ['breadthCm', 'Breadth (cm)'], ['heightCm', 'Height (cm)']]

export default function VariantEditor({ variants, onChange }) {
  const update = (index, field, value) => onChange(variants.map((variant, i) => i === index ? { ...variant, [field]: value } : variant))
  const cls = 'w-full min-w-0 rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink outline-none focus:border-forest-600 focus:ring-1 focus:ring-forest-600'
  return <section className="space-y-4 rounded-xl border border-line p-4" aria-labelledby="variant-editor-title">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="variant-editor-title" className="font-semibold text-ink">Product variants</h3><Btn type="button" v="ghost" disabled={variants.length >= 100} onClick={() => onChange([...variants, { name: '', sku: '', price: '', mrp: '', discountPrice: '', stock: 0, quantity: '', unit: 'ml' }])}><Plus size={16} />Add variant</Btn></div>
    <p className="text-xs leading-relaxed text-mute">Add sizes such as 250 ml, 500 ml or 1 L. Customers can compare every variant's price. The first available variant is selected by default.</p>
    {!variants.length && <p className="rounded-lg bg-bg p-3 text-sm text-mute">This product uses the single price and stock entered above.</p>}
    {variants.map((variant, index) => <div key={variant._id || `new-${index}`} className="space-y-3 rounded-lg border border-line bg-bg p-3">
      <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold text-ink">Variant {index + 1}</h4><button type="button" onClick={() => onChange(variants.filter((_, i) => i !== index))} aria-label={`Remove variant ${index + 1}`} className="inline-flex items-center gap-1 text-xs font-medium text-red-700"><Trash2 size={14} />Remove</button></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.map(([field, label, type, required]) => <label key={field}><span className="mb-1 block text-xs font-semibold text-ink">{label}</span><input aria-label={`Variant ${index + 1} ${label}`} className={cls} type={type} min={field === 'quantity' ? '0.001' : '0'} step={field === 'stock' ? '1' : field === 'quantity' ? '0.001' : '0.01'} maxLength={field === 'name' ? 120 : undefined} required={required} placeholder={field === 'name' ? 'e.g. 250 ml glass bottle' : ''} value={variant[field] ?? ''} onChange={e => update(index, field, e.target.value)} /></label>)}
        <label><span className="mb-1 block text-xs font-semibold text-ink">Size unit</span><select aria-label={`Variant ${index + 1} size unit`} className={cls} value={variant.unit || 'ml'} onChange={e => update(index, 'unit', e.target.value)}>{[['ml', 'ml'], ['l', 'L'], ['g', 'g'], ['kg', 'kg'], ['unit', 'piece']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <details className="text-sm text-ink"><summary className="cursor-pointer font-medium">Shipping measurements for this size</summary><p className="my-2 text-xs text-mute">Include packaging. Leave all four fields blank to use the product's shipping measurements.</p><div className="grid grid-cols-2 gap-3">{parcelFields.map(([field, label]) => <label key={field}><span className="mb-1 block text-xs text-ink">{label}</span><input className={cls} type="number" min={field === 'weightKg' ? '0.001' : '0.5'} step="0.001" value={variant.shippingParcel?.[field] ?? ''} onChange={e => update(index, 'shippingParcel', { ...variant.shippingParcel, [field]: e.target.value })} /></label>)}</div></details>
    </div>)}
  </section>
}
