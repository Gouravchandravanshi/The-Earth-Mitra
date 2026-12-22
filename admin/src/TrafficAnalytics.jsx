import { useState } from 'react'
import { Card, Loading } from './ui.jsx'
import { useListQuery } from './store.js'

const RANGES = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '1 year']]
const fmt = n => Number(n || 0).toLocaleString('en-IN')
const shortDate = d => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

function Delta({ now, before, invert = false }) {
  if (!before) return <span className="text-xs text-mute">no earlier data</span>
  const pct = Math.round(((now - before) / before) * 100)
  const good = invert ? pct <= 0 : pct >= 0
  return <span className={`text-xs font-medium ${good ? 'text-forest-600' : 'text-red-700'}`}>{pct >= 0 ? '▲' : '▼'} {Math.abs(pct)}% vs previous period</span>
}

function Stat({ label, value, hint, children }) {
  return <Card><div className="flex flex-col gap-1 p-5">
    <p className="text-xs text-mute">{label}</p>
    <p className="text-2xl font-semibold text-ink">{value}</p>
    {children}
    {hint && <p className="text-[11px] text-mute">{hint}</p>}
  </div></Card>
}

function BarList({ rows, valueKey, labelKey, empty }) {
  const max = Math.max(1, ...rows.map(r => r[valueKey]))
  if (!rows.length) return <p className="text-sm text-mute">{empty}</p>
  return <ul className="flex flex-col gap-2">{rows.map(r => <li key={r[labelKey]} className="relative overflow-hidden rounded-md">
    <div className="absolute inset-y-0 left-0 rounded-md bg-forest-50" style={{ width: `${(r[valueKey] / max) * 100}%` }} />
    <div className="relative flex items-center justify-between gap-3 px-2.5 py-1.5 text-sm"><span className="truncate text-ink">{r[labelKey]}</span><span className="shrink-0 font-medium text-ink">{fmt(r[valueKey])}</span></div>
  </li>)}</ul>
}

function DailyChart({ daily }) {
  const max = Math.max(1, ...daily.map(d => d.views))
  const step = Math.ceil(daily.length / 6)
  return <div>
    <div className="flex h-44 items-end gap-[2px]" role="img" aria-label="Daily page views chart">
      {daily.map(d => <div key={d.date} className="group relative flex h-full flex-1 items-end">
        <div className="w-full rounded-t-[3px] bg-forest-600 transition group-hover:bg-forest-900" style={{ height: `${Math.max(d.views ? 3 : 0, (d.views / max) * 100)}%` }} />
        <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-card group-hover:block">
          {shortDate(d.date)}: {fmt(d.views)} views · {fmt(d.visitors)} visitors
        </div>
      </div>)}
    </div>
    <div className="mt-1.5 flex gap-[2px] text-[10px] text-mute">{daily.map((d, i) => <span key={d.date} className="flex-1 overflow-visible whitespace-nowrap">{i % step === 0 ? shortDate(d.date) : ''}</span>)}</div>
  </div>
}

const PRODUCT_COLS = [
  ['name', 'Product', 'text'],
  ['views', 'Page views'],
  ['visitors', 'Unique visitors'],
  ['addToCart', 'Add to cart'],
  ['buyNow', 'Buy now'],
  ['cartRate', 'Cart rate', 'pct'],
  ['orders', 'Orders'],
  ['units', 'Units sold'],
  ['revenue', 'Revenue', 'money'],
  ['conversionRate', 'Conversion', 'pct'],
]

