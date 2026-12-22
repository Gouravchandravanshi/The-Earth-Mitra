import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Card, Loading, Modal } from './ui.jsx'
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

const fmtTime = d => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const fmtDuration = sec => sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`
const capital = v => v ? v[0].toUpperCase() + v.slice(1) : v

function RangePicker({ days, setDays }) {
  return <div className="flex rounded-lg border border-line bg-card p-0.5" role="group" aria-label="Date range">
    {RANGES.map(([value, label]) => <button key={value} type="button" onClick={() => setDays(value)} aria-pressed={days === value}
      className={`rounded-md px-3 py-1.5 text-xs font-medium ${days === value ? 'bg-forest-600 text-white' : 'text-mute hover:text-ink'}`}>{label}</button>)}
  </div>
}

function ColumnChart({ rows, labelKey, valueKey, label }) {
  const max = Math.max(1, ...rows.map(r => r[valueKey]))
  return <div>
    <div className="flex h-32 items-end gap-[3px]" role="img" aria-label={label}>
      {rows.map(r => <div key={r[labelKey]} className="group relative flex h-full flex-1 items-end">
        <div className="w-full rounded-t-[3px] bg-forest-600 group-hover:bg-forest-900" style={{ height: `${Math.max(r[valueKey] ? 3 : 0, (r[valueKey] / max) * 100)}%` }} />
        <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-card group-hover:block">{r[labelKey]}: {fmt(r[valueKey])} views</div>
      </div>)}
    </div>
    <div className="mt-1.5 flex gap-[3px] text-[10px] text-mute">{rows.map(r => <span key={r[labelKey]} className="flex-1 text-center">{r[labelKey]}</span>)}</div>
  </div>
}

function Funnel({ steps }) {
  const top = Math.max(1, steps[0]?.sessions || 0)
  return <ol className="flex flex-col gap-2.5">{steps.map((s, i) => {
    const prev = i ? steps[i - 1].sessions : null
    return <li key={s.step}>
      <div className="mb-1 flex items-center justify-between text-sm"><span className="text-ink">{i + 1}. {s.step}</span>
        <span className="font-medium text-ink">{fmt(s.sessions)} <span className="text-xs font-normal text-mute">{Math.round((s.sessions / top) * 100)}%{prev ? ` · ${Math.round((s.sessions / prev) * 100)}% of previous step` : ''}</span></span></div>
      <div className="h-2.5 overflow-hidden rounded-full bg-forest-50"><div className="h-full rounded-full bg-forest-600" style={{ width: `${(s.sessions / top) * 100}%` }} /></div>
    </li>
  })}</ol>
}

function Overview({ data, days }) {
  const s = data.summary || {}, p = data.previous || {}
  return <>
    <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      <Stat label="Live now" value={fmt(data.liveVisitors)} hint="Visitors in the last 5 minutes">
        <span className="flex items-center gap-1.5 text-xs text-forest-600"><span className="h-2 w-2 animate-pulse rounded-full bg-forest-600" />live</span></Stat>
      <Stat label="Unique visitors" value={fmt(s.uniqueVisitors)} hint={`${fmt(data.newVisitors)} new · ${fmt(data.returningVisitors)} returning`}><Delta now={s.uniqueVisitors} before={p.uniqueVisitors} /></Stat>
      <Stat label="Page views" value={fmt(s.pageViews)} hint={`${s.pagesPerSession || 0} pages per session`}><Delta now={s.pageViews} before={p.pageViews} /></Stat>
      <Stat label="Sessions" value={fmt(s.sessions)} hint={`Average visit: ${fmtDuration(data.avgSessionSeconds || 0)}`}><Delta now={s.sessions} before={p.sessions} /></Stat>
      <Stat label="Bounce rate" value={`${s.bounceRate || 0}%`} hint="Sessions that saw only one page"><Delta now={s.bounceRate} before={p.bounceRate} invert /></Stat>
      <Stat label="Signed-in customers" value={fmt(data.signedInCustomers)} hint="Visitors who were logged in to their account" />
      <Stat label="Orders" value={fmt(data.funnel?.[4]?.sessions)} hint="Paid online + COD, not cancelled" />
      <Stat label="Visit → order" value={`${s.sessions ? Math.round(((data.funnel?.[4]?.sessions || 0) / s.sessions) * 1000) / 10 : 0}%`} hint="Orders ÷ sessions" />
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <Card title="Shopping funnel"><Funnel steps={data.funnel || []} /><p className="mt-3 text-xs text-mute">How many visits reached each step. The biggest drop shows where shoppers leave.</p></Card>
      <Card title="Live now: pages being viewed">{data.livePages?.length ? <BarList rows={data.livePages} labelKey="path" valueKey="visitors" empty="" /> : <p className="text-sm text-mute">Nobody is on the site right now.</p>}</Card>
    </div>
    {days > 1 && <Card title="Daily page views"><DailyChart daily={data.daily || []} /></Card>}
    <div className="grid gap-5 xl:grid-cols-2">
      <Card title="Busiest hours (IST)"><ColumnChart rows={(data.hourly || []).map(h => ({ label: String(h.hour), views: h.views }))} labelKey="label" valueKey="views" label="Page views by hour" /></Card>
      <Card title="Busiest days"><ColumnChart rows={data.weekday || []} labelKey="day" valueKey="views" label="Page views by weekday" /></Card>
      <Card title="Top pages"><BarList rows={data.topPages || []} labelKey="path" valueKey="views" empty="No page views yet." /><p className="mt-3 text-xs text-mute">Ranked by page views</p></Card>
      <Card title="Landing pages"><BarList rows={data.landingPages || []} labelKey="path" valueKey="sessions" empty="No visits yet." /><p className="mt-3 text-xs text-mute">The first page people open (sessions)</p></Card>
      <Card title="Traffic sources"><BarList rows={data.topReferrers || []} labelKey="source" valueKey="visitors" empty="No visitors yet." /><p className="mt-3 text-xs text-mute">Visitors by the site that sent them</p></Card>
      <Card title="Campaigns (UTM links)">{data.campaigns?.length
        ? <BarList rows={data.campaigns.map(c => ({ label: [c.source, c.medium, c.campaign].filter(Boolean).join(' / '), visitors: c.visitors }))} labelKey="label" valueKey="visitors" empty="" />
        : <p className="text-sm text-mute">No campaign visits yet. Share links like <code className="rounded bg-forest-50 px-1">theearthmitrafarmers.com/?utm_source=instagram&amp;utm_campaign=diwali</code> to see which post brings visitors.</p>}</Card>
      <Card title="Devices"><BarList rows={(data.devices || []).map(d => ({ ...d, device: capital(d.device) }))} labelKey="device" valueKey="visitors" empty="No visitors yet." /></Card>
      <Card title="Browsers"><BarList rows={data.browsers || []} labelKey="browser" valueKey="visitors" empty="No visitors yet." /></Card>
    </div>
  </>
}

function JourneyModal({ visitorId, onClose }) {
  const { data, isLoading, error } = useListQuery(`/admin/analytics/visitors/${visitorId}`)
  const label = e => e.type === 'add_to_cart' ? `Added to cart: ${e.product?.name}` : e.type === 'buy_now' ? `Clicked Buy now: ${e.product?.name}` : e.product ? `Viewed product: ${e.product.name}` : `Opened ${e.path}`
  let lastSession = null
  return <Modal open onClose={onClose} side title={data?.user ? data.user.name : 'Guest visitor'}>
    {isLoading && <Loading label="Loading journey…" />}
    {error && <p role="alert" className="text-sm text-red-700">Could not load this visitor.</p>}
    {data && <div className="flex flex-col gap-4 text-sm">
      {data.user ? <div className="rounded-lg bg-forest-50 p-3"><p className="font-semibold text-ink">{data.user.name}</p><p className="text-xs text-mute">{[data.user.email, data.user.phone].filter(Boolean).join(' · ')}</p>
        <NavLink to={`/customers/${data.user.id}`} className="mt-1 inline-block text-xs font-semibold text-forest-600">Open customer →</NavLink></div>
        : <p className="rounded-lg bg-forest-50 p-3 text-xs text-mute">This visitor was not signed in, so their name is not known. Browser ID: {data.visitorId.slice(0, 8)}</p>}
      {data.orders?.length > 0 && <div><p className="mb-1.5 text-xs font-semibold text-ink">Orders</p><ul className="flex flex-col gap-1.5">{data.orders.map(o => <li key={o._id} className="flex justify-between rounded-md border border-line px-2.5 py-1.5 text-xs"><span>{fmtTime(o.createdAt)} · {o.items?.map(i => `${i.name} ×${i.qty}`).join(', ')}</span><span className="font-semibold">₹{fmt(o.totalAmount)}</span></li>)}</ul></div>}
      <div><p className="mb-1.5 text-xs font-semibold text-ink">Activity (newest first, {data.events.length} events)</p>
        <ol className="flex flex-col">{data.events.map((e, i) => {
          const newSession = e.sessionId !== lastSession; lastSession = e.sessionId
          return <li key={i}>{newSession && <p className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-mute">Visit · {capital(e.device)} · {e.browser}{e.source ? ` · from ${e.source}` : ''}</p>}
            <div className="flex gap-2.5 border-l-2 border-line py-1 pl-3"><span className="w-28 shrink-0 text-[11px] text-mute">{fmtTime(e.at)}</span><span className={e.type === 'pageview' ? 'text-ink' : 'font-semibold text-forest-600'}>{label(e)}</span></div></li>
        })}</ol></div>
    </div>}
  </Modal>
}

function Visitors({ days }) {
  const [filter, setFilter] = useState('all'), [q, setQ] = useState(''), [open, setOpen] = useState(null)
  const { data, isLoading, error } = useListQuery(`/admin/analytics/visitors?days=${days}&filter=${filter}`, { pollingInterval: 60000 })
  const rows = (data?.visitors || []).filter(v => !q || [v.user?.name, v.user?.email, v.user?.phone].some(x => x?.toLowerCase().includes(q.toLowerCase())))
  return <Card>
    <div className="flex flex-wrap items-end justify-between gap-3 p-5">
      <div><h3 className="text-lg font-semibold text-ink">Visitors</h3>
        <p className="text-xs text-mute">Signed-in customers show their name; everyone else is a Guest. Click a row to see the full journey.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, email, phone…" aria-label="Search visitors" className="h-9 w-56 rounded-lg border border-line bg-card px-3 text-sm text-ink outline-none focus:border-forest-600" />
        <div className="flex rounded-lg border border-line p-0.5">{[['all', 'All visitors'], ['customers', 'Signed-in only']].map(([v, l]) =>
          <button key={v} type="button" onClick={() => setFilter(v)} aria-pressed={filter === v} className={`rounded-md px-3 py-1.5 text-xs font-medium ${filter === v ? 'bg-forest-600 text-white' : 'text-mute'}`}>{l}</button>)}</div>
      </div>
    </div>
    {isLoading && <Loading label="Loading visitors…" />}
    {error && <p role="alert" className="px-5 pb-5 text-sm text-red-700">Could not load visitors.</p>}
    {data && <div className="max-h-[620px] overflow-auto border-t border-line">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="sticky top-0 bg-card text-xs text-mute shadow-[0_1px_0_var(--line)]"><tr>
          {['Visitor', 'Last seen', 'Last page', 'Visits', 'Pages', 'Products', 'Cart clicks', 'Device', 'Came from'].map(h => <th key={h} className="px-3 py-2.5 font-semibold first:pl-5">{h}</th>)}</tr></thead>
        <tbody>{rows.map(v => <tr key={v.visitorId} onClick={() => setOpen(v.visitorId)} className="cursor-pointer border-t border-line hover:bg-forest-50">
          <td className="py-2 pl-5 pr-3">{v.user ? <><p className="font-medium text-ink">{v.user.name}</p><p className="text-[11px] text-mute">{v.user.phone || v.user.email}</p></> : <p className="text-mute">Guest · {v.visitorId.slice(0, 6)}</p>}</td>
          <td className="px-3 py-2 text-xs text-ink">{fmtTime(v.lastSeen)}</td>
          <td className="max-w-[180px] truncate px-3 py-2 text-xs text-ink">{v.lastPath}</td>
          <td className="px-3 py-2 tabular-nums">{v.sessions}</td>
          <td className="px-3 py-2 tabular-nums">{v.views}</td>
          <td className="px-3 py-2 tabular-nums">{v.productsViewed}</td>
          <td className={`px-3 py-2 tabular-nums ${v.cartClicks ? 'font-semibold text-forest-600' : ''}`}>{v.cartClicks}</td>
          <td className="px-3 py-2 text-xs">{capital(v.device)} · {v.browser}</td>
          <td className="px-3 py-2 text-xs">{v.source}</td>
        </tr>)}</tbody>
      </table>
      {!rows.length && <p className="p-5 text-sm text-mute">No visitors in this period.</p>}
    </div>}
    <p className="px-5 py-3 text-[11px] text-mute">Latest 200 visitors in the selected period. Your own admin browsing is not counted.</p>
    {open && <JourneyModal visitorId={open} onClose={() => setOpen(null)} />}
  </Card>
}

const TABS = [['overview', 'Overview'], ['products', 'Products'], ['visitors', 'Visitors']]

export function AnalyticsPage() {
  const [days, setDays] = useState(30), [tab, setTab] = useState('overview')
  const { data, isLoading, isFetching, error } = useListQuery(`/admin/analytics?days=${days}`, { pollingInterval: 60000, skip: tab === 'visitors' })
  return <div className="flex flex-col gap-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-[24px] font-semibold text-ink">Website analytics</h1>
        <p className="text-sm text-mute">Live data from your storefront. Bots and your own admin visits are excluded.{isFetching && !isLoading ? ' Updating…' : ''}</p></div>
      <RangePicker days={days} setDays={setDays} />
    </div>
    <div className="flex gap-1 border-b border-line" role="tablist">{TABS.map(([v, l]) =>
      <button key={v} role="tab" aria-selected={tab === v} type="button" onClick={() => setTab(v)}
        className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === v ? 'border-forest-600 text-forest-600' : 'border-transparent text-mute hover:text-ink'}`}>{l}</button>)}</div>
    {tab !== 'visitors' && isLoading && <Loading label="Loading analytics…" />}
    {tab !== 'visitors' && error && <p role="alert" className="text-sm text-red-700">Could not load analytics. Check that the server is running.</p>}
    {tab === 'overview' && data && <Overview data={data} days={days} />}
    {tab === 'products' && data && <ProductPerformance products={data.products || []} days={days} />}
    {tab === 'visitors' && <Visitors days={days} />}
  </div>
}

