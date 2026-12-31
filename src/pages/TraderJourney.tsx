import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, Briefcase, Building2, ChevronLeft, ChevronRight, Coins, Factory, Gavel, Globe, Handshake, IndianRupee, Layers, Link2, Plug, Zap, type LucideIcon } from 'lucide-react'
import { BarList, Button, C, Chart, Dialog, Donut, FilterButton, KpiStrip, MonthRange, PageBody, Panel, rangeName, Segmented, Select, spread, TablePanel, type Kpi, type Range } from '../components/index.ts'
import * as x from '../data/market-details.ts'
import * as f from '../data/market-full.ts'
import * as t from '../data/market-traders.ts'
import * as m from '../data/market.ts'
import { filterRows, type Filter, type Picks } from '../lib/filters.ts'
import { fmt, sum } from '../lib/format.ts'
import { usePhone, useSize } from '../lib/hooks.ts'
import { DEAL_SOURCE, DEAL_COLUMNS, monthName, pct, useOpen } from './MarketFull.tsx'
import { SOURCE } from './Market.tsx'
import { ComparePop, type CompareGroup } from './Compare.tsx'
import '../trader.css'

export const TRADER_SOURCE = `${SOURCE}, ${m.TRADER_PERIOD}`
export const COLORS: Record<string, string> = { 'Long-term': C[0], DAM: C[1], RTM: C[2], 'Short-term': C[3], 'Intra-State': '#8B6FC0', TAM: '#C2557A', OTC: '#D9A21B', GTAM: '#7BA05B', 'HP-DAM': C[4] }
export const TYPE_LOOK: Record<string, [LucideIcon, string]> = { Utility: [Building2, C[0]], Generator: [Factory, C[1]], 'C&I consumer': [Plug, C[2]], 'Cross-border': [Globe, C[3]], Trader: [Handshake, '#C2557A'], Captive: [Factory, '#8B6FC0'], Other: [Briefcase, C[4]] }
export const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
export const NONE = 'None'
export const PRODUCT_FILTERS: Filter<{ product: string }>[] = [{ id: 'product', label: 'Product', of: (r) => r.product }]
const CLIENT_FILTERS: Filter<t.Client>[] = [{ id: 'status', label: 'New or no longer', of: (c) => c.status, none: 'In both years' }]
export const MANY = { seller: 'sellers', buyer: 'buyers' } as const, ONE = { seller: 'Seller', buyer: 'Buyer' } as const
export const energy = (v: number) => fmt(v, v < 100 ? 1 : 0)
type Analytics = ReturnType<typeof t.analytics>
/** What opens over the page: one product, one client, or the place among all traders. */
type Pop = { kind: 'product'; id: string } | { kind: t.Side; id: string } | { kind: 'compare'; id: string }