function ProductPerformance({ products, days }) {
  const [sort, setSort] = useState(['views', -1])
  const [q, setQ] = useState('')
  const [hideEmpty, setHideEmpty] = useState(false)
  const [key, dir] = sort
  const rows = products
    .filter(p => !q || p.name.toLowerCase().includes(q.toLowerCase()))
    .filter(p => !hideEmpty || p.views || p.addToCart || p.buyNow || p.orders)
    .sort((a, b) => (typeof a[key] === 'string' ? a[key].localeCompare(b[key]) : a[key] - b[key]) * dir)
  const total = k => products.reduce((sum, p) => sum + (p[k] || 0), 0)
  const cell = (p, [k, , kind]) => kind === 'pct' ? `${p[k]}%` : kind === 'money' ? `₹${fmt(p[k])}` : fmt(p[k])
  const exportCsv = () => {
    const lines = [PRODUCT_COLS.map(c => c[1]).join(','), ...rows.map(p => PRODUCT_COLS.map(([k]) => k === 'name' ? `"${p.name.replace(/"/g, '""')}"` : p[k]).join(','))]
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    Object.assign(document.createElement('a'), { href: url, download: `product-performance-${days}d.csv` }).click()
    URL.revokeObjectURL(url)
  }
  return <Card>
    <div className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="text-lg font-semibold text-ink">Product performance</h3>
          <p className="text-xs text-mute">Page views, button clicks and orders for every product. Click a column to sort.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search product…" aria-label="Search product"
            className="h-9 w-48 rounded-lg border border-line bg-card px-3 text-sm text-ink outline-none focus:border-forest-600" />
          <label className="flex items-center gap-1.5 text-xs text-mute"><input type="checkbox" checked={hideEmpty} onChange={e => setHideEmpty(e.target.checked)} />Only with activity</label>
          <button type="button" onClick={exportCsv} className="h-9 rounded-lg border border-line bg-card px-3 text-xs font-semibold text-ink">Download CSV</button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        {[['Product page views', fmt(total('views'))], ['Add to cart clicks', fmt(total('addToCart'))], ['Buy now clicks', fmt(total('buyNow'))], ['Units sold', fmt(total('units'))]].map(([l, v]) =>
          <div key={l} className="rounded-lg bg-forest-50 px-3 py-2"><p className="text-[11px] text-mute">{l}</p><p className="text-lg font-semibold text-ink">{v}</p></div>)}
      </div>
    </div>
    <div className="max-h-[560px] overflow-auto border-t border-line">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="sticky top-0 z-[1] bg-card text-xs text-mute shadow-[0_1px_0_var(--line)]"><tr>
          {PRODUCT_COLS.map(([k, label, kind]) => <th key={k} className={`px-3 py-2.5 font-semibold ${kind === 'text' ? 'pl-5' : 'text-right'}`}>
            <button type="button" onClick={() => setSort([k, key === k ? -dir : (kind === 'text' ? 1 : -1)])} className="hover:text-ink">
              {label}{key === k ? (dir === -1 ? ' ↓' : ' ↑') : ''}</button></th>)}
        </tr></thead>
        <tbody>{rows.map(p => <tr key={p.id} className="border-t border-line">
          {PRODUCT_COLS.map(col => col[0] === 'name'
            ? <td key="name" className="py-2 pl-5 pr-3"><div className="flex items-center gap-2.5">
                {p.image ? <img src={p.image} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" /> : <div className="h-9 w-9 shrink-0 rounded-md bg-forest-50" />}
                <div className="min-w-0"><p className="truncate font-medium text-ink">{p.name}</p><p className="text-[11px] text-mute">Stock: {p.stock ?? '—'}</p></div></div></td>
            : <td key={col[0]} className={`px-3 py-2 text-right tabular-nums ${p[col[0]] ? 'text-ink' : 'text-mute'}`}>{cell(p, col)}</td>)}
        </tr>)}</tbody>
      </table>
      {!rows.length && <p className="p-5 text-sm text-mute">No products match.</p>}
    </div>
    <p className="px-5 py-3 text-[11px] text-mute">Cart rate = add-to-cart clicks ÷ page views. Conversion = orders ÷ unique visitors. Orders count paid online orders and COD orders that are not cancelled.</p>
  </Card>
}

export default function TrafficAnalytics() {
  const [days, setDays] = useState(30)
  const { data, isLoading, isFetching, error } = useListQuery(`/admin/analytics?days=${days}`, { pollingInterval: 60000 })
  const s = data?.summary || {}, p = data?.previous || {}
  return <section className="flex flex-col gap-3.5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-ink">Website traffic</h2>
        <p className="text-xs text-mute">Visitors on your storefront. Bots are excluded; no personal data is stored.{isFetching && !isLoading ? ' Updating…' : ''}</p></div>
      <div className="flex rounded-lg border border-line bg-card p-0.5" role="group" aria-label="Date range">
        {RANGES.map(([value, label]) => <button key={value} type="button" onClick={() => setDays(value)} aria-pressed={days === value}
          className={`rounded-md px-3 py-1.5 text-xs font-medium ${days === value ? 'bg-forest-600 text-white' : 'text-mute hover:text-ink'}`}>{label}</button>)}
      </div>
    </div>
    {isLoading && <Loading label="Loading traffic…" />}
    {error && <p role="alert" className="text-sm text-red-700">Could not load traffic data. Restart the server if you just updated it.</p>}
    {data && <>
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Live now" value={fmt(data.liveVisitors)} hint="Visitors in the last 5 minutes">
          <span className="flex items-center gap-1.5 text-xs text-forest-600"><span className="h-2 w-2 animate-pulse rounded-full bg-forest-600" />live</span></Stat>
        <Stat label="Unique visitors" value={fmt(s.uniqueVisitors)}><Delta now={s.uniqueVisitors} before={p.uniqueVisitors} /></Stat>
        <Stat label="Page views" value={fmt(s.pageViews)}><Delta now={s.pageViews} before={p.pageViews} /></Stat>
        <Stat label="Sessions" value={fmt(s.sessions)} hint={`${s.pagesPerSession || 0} pages per session`}><Delta now={s.sessions} before={p.sessions} /></Stat>
        <Stat label="Bounce rate" value={`${s.bounceRate || 0}%`} hint="Sessions that saw only one page"><Delta now={s.bounceRate} before={p.bounceRate} invert /></Stat>
      </div>
      <ProductPerformance products={data.products || []} days={days} />
      {days > 1 && <Card title="Daily page views"><DailyChart daily={data.daily || []} /></Card>}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Top pages"><BarList rows={data.topPages || []} labelKey="path" valueKey="views" empty="No page views yet." /><p className="mt-3 text-xs text-mute">Ranked by page views</p></Card>
        <Card title="Traffic sources"><BarList rows={data.topReferrers || []} labelKey="source" valueKey="visitors" empty="No visitors yet." /><p className="mt-3 text-xs text-mute">Visitors by the site that sent them</p></Card>
        <Card title="Devices"><BarList rows={(data.devices || []).map(d => ({ ...d, device: d.device[0].toUpperCase() + d.device.slice(1) }))} labelKey="device" valueKey="visitors" empty="No visitors yet." /></Card>
        <Card title="Browsers"><BarList rows={data.browsers || []} labelKey="browser" valueKey="visitors" empty="No visitors yet." /></Card>
      </div>
    </>}
  </section>
}