// Small summary for the main dashboard, linking to the full Analytics page.
export default function TrafficAnalytics() {
  const { data, isLoading, error } = useListQuery('/admin/analytics?days=30', { pollingInterval: 60000 })
  const s = data?.summary || {}, p = data?.previous || {}
  return <section className="flex flex-col gap-3.5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-ink">Website traffic · last 30 days</h2><p className="text-xs text-mute">Visitors on your storefront</p></div>
      <NavLink to="/analytics" className="text-sm font-semibold text-forest-600">Open full analytics →</NavLink>
    </div>
    {isLoading && <Loading label="Loading traffic…" />}
    {error && <p role="alert" className="text-sm text-red-700">Could not load traffic data.</p>}
    {data && <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      <Stat label="Live now" value={fmt(data.liveVisitors)} hint="Visitors in the last 5 minutes" />
      <Stat label="Unique visitors" value={fmt(s.uniqueVisitors)}><Delta now={s.uniqueVisitors} before={p.uniqueVisitors} /></Stat>
      <Stat label="Page views" value={fmt(s.pageViews)}><Delta now={s.pageViews} before={p.pageViews} /></Stat>
      <Stat label="Bounce rate" value={`${s.bounceRate || 0}%`}><Delta now={s.bounceRate} before={p.bounceRate} invert /></Stat>
    </div>}
  </section>
}