/* ---------- Drawings ---------- */
export type Band = { from: string; to: string; value: number }
export type Stop = { name: string; value: number; /** All the rest, in grey. */ rest?: boolean; onOpen?: () => void }
const GAP = 8, BAR = 8, REST = '#AEBDC1'
/** Energy from column to column, each band as thick as its MU. Names are buttons, and pointing at one brings out its bands. */
export function Stream({ columns, bands }: { columns: { label: string; color: string; stops: Stop[] }[]; bands: Band[][] }) {
  const [plot, w, h] = useSize<HTMLDivElement>()
  const [on, setOn] = useState<string | null>(null), id = useId(), step = usePhone() ? 34 : 19
  const side = w > 1100 ? 380 : Math.min(230, w * 0.32), last = columns.length - 1
  const scale = Math.max(0, Math.min(...columns.map((c) => (h - GAP * (c.stops.length - 1)) / sum(c.stops.map((s) => s.value)))))
  const placed = columns.map((c, i) => {
    let y = (h - scale * sum(c.stops.map((s) => s.value)) - GAP * (c.stops.length - 1)) / 2
    const stops = c.stops.map((s) => { const at = { ...s, y, height: s.value * scale }; y += at.height + GAP; return at }), names = spread(stops.map((s) => s.y + s.height / 2), step, h)
    return { ...c, x: side + ((w - 2 * side - BAR) * i) / last, stops: stops.map((s, n) => ({ ...s, at: names[n] })) }
  })
  const used = new Map<string, number>(), take = (key: string, size: number) => { const y = used.get(key) ?? 0; used.set(key, y + size); return y }
  const lit = (i: number, b: Band) => on === null || on === `${i}|${b.from}` || on === `${i + 1}|${b.to}`
  const label = (i: number, s: Stop) => <><span>{s.name}</span><b>{energy(s.value)}</b></>
  return (
    <div className="stream">
      <p aria-hidden>{columns.map((c) => <span key={c.label}>{c.label}</span>)}</p>
      <div ref={plot} onPointerLeave={() => setOn(null)}>
        {w > 0 && h > 0 && <svg width={w} height={h} aria-hidden>
          <defs>{bands.flatMap((_, i) => [false, true].map((rest) => <linearGradient key={`${i}${rest}`} id={`${id}${i}${rest}`} gradientUnits="userSpaceOnUse" x1={placed[i].x} x2={placed[i + 1].x}><stop stopColor={rest && i === 0 ? REST : placed[i].color} /><stop offset="1" stopColor={rest && i > 0 ? REST : placed[i + 1].color} /></linearGradient>))}</defs>
          {bands.flatMap((list, i) => list.map((b) => {
            const a = placed[i].stops.find((s) => s.name === b.from)!, z = placed[i + 1].stops.find((s) => s.name === b.to)!, size = b.value * scale
            const y1 = a.y + take(`o${i}${b.from}`, size), y2 = z.y + take(`i${i + 1}${b.to}`, size), x1 = placed[i].x + BAR, x2 = placed[i + 1].x, mid = (x1 + x2) / 2
            return <path key={`${i}${b.from}${b.to}`} d={`M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}V${y2 + size}C${mid} ${y2 + size} ${mid} ${y1 + size} ${x1} ${y1 + size}Z`} fill={`url(#${id}${i}${!!(a.rest || z.rest)})`} data-off={lit(i, b) ? undefined : ''}><title>{`${b.from} to ${b.to}: ${fmt(b.value, 1)} MU`}</title></path>
          }))}
          {placed.map((c) => c.stops.map((s) => <rect key={c.label + s.name} x={c.x} y={s.y} width={BAR} height={Math.max(2, s.height)} rx={3} fill={s.rest ? REST : c.color} />))}
        </svg>}
        {h > 0 && placed.map((c, i) => c.stops.map((s) => {
          const middle = i > 0 && i < last, style: CSSProperties = middle ? { left: c.x + BAR / 2, top: s.at, translate: '-50% -50%' } : { top: s.at, width: side - 12, ...(i ? { right: 0 } : { left: 0 }) }
          const props = { style, className: middle ? 'hub' : i ? 'end' : 'start', onPointerEnter: () => setOn(middle && c.stops.length === 1 ? null : `${i}|${s.name}`) }
          return s.onOpen ? <button key={c.label + s.name} type="button" title={s.name} {...props} onClick={s.onOpen}>{label(i, s)}</button> : <div key={c.label + s.name} {...props}>{label(i, s)}</div>
        }))}
      </div>
    </div>
  )
}

/** Each product as a line from its lowest to its highest month, with this trader and the others on it. */
export const Ranges = ({ name, rows, digits, onOpen, others = 'Other traders' }: { name: string; others?: string; rows: t.Against[]; digits: number; onOpen: (product: string) => void }) => !rows.length ? <p className="empty">Not filed for this trader.</p> : (
  <div className="tj-ranges">
    <p className="chart-top"><span>₹/kWh</span><span className="tj-key"><i data-me />{name}<i />{others}<u />Lowest to highest month</span></p>
    <ul>{rows.map((r) => {
      const all = [r.mine, r.others, r.low, r.high].filter((v) => v !== null), low = Math.min(...all), wide = Math.max(...all) - low || 1, at = (v: number) => `${((v - low) / wide) * 100}%`
      return (
        <li key={r.product} style={{ '--c': COLORS[r.product] } as CSSProperties}>
          <button type="button" onClick={() => onOpen(r.product)}>{r.product}</button>
          <div aria-hidden><u style={{ left: at(r.low), right: `${100 - ((r.high - low) / wide) * 100}%` }} />{r.others !== null && <i style={{ left: at(r.others) }} />}<i data-me style={{ left: at(r.mine) }} /></div>
          <dl><div><dt>{name}</dt><dd>{fmt(r.mine, 3)}</dd></div><div><dt>Others</dt><dd>{fmt(r.others, 3)}</dd></div><div><dt>Low – high</dt><dd>{fmt(r.low, digits)} – {fmt(r.high, digits)}</dd></div></dl>
        </li>
      )
    })}</ul>
  </div>
)

/** The months that are filed, and all of them as a range. */
const DATES = t.MONTHS.map((_, i) => new Date(Date.UTC(2025, 8 + i)).toISOString().slice(0, 7)), YEAR: Range = { from: DATES[0], to: DATES[11] }
/** The 12 months on one line, and the range of them that the page is for. Its two ends can be pulled, or picked in the calendar beside it. */
function MonthSlider({ rows, range, onChange }: { rows: { month: string; total: number | null }[]; range: Range; onChange: (range: Range) => void }) {
  const max = Math.max(...rows.map((r) => r.total ?? 0)) || 1, from = DATES.indexOf(range.from), to = DATES.indexOf(range.to)
  const thumb = (label: string, value: number, change: (v: number) => void) => <input type="range" min={0} max={11} value={value} aria-label={label} aria-valuetext={monthName(DATES[value])} onChange={(e) => change(+e.target.value)} />
  return (
    <div className="month-slider" style={{ '--from': from / 11, '--to': to / 11 } as CSSProperties}>
      <div>
        <span aria-hidden>{rows.map((r, i) => <i key={r.month} data-on={(i >= from && i <= to) || undefined} style={{ height: `${8 + ((r.total ?? 0) / max) * 92}%` }} />)}</span><u aria-hidden />
        {/* The start is on top in the later half, so that it can still be pulled back where both ends meet. */}
        <div data-first={from > 5 || undefined}>{thumb('First month', from, (v) => onChange({ from: DATES[Math.min(v, to)], to: range.to }))}{thumb('Last month', to, (v) => onChange({ from: range.from, to: DATES[Math.max(v, from)] }))}</div>
      </div>
      <div className="uj-period"><MonthRange months={DATES} value={range} on={from > 0 || to < 11} onChange={onChange} /></div>
    </div>
  )
}

/** A smooth line through the middle of each month, in a box of 120 by 40. */
const curve = (values: number[], top: number) => values.map((v, i) => { const px = i * 10 + 5, py = 38 - (v / top) * 34; return i ? `C${px - 5} ${38 - (values[i - 1] / top) * 34} ${px - 5} ${py} ${px} ${py}` : `M${px} ${py}` }).join('')
/** The total of each month, then a line for each product on its own scale. The figures are of the month under the pointer, or of the months picked. A month picks the month of the page, a product opens. */
function MonthTrends({ trader, range, onRange, onProduct, toggle }: { trader: string; range: Range; onRange: (range: Range) => void; onProduct: (product: string) => void; toggle: ReactNode }) {
  const [picks, setPicks] = useState<Picks>({}), [over, setOver] = useState<number | null>(null)
  const all = useMemo(() => t.shares(trader).map((s) => ({ product: s.product, cells: t.MONTHS.map((_, i) => t.filed.find((c) => c.month === i && t.TRADERS[c.trader] === trader && t.PRODUCTS[c.product] === s.product)?.volume ?? 0) })), [trader])
  const rows = filterRows(all, PRODUCT_FILTERS, picks), totals = t.MONTHS.map((_, i) => sum(rows.map((r) => r.cells[i]))), top = Math.max(...totals) || 1
  const part = range.from !== YEAR.from || range.to !== YEAR.to, one = range.from === range.to, picked = (i: number) => part && DATES[i] >= range.from && DATES[i] <= range.to, counts = (i: number) => (over !== null ? i === over : !part || picked(i))
  const of = (cells: number[]) => sum(cells.filter((_, i) => counts(i))), whole = of(totals)
  const line = (label: ReactNode, cells: number[], plot: ReactNode) => <>{label}<div className="plot">{plot}</div><b>{energy(of(cells))}</b><span>{fmt(pct(of(cells), whole), 1)}%</span></>
  return (
    <Panel title="Volume each month" actions={<><FilterButton title="Volume each month" rows={all} filters={PRODUCT_FILTERS} picks={picks} onChange={setPicks} />{toggle}</>}>
      <div className="tj-trends" style={{ '--rows': rows.length } as CSSProperties} onPointerLeave={() => setOver(null)}>
        <div className="months">{t.MONTHS.map((month, i) => <button key={month} type="button" aria-pressed={picked(i)} aria-label={`${month}, ${energy(totals[i])} MU`} onPointerEnter={() => setOver(i)} onFocus={() => setOver(i)} onBlur={() => setOver(null)} onClick={() => onRange(one && picked(i) ? YEAR : { from: DATES[i], to: DATES[i] })}><span>{month.slice(0, 1)}<i>{month.slice(1, 3)}</i></span><small>{(!i || month.startsWith('Jan')) && `20${month.slice(-2)}`}</small></button>)}</div>
        <header><span>{over !== null ? t.MONTHS[over] : part ? rangeName(range) : '12 months'}</span><small>MU</small><small>Share</small></header>
        <div className="row bars">{line(<strong>All products</strong>, totals, totals.map((v, i) => <i key={i} data-on={counts(i) || undefined} style={{ height: `${(v / top) * 100}%` }} />))}</div>
        {rows.map((r) => { const high = Math.max(...r.cells) || 1, d = curve(r.cells, high); return <div key={r.product} className="row" style={{ '--c': COLORS[r.product] } as CSSProperties}>{line(
          <button type="button" className="tj-dot" onClick={() => onProduct(r.product)}>{r.product}</button>, r.cells,
          <><svg viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden><path d={`${d}V40H5Z`} /><path d={d} /></svg>{r.cells.map((v, i) => (i === over || (one && picked(i))) && <u key={i} style={{ left: `${((i + 0.5) / 12) * 100}%`, top: `${((38 - (v / high) * 34) / 40) * 100}%` }} />)}</>,
        )}</div> })}
      </div>
    </Panel>
  )
}

/* ---------- Popups and side panels ---------- */
function ProductPop({ name, product, month, when, a, onParty, onClose }: { name: string; product: string; month: t.At; when: string; a: Analytics; onParty: (buyer: string) => void; onClose: () => void }) {
  const league = t.league(product, month), i = league.findIndex((r) => r.trader === name), mine = league[i], buyers = a.margins.filter((r) => r.product === product)
  const price = a.price.find((r) => r.product === product), margin = a.margin.find((r) => r.product === product)
  return (
    <Dialog large title={`${product}, ${name}`} kind={when} onClose={onClose}>
      <KpiStrip items={[{ label: 'Volume', value: fmt(mine?.volume, 1), unit: 'MU' }, { label: 'Share of product', value: fmt(mine?.share, 1), unit: '%', sub: mine && `${ordinal(i + 1)} of ${league.length}` }, { label: 'Sale price', value: fmt(mine?.price, 2), unit: '₹/kWh', sub: price ? `others ${fmt(price.others, 2)}` : undefined }, { label: 'Margin', value: fmt(mine?.margin, 3), unit: '₹/kWh', sub: margin ? `others ${fmt(margin.others, 3)}` : undefined }]} />
      <div className="tj-pop">
        <Panel title={`Traders in ${product}`}><BarList unit="MU" total={sum(league.map((r) => r.volume))} items={league.map((r) => ({ label: r.trader, value: r.volume, color: r.trader === name ? COLORS[product] : '#C5D0D3' }))} /></Panel>
        <TablePanel title="Largest buyers" search={false} source={TRADER_SOURCE} rows={buyers} initialSort={{ key: 'volume', dir: -1 }} onOpen={(r) => onParty(r.name)} direct openLabel="Open buyer" columns={[{ key: 'name', label: 'Buyer' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'margin', label: 'Margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} />
      </div>
    </Dialog>
  )
}

/** One buyer or seller of the trader, from the side: what it traded, and who was at the other end. */
function PartySide({ name, side, party, a, onParty, onClose }: { name: string; side: t.Side; party: string; a: Analytics; onParty: (side: t.Side, id: string) => void; onClose: () => void }) {
  const open = useOpen(), c = a[side === 'buyer' ? 'buyers' : 'sellers'].find((r) => r.name === party), all = t.parties[side].find((p) => p.name === party), end = side === 'buyer' ? 'seller' : 'buyer'
  const margins = side === 'buyer' ? a.margins.filter((r) => r.name === party) : [], pairs = a.pairs.filter((p) => p[side] === party), utility = all?.utility
  /** Utilities are filed month by month and trader by trader. Others are not, and their panel is only as high as its rows. */
  const more = useMemo(() => { const found = t.companies.find((q) => q.side === side && q.name === party); return found ? t.company(found.id) : null }, [side, party]), verb = side === 'buyer' ? 'bought' : 'sold'
  const kpis: Kpi[] = [
    ...(c ? [{ label: `Volume with ${name}`, value: energy(c.volume), unit: 'MU', sub: `${fmt(c.share, 1)}% of ${name}` }, ...(c.change === null ? [] : [{ label: 'Change from a year earlier', value: `${c.change > 0 ? '+' : '−'}${energy(Math.abs(c.change))}`, unit: 'MU', tone: c.change > 0 ? 'good' as const : 'bad' as const }])] : []),
    ...(all ? [{ label: 'Volume with all traders', value: energy(more?.volume ?? all.volume), unit: 'MU' }, { label: 'Traders used', value: fmt(more ? new Set(more.used.map((r) => r.trader)).size : all.traders), sub: `main ${all.trader}` }, { label: 'Type', value: all.type, sub: all.state ?? undefined }] : []),
  ]
  const products = margins.length > 0 && <TablePanel title="Products and margin" filters={PRODUCT_FILTERS} search={false} source={TRADER_SOURCE} rows={margins} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'product', label: 'Product', render: (r) => <Dot product={r.product} /> }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'margin', label: 'Margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} />
  const repeat = pairs.length > 0 ? <TablePanel title={`Repeat ${MANY[end]}`} filters={PRODUCT_FILTERS} search={false} source={TRADER_SOURCE} rows={pairs} initialSort={{ key: 'volume', dir: -1 }} onOpen={(p) => onParty(end, p[end])} direct openLabel={`Open ${end}`} columns={[{ key: end, label: ONE[end] }, { key: 'product', label: 'Product', render: (r) => <Dot product={r.product} /> }, { key: 'months', label: 'Months', unit: 'of 12', kind: 'num', render: (r) => <Months n={r.months} product={r.product} /> }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }]} /> : null
  return (
    <Dialog side kind={`${ONE[side]} of ${name}`} title={party} onClose={onClose}>
      <div className="tj-top">
        {kpis.length > 0 && <KpiStrip items={kpis} twoRows />}
        {utility && <Button onClick={() => open('utility', utility)}><span>All trades</span><ArrowRight size={14} aria-hidden /></Button>}
      </div>
      <div className="detail tj-side" data-short={!more || undefined} style={{ '--rows': Math.max(margins.length, pairs.length, 1) } as CSSProperties}>
        {more ? <>
          <div>
            <Panel title={`Volume ${verb}, all traders`}><Chart label={`Volume ${verb}, all traders`} x="month" unit="MU" digits={1} data={more.months.slice(-24).map((r) => ({ month: r.month, volume: r.volume }))} series={[{ key: 'volume', name: 'Volume', color: side === 'buyer' ? C[1] : C[0], type: 'bar' }]} /></Panel>
            {products}
          </div>
          <div>
            {repeat}
            <TablePanel title="Traders used" filters={PRODUCT_FILTERS} search={false} source={TRADER_SOURCE} rows={more.used} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'trader', label: 'Trader' }, { key: 'product', label: 'Product', render: (r) => <Dot product={r.product} /> }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }]} />
          </div>
        </> : <div>{repeat ?? <Panel title={`Repeat ${MANY[end]}`}><p className="empty">Not among the {a.pairs.length || ''} largest repeat pairs.</p></Panel>}{products}</div>}
      </div>
    </Dialog>
  )
}
/** How many of the 12 months were traded. */
export const Months = ({ n, product }: { n: number; product: string }) => <span className="tj-months" style={{ '--c': COLORS[product] } as CSSProperties}><span aria-hidden>{t.MONTHS.map((q, i) => <i key={q} data-on={i < n || undefined} />)}</span>{n}</span>
const Dot = ({ product }: { product: string }) => <span className="tj-dot" style={{ '--c': COLORS[product] } as CSSProperties}>{product}</span>

/* ---------- Two traders side by side ---------- */
/** On phones the list of names is a sheet that is still going back in the history, so the popup waits for it. */
export const openNext = (phone: boolean, then: () => void) => { if (phone) addEventListener('popstate', then, { once: true }); else then() }
function compare(name: string, other: string, month: t.At, range: Range): CompareGroup[] {
  const league = t.league(null, month)
  const pair = [name, other].map((id) => { const at = league.findIndex((l) => l.trader === id); return { row: at < 0 ? null : league[at], rank: at < 0 ? null : `${ordinal(at + 1)} of ${league.length}`, a: t.analytics(id), filed: x.trader(id), shares: t.shares(id, month), prices: PRICES(id, month), months: t.activity(id), deals: f.deals.filter((q) => q.trader.split(', ').includes(id)) } })
  const both = <V,>(of: (p: (typeof pair)[number]) => V): [V, V] => [of(pair[0]), of(pair[1])]
  const volume = (p: (typeof pair)[number], product: string) => p.shares.find((s) => s.product === product)
  const products = [...new Set(pair.flatMap((p) => p.shares.map((s) => s.product)))].sort((p, q) => sum(both((c) => volume(c, q)?.volume ?? 0)) - sum(both((c) => volume(c, p)?.volume ?? 0)))
  return [
    { title: rangeName(range), rows: [
      { label: 'Volume', unit: 'MU', values: both((p) => p.row?.volume ?? null) }, { label: 'Share of all traders', unit: '%', digits: 1, values: both((p) => p.row?.share ?? null) }, { label: 'Rank', values: both((p) => p.rank) },
      { label: 'Sale price', unit: '₹/kWh', digits: 2, values: both((p) => p.row?.price ?? null) }, { label: 'Margin', unit: '₹/kWh', digits: 3, values: both((p) => p.row?.margin ?? null) },
    ] },
    { title: m.TRADER_PERIOD, rows: [
      { label: 'Margin earned', unit: '₹ crore', digits: 1, values: both((p) => p.filed?.marginEarned ?? null) }, { label: 'Sellers', values: both((p) => p.a.sellerCount[0]) }, { label: 'New sellers', values: both((p) => p.a.sellerCount[1]) },
      { label: 'Buyers', values: both((p) => p.a.buyerCount[0]) }, { label: 'New buyers', values: both((p) => p.a.buyerCount[1]) },
    ] },
    { title: `Volume by product, ${rangeName(range)}`, rows: products.map((q) => ({ label: q, unit: 'MU', digits: 1, values: both((p) => volume(p, q)?.volume ?? 0) })) },
    { title: `Share of each product, ${rangeName(range)}`, rows: products.map((q) => ({ label: q, unit: '%', digits: 1, values: both((p) => volume(p, q)?.share ?? 0) })) },
    { title: `Sale price by product, ${rangeName(range)}`, rows: products.map((q) => ({ label: q, unit: '₹/kWh', digits: 2, values: both((p) => p.prices.get(q) ?? null) })).filter((r) => r.values.some((v) => v !== null)) },
    { title: 'Volume by month', rows: t.MONTHS.map((label, i) => ({ label, unit: 'MU', digits: 1, values: both((p) => p.months[i].total) })).filter((_, i) => DATES[i] >= range.from && DATES[i] <= range.to) },
    { title: 'Reverse auctions', rows: [{ label: 'Deals', values: both((p) => p.deals.length) }, { label: 'Allocated', unit: 'MW', digits: 1, values: both((p) => sum(p.deals.map((q) => q.mw ?? 0))) }] },
  ].filter((g) => g.rows.length)
}
/** Sale price of a trader in each product. */
const PRICES = (trader: string, month: t.At) => new Map(t.PRODUCTS.map((product) => [product, t.league(product, month).find((r) => r.trader === trader)?.price ?? null]))

/* ---------- The page ---------- */
const STEPS = ['volume', 'sellers', 'products', 'buyers', 'pairs', 'price', 'margin', 'deals'] as const
type Step = (typeof STEPS)[number]
/** One trader from its sellers to its deals: eight steps on a line, each with its own two panels. */
export function Analytics() {
  const phone = usePhone(), open = useOpen()
  const [name, setName] = useState('NVVN')
  const [at, setAt] = useState(0), [back, setBack] = useState(false), [pops, setPops] = useState<Pop[]>([])
  const [range, setRange] = useState(YEAR), [shape, setShape] = useState<'flow' | 'months'>('flow'), part = range.from !== YEAR.from || range.to !== YEAR.to
  const month = useMemo((): t.At => (part ? [DATES.indexOf(range.from), DATES.indexOf(range.to)] : null), [part, range]), on = part ? `, ${rangeName(range)}` : '', /** For what is only filed for the whole year. */ year12 = part ? `, ${m.TRADER_PERIOD}` : ''
  const step = STEPS[at], go = (i: number) => { setBack(i < at); setAt(i) }
  const push = (p: Pop) => setPops((all) => [...all, p]), close = (i: number) => () => setPops((all) => all.slice(0, i))
  const versus = (id: string) => openNext(phone, () => push({ kind: 'compare', id }))
  const product = (id: string) => push({ kind: 'product', id }), party = (side: t.Side, id: string) => push({ kind: side, id })

  const a = useMemo(() => t.analytics(name), [name]), months = useMemo(() => t.activity(name), [name]), shares = useMemo(() => t.shares(name, month), [name, month]), league = useMemo(() => t.league(null, month), [month]), filed = useMemo(() => x.trader(name), [name])
  const row = league.find((l) => l.trader === name), year = useMemo(() => sum(months.map((r) => r.total ?? 0)), [months]), top = shares[0]
  const deals = useMemo(() => f.deals.filter((q) => q.trader.split(', ').includes(name)), [name])

  const looks: Record<Step, { icon: LucideIcon; label: string; value: string; unit?: string; sub?: string }> = {
    volume: { icon: Zap, label: 'Volume', value: fmt(row?.volume), unit: 'MU', sub: row ? `${fmt(row.share, 1)}%` : 'nothing filed' },
    sellers: { icon: Factory, label: 'Sellers', value: fmt(a.sellerCount[0]), sub: `${a.sellerCount[1]} new` },
    products: { icon: Layers, label: 'Products', value: fmt(shares.length), sub: top && `${top.product} ${fmt(pct(top.volume, sum(shares.map((s) => s.volume))), 1)}%` },
    buyers: { icon: Building2, label: 'Buyers', value: fmt(a.buyerCount[0]), sub: `${a.buyerCount[1]} new` },
    pairs: { icon: Link2, label: 'Repeat pairs', value: a.pairs.length ? `Top ${a.pairs.length}` : '0', sub: a.pairs.length ? `${energy(sum(a.pairs.map((p) => p.volume)))} MU` : undefined },
    price: { icon: IndianRupee, label: 'Sale price', value: fmt(row?.price, 2), unit: '₹/kWh' },
    margin: { icon: Coins, label: 'Margin', value: fmt(row?.margin, 3), unit: '₹/kWh' },
    deals: { icon: Gavel, label: 'Auction deals', value: fmt(deals.length), sub: deals.length ? `${fmt(sum(deals.map((q) => q.mw ?? 0)))} MW` : undefined },
  }
  const prev = at > 0 ? looks[STEPS[at - 1]].label : null, next = at < STEPS.length - 1 ? looks[STEPS[at + 1]].label : null

  /** The largest clients, then all the rest in one. */
  const ends = (side: t.Side): Stop[] => {
    const list = a[side === 'buyer' ? 'buyers' : 'sellers'].slice(0, phone ? 5 : 7), rest = year - sum(list.map((c) => c.volume))
    return [...list.map((c) => ({ name: c.name, value: c.volume, onOpen: () => party(side, c.name) })), ...(rest > year * 0.001 ? [{ name: `Other ${MANY[side]}`, value: rest, rest: true }] : [])]
  }
  const clients = (side: t.Side) => {
    const many = MANY[side], list = a[many]
    return <TablePanel key={many + name} filters={CLIENT_FILTERS} title={`${list.length < a[`${side}Count`][0] ? 'Largest ' : ''}${many}`.replace(/^./, (c) => c.toUpperCase()) + year12} source={TRADER_SOURCE} rows={list} initialSort={{ key: 'volume', dir: -1 }} onOpen={(c) => party(side, c.name)} direct openLabel={`Open ${side}`} columns={[{ key: 'name', label: ONE[side] }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1, bar: { max: list[0]?.volume ?? 1, color: () => (side === 'buyer' ? C[1] : C[0]) } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, ...(a.compared ? [{ key: 'change' as const, label: 'Change', unit: `MU, ${a.compared} months`, kind: 'signed' as const }, { key: 'status' as const, label: 'Status', kind: 'badge' as const }] : [])]} />
  }
  const types = (rows: { label: string; value: number }[]) => <Donut name="Type" valueName="Volume" unit="MU" digits={0} items={rows.map((r) => ({ ...r, color: TYPE_LOOK[r.label]?.[1] ?? { Exchange: '#8B6FC0' }[r.label] ?? '#AEB8C2' }))} />
  const sellerTypes = () => {
    const by = Map.groupBy(a.sellers, (c) => t.parties.seller.find((p) => p.name === c.name)?.type ?? 'Other')
    return [...by].map(([label, rows]) => ({ label, value: sum(rows.map((r) => r.volume)) })).sort((p, q) => q.value - p.value)
  }
  const links = a.pairs.slice(0, phone ? 6 : 10), stops = (side: t.Side): Stop[] => [...Map.groupBy(links, (p) => p[side])].map(([id, rows]) => ({ name: id, value: sum(rows.map((r) => r.volume)), onOpen: () => party(side, id) })).sort((p, q) => q.value - p.value)
  const linked = [...Map.groupBy(links, (p) => `${p.seller}|${p.buyer}`).values()].map((rows) => ({ from: rows[0].seller, to: rows[0].buyer, value: sum(rows.map((r) => r.volume)) }))

  const views: Record<Step, () => [ReactNode, ReactNode?]> = {
    volume: () => {
      const sellers = ends('seller'), buyers = ends('buyer'), toggle = <Segmented label="Show" value={shape} onChange={setShape} options={[{ value: 'flow', label: 'Flow' }, { value: 'months', label: 'Monthly' }]} />
      if (shape === 'flow') return [<Panel title={`Power flow through ${name}${year12}`} unit="MU" actions={toggle}><Stream columns={[{ label: 'Sellers', color: C[0], stops: sellers }, { label: 'Trader', color: '#17343A', stops: [{ name, value: year }] }, { label: 'Buyers', color: C[1], stops: buyers }]} bands={[sellers.map((s) => ({ from: s.name, to: name, value: s.value })), buyers.map((s) => ({ from: name, to: s.name, value: s.value }))]} /></Panel>]
      return [<MonthTrends key={name} trader={name} range={range} onRange={setRange} onProduct={product} toggle={toggle} />]
    },
    sellers: () => [clients('seller'), <Panel title={`${a.sellers.length < a.sellerCount[0] ? `${a.sellers.length} largest sellers` : 'Sellers'} by type`} note={`${a.sellerCount[1]} new, ${a.sellerCount[2]} no longer`}>{types(sellerTypes())}</Panel>],
    products: () => [
      <TablePanel key="products" roomy title={`Share of each product${on}`} search={false} source={TRADER_SOURCE} onOpen={(s) => product(s.product)} direct openLabel="Open product" rows={shares.map((s) => ({ ...s, place: `${ordinal(s.rank)} of ${s.of}` }))} initialSort={{ key: 'volume', dir: -1 }} columns={[
        { key: 'product', label: 'Product' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%, months filed', kind: 'num', digits: 1, bar: { max: 100, color: (s) => COLORS[s.product] } }, { key: 'place', label: 'Rank' },
      ]} />,
      <Panel title={`Products${on}`}><Donut name="Product" valueName="Volume" unit="MU" digits={0} items={shares.map((s) => ({ label: s.product, value: s.volume, color: COLORS[s.product] }))} /></Panel>,
    ],
    buyers: () => [clients('buyer'), <Panel title="Buyers by type" note={`${a.buyerCount[1]} new, ${a.buyerCount[2]} no longer`}>{types(filed?.buyerTypes ?? [])}</Panel>],
    pairs: () => a.pairs.length ? [
      <Panel title={`${links.length} largest pairs`} unit="MU"><Stream columns={[{ label: 'Sellers', color: C[0], stops: stops('seller') }, { label: 'Buyers', color: C[1], stops: stops('buyer') }]} bands={[linked]} /></Panel>,
      <TablePanel key="pairs" filters={PRODUCT_FILTERS} title={`Repeat pairs${year12}`} search={false} source={TRADER_SOURCE} rows={a.pairs} initialSort={{ key: 'volume', dir: -1 }} onOpen={(p) => party('buyer', p.buyer)} direct openLabel="Open buyer" columns={[{ key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, { key: 'product', label: 'Product' }, { key: 'months', label: 'Months', unit: 'of 12', kind: 'num' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }]} />,
    ] : [<Panel title="Repeat pairs"><p className="empty">No repeat pairs filed for this trader.</p></Panel>],
    price: () => {
      const mine = filed?.months.slice(-12) ?? [], rows = mine.map((r) => ({ month: r.month, a: r.price }))
      return [<Panel title="Sale price, same product and months"><Ranges digits={2} name={name} rows={a.price} onOpen={product} /></Panel>,
        <Panel title="Sale price each month"><Chart key={name} label="Sale price each month" x="month" unit="₹/kWh" digits={2} domain={['auto', 'auto']} data={rows} series={[{ key: 'a', name, color: C[0] }]} /></Panel>]
    },
    margin: () => [<Panel title="Margin, same product and months" note={filed?.marginEarned == null ? undefined : `₹${fmt(filed.marginEarned, 1)} crore earned`}><Ranges digits={3} name={name} rows={a.margin} onOpen={product} /></Panel>,
      <TablePanel key="margins" filters={PRODUCT_FILTERS} title="Margin from each buyer" search={false} source={TRADER_SOURCE} rows={a.margins} initialSort={{ key: 'volume', dir: -1 }} onOpen={(r) => party('buyer', r.name)} direct openLabel="Open buyer" columns={[{ key: 'name', label: 'Buyer' }, { key: 'product', label: 'Product' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'margin', label: 'Margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} />],
    deals: () => [deals.length ? <TablePanel key="deals" title="Reverse auction deals" source={DEAL_SOURCE} rows={deals} initialSort={{ key: 'date', dir: -1 }} onOpen={(r) => open('deal', String(r.id))} direct openLabel="Open deal" columns={[...DEAL_COLUMNS, { key: 'delivery', label: 'Delivery status', kind: 'badge' }]} /> : <Panel title="Reverse auction deals"><p className="empty">No reverse auction deals found for this trader.</p></Panel>],
  }
  const slide = (node: ReactNode) => <div key={step} className="tj-slide" data-back={back || undefined}>{node}</div>
  const [left, right] = views[step]()

  const journey = (
    <section className="tj" aria-label={`${name}, step by step`}>
      <header>
        <i aria-hidden><Handshake size={20} /></i>
        <h2>{name}</h2>
        <MonthSlider rows={months} range={range} onChange={setRange} />
        <nav aria-label="Steps">
          <button type="button" disabled={!prev} aria-label={prev ? `Previous: ${prev}` : 'Previous'} onClick={() => go(at - 1)}><ChevronLeft size={18} aria-hidden /></button>
          <button type="button" disabled={!next} aria-label={next ? `Next: ${next}` : 'Next'} onClick={() => go(at + 1)}>{next && <span>{next}</span>}<ChevronRight size={18} aria-hidden /></button>
        </nav>
      </header>
      <ol>{STEPS.map((id, i) => { const { icon: Icon, label, value, unit, sub } = looks[id]; return (
        <li key={id} data-done={i < at || undefined}><button type="button" title={sub && `${label}: ${value} ${unit ?? ''} ${sub}`} aria-current={i === at ? 'step' : undefined} onClick={(e) => { go(i); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) }}>
          <i aria-hidden><Icon size={16} /></i><span>{label}</span><b>{value}{unit && <small> {unit}</small>}{sub && <em>{sub}</em>}</b>
        </button></li>
      ) })}</ol>
    </section>
  )
  const panes = [{ id: 'left', label: looks[step].label, node: slide(left) }, ...(right ? [{ id: 'right', label: 'Details', node: slide(right) }] : [])]
  return (
    <>
      <PageBody
        filtersInHeader kpis={[]} columns={step === 'pairs' ? '7fr 5fr' : step === 'price' || step === 'margin' ? '1fr 1fr' : '7fr 4fr'}
        filters={<><Select label="Trader" value={name} onChange={setName} options={t.TRADERS.map((v) => ({ value: v, label: v }))} /><Select label="Compare with" value={NONE} onChange={(v) => v !== NONE && versus(v)} options={[{ value: NONE, label: 'Compare with none' }, ...t.TRADERS.filter((v) => v !== name).map((v) => ({ value: v, label: `Compare with ${v}` }))]} /></>}
        top={journey} panes={phone ? [{ id: 'journey', label: name, node: journey }, ...panes] : panes}
      />
      {pops.map((p, i) => p.kind === 'product' ? <ProductPop key={i} name={name} product={p.id} month={month} when={part ? rangeName(range) : m.TRADER_PERIOD} a={a} onParty={(id) => party('buyer', id)} onClose={close(i)} />
        : p.kind === 'compare' ? <ComparePop key={i} title="Compare traders" names={[name, p.id]} groups={compare(name, p.id, month, range)} options={t.TRADERS.filter((v) => v !== name).map((v) => ({ value: v, label: v }))} value={p.id} onChange={(id) => setPops((all) => all.with(i, { kind: 'compare', id }))} onClose={close(i)} />
        : <PartySide key={i} name={name} side={p.kind} party={p.id} a={a} onParty={party} onClose={close(i)} />)}
    </>
  )
}
