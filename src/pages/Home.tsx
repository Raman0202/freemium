import { lazy, Suspense, useId, useState, type ReactNode } from 'react'
import { ArrowUpRight, ExternalLink, Leaf, Lock, Activity, Moon, TriangleAlert, Zap } from 'lucide-react'
import { Badge, Button, C, Dialog, DialogTools, FilterPlace, IconButton, InCardHeader, InDialogHeader, KpiStrip, Panel, PlatformTag, Segmented, type Kpi } from '../components/index.ts'
import * as d from '../data/index.ts'
import type { PopupId } from './HomePopups.tsx'
import type { Side } from '../data/market-details.ts'
import { exchangeDays, type Product } from '../data/market-full.ts'
import { auctionNotices, auctionResults, exchangeBlocks, PERIOD, type Auction } from '../data/market.ts'
import { lastChange, type DayChange } from '../lib/change.ts'
import { avg, blockTime, fmt, REPORT_DATE, sum } from '../lib/format.ts'
import { useAccount, useBlock, usePhone, useSize } from '../lib/hooks.ts'
import { Card, DayPlot, StatGrid } from '../mobile/kit.tsx'
import { DAY } from './Atlas.tsx'
import { mw, priceOf } from './Market.tsx'
import OpenAccess, { partiesOf } from './OpenAccess.tsx'
import { DAY_MU, POWER, RE_SHARE } from './Supply.tsx'
import { Greeting } from './Vidyut.tsx'

const go = (to: string) => () => { location.hash = to }

/* ---------- Power supply position ---------- */
const LOAD = POWER.map((p) => p.actual), EVENING = LOAD.slice(72, 88) // 18:00 to 22:00
const peakAt = (v: number[], from = 0) => `at ${blockTime(from + v.indexOf(Math.max(...v)))}`
const SUPPLY: Kpi[] = [
  { icon: Zap, label: 'Energy met', value: fmt(DAY_MU.demand), unit: 'MU', sub: REPORT_DATE },
  { icon: Activity, label: 'Peak demand', value: fmt(Math.max(...LOAD) / 1000, 1), unit: 'GW', sub: peakAt(LOAD) },
  { icon: Moon, label: 'Evening peak', value: fmt(Math.max(...EVENING) / 1000, 1), unit: 'GW', sub: peakAt(EVENING, 72) },
  { icon: Leaf, label: 'Renewable share', value: fmt(RE_SHARE, 1), unit: '%' },
  { icon: TriangleAlert, label: 'Peak shortage', value: fmt(sum(d.demandStates.map((s) => s.shortage))), unit: 'MW' },
]

/* ---------- Collective: the exchange markets ---------- */
const PRODUCTS = ['DAM', 'RTM', 'GDAM'] as const
const DATES = [...new Set(exchangeDays.map((r) => r.date))].sort().slice(-7)
const dayName = (iso: string) => `${+iso.slice(8, 10)} Dec`
/** Seven days of one market over all exchanges: price weighted by volume, ₹/MWh, and volume, MU. */
const week = (p: Product) => DATES.map((date) => {
  const rows = exchangeDays.filter((r) => r.date === date && r.product === p && r.price !== null), volume = sum(rows.map((r) => r.cleared))
  return { price: volume ? sum(rows.map((r) => r.price! * r.cleared)) / volume : null, volume }
})
const WEEKS = Object.fromEntries(PRODUCTS.map((p) => [p, week(p)])) as Record<Product, ReturnType<typeof week>>

const By = ({ change }: { change: DayChange }) => <span className="px-by"><i aria-hidden>{change.by < 0 ? '▼' : '▲'}</i><span className="sr">{change.by < 0 ? 'down' : 'up'} </span>{fmt(Math.abs(change.pct ?? 0), 1)}%</span>

/** The price of each block, ₹/MWh: the forecast of tomorrow, or for GDAM, which has none, the average day. */
type Curve = { title: string; line: number[]; before?: number[]; band?: [number, number][] }
const curveOf = (p: Product): Curve => {
  if (p === 'GDAM') return { title: `GDAM average day, ${PERIOD}`, line: exchangeBlocks.map((b) => b.GDAM) }
  const rows = d.prices[p]
  return { title: `${p} price forecast`, line: rows.map((r) => r.forecast * 1000), before: rows.map((r) => r.previous * 1000), band: rows.map((r) => [r.low * 1000, r.high * 1000]) }
}
const CAP_PRICE = d.PRICE_CAP * 1000, PAD = { l: 34, r: 10, t: 22, b: 20 }, TIP = { w: 190, h: 124 }
function PriceCurve({ market }: { market: Product }) {
  const { title, line, before, band } = curveOf(market)
  const [ref, w, h] = useSize<HTMLDivElement>()
  const [on, setOn] = useState<number | null>(null)
  const id = useId(), peak = line.indexOf(Math.max(...line))
  const x = (b: number) => PAD.l + (b / 95) * (w - PAD.l - PAD.r), y = (v: number) => PAD.t + (1 - v / CAP_PRICE) * (h - PAD.t - PAD.b)
  const path = (v: number[]) => v.map((p, b) => `${b ? 'L' : 'M'}${x(b).toFixed(1)} ${y(p).toFixed(1)}`).join('')
  /** Beside the point, or on a narrow chart with no room there, over or under it. */
  const tipAt = (px: number, py: number) => Math.max(px, w - px) < TIP.w + 14
    ? { left: Math.max(0, Math.min(px - TIP.w / 2, w - TIP.w)), top: py > TIP.h + 10 ? py - TIP.h - 10 : py + 12 }
    : { top: Math.max(0, Math.min(py - 20, h - TIP.h)), ...(px > w / 2 ? { right: w - px + 14 } : { left: px + 14 }) }
  return (
    <div className="px-curve">
      <p><b>{title}</b></p>
      <div ref={ref} role="img" aria-label={`${title}: average ₹${fmt(avg(line))}, lowest ₹${fmt(Math.min(...line))}, highest ₹${fmt(line[peak])} per MWh at ${blockTime(peak)}`}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOn(Math.max(0, Math.min(95, Math.round(((((e.clientX - r.left) / r.width) * w - PAD.l) / (w - PAD.l - PAD.r)) * 95)))) }} onPointerLeave={() => setOn(null)}>
        {w > 0 && h > 60 && <svg width={w} height={h} aria-hidden>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--line)" stopOpacity=".32" /><stop offset="1" stopColor="var(--line)" stopOpacity="0" /></linearGradient></defs>
          {[0, 5000, 10000].map((v) => <g key={v}><line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} className="grid" /><text x={PAD.l - 8} y={y(v)} dy=".35em" textAnchor="end">{v / 1000}k</text></g>)}
          {[0, 24, 48, 72, 95].map((b) => <text key={b} x={x(b)} y={h - 4} textAnchor={b === 0 ? 'start' : b === 95 ? 'end' : 'middle'}>{b === 95 ? '24:00' : blockTime(b)}</text>)}
          {band && <path className="band" d={`${path(band.map((r) => r[1]))}${band.map((r, b) => `L${x(b).toFixed(1)} ${y(r[0]).toFixed(1)}`).reverse().join('')}Z`} />}
          <path d={`${path(line)}L${x(95)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={`url(#${id})`} />
          {before && <path className="before" d={path(before)} />}
          <path className="line" d={path(line)} />
          {on !== null && <><line x1={x(on)} x2={x(on)} y1={y(line[on])} y2={y(0)} className="drop" /><circle cx={x(on)} cy={y(line[on])} r="5" /></>}
        </svg>}
        {on !== null && <div className="tip" aria-hidden style={tipAt(x(on), y(line[on]))}>
          <p>{blockTime(on)}–{blockTime(on + 1)}<small>Block {on + 1}</small></p>
          <div><i style={{ background: 'var(--line)' }} />{before ? 'Forecast' : 'Average'}<strong>₹{fmt(line[on])}</strong></div>
          {before && <div><i style={{ background: 'var(--old)' }} />Previous day<strong>₹{fmt(before[on])}</strong></div>}
          {band && <div><i style={{ background: 'var(--range)' }} />Range<strong>₹{fmt(band[on][0])}–{fmt(band[on][1])}</strong></div>}
          <small>per MWh</small>
        </div>}
      </div>
      <ul className="px-key"><li>{before ? 'Forecast' : 'Average'}</li>{before && <><li className="before">Previous day</li><li className="band">Range</li></>}</ul>
    </div>
  )
}
const MarketToggle = (props: { value: Product; onChange: (p: Product) => void }) => <Segmented label="Market" {...props} options={PRODUCTS.map((x) => ({ value: x, label: x }))} />
/** The page's lead: the exchange price, its volume, and the shape of the day. */
function Exchange({ market, onMarket, onOpen }: { market: Product; onMarket: (p: Product) => void; onOpen: () => void }) {
  const price = WEEKS[market].map((x) => x.price), volume = WEEKS[market].map((x) => x.volume), p = lastChange(price)!, v = lastChange(volume)!
  const phone = usePhone(), pick = <MarketToggle value={market} onChange={onMarket} />
  if (phone) {
    const { title, line, before, band } = curveOf(market)
    return (
      <Card title="Power Exchange" onOpen={onOpen}>
        {pick}
        <dl className="px-tiles">
          <div><dt>Clearing price (MCP), {dayName(DATES.at(-1)!)}</dt><dd><b>₹{fmt(p.to)}</b> /MWh</dd><dd><By change={p} /> vs {dayName(DATES.at(-2)!)}</dd></div>
          <div><dt>Cleared volume</dt><dd><b>{fmt(v.to, 1)}</b> MU</dd><dd><By change={v} /> vs {dayName(DATES.at(-2)!)}</dd></div>
          <div><dt>7-day average</dt><dd><b>₹{fmt(p.average)}</b> /MWh</dd></div>
        </dl>
        <h3 className="m-sub">{title}</h3>
        <DayPlot key={market} label={title} unit="₹/MWh" ticks={[0, 2500, 5000, 7500, CAP_PRICE]} height={230}
          traces={[...(before ? [{ name: 'Previous day', color: C[4], values: before, dashed: true }] : []), { name: before ? 'Forecast' : 'Average', color: C[1], values: line, band, bandName: 'Range' }]} />
      </Card>
    )
  }
  return (
    <section className="px" aria-label="Power exchange">
      <header><h2>Power Exchange</h2>{pick}<IconButton label="Open Power Exchange" icon={ExternalLink} aria-haspopup="dialog" onClick={onOpen} /></header>
      <div className="px-body">
        <dl>
          <div className="px-lead"><dt>Clearing price (MCP), {dayName(DATES.at(-1)!)}</dt><dd><b>₹{fmt(p.to)}</b>/MWh</dd><dd><By change={p} /> vs {dayName(DATES.at(-2)!)}</dd></div>
          <div><dt>Cleared volume (MCV)</dt><dd><b>{fmt(v.to, 1)}</b>MU</dd><dd><By change={v} /> vs {dayName(DATES.at(-2)!)}</dd></div>
          <div className="px-seven"><dt>7-day average price</dt><dd><b>₹{fmt(p.average)}</b>/MWh</dd></div>
        </dl>
        <PriceCurve market={market} />
      </div>
    </section>
  )
}
/** Largest buyers to the left and sellers to the right of one middle line. */
function Sides({ market }: { market: Product }) {
  const buy = partiesOf(market, 'buyers', 5), sell = partiesOf(market, 'sellers', 5), top = Math.max(...[...buy, ...sell].map((p) => p.energy))
  const side = (name: string, rows: typeof buy) => <section aria-label={name}><h3>{name} <small>MU</small></h3><ul>{rows.map((p) => <li key={p.name}><i style={{ width: `${(p.energy / top) * 100}%` }} aria-hidden /><p title={p.name}>{p.name}</p><b>{fmt(p.energy, p.energy < 10 ? 1 : 0)}</b></li>)}</ul></section>
  return <div className="sides">{side('Buyers', buy)}{side('Sellers', sell)}</div>
}

/* ---------- Change drivers ---------- */
// The daily figures of each utility sit in the largest data file, so this card fills in after the page.
const Drivers = lazy(() => import('./Drivers.tsx'))
const HomePopup = lazy(() => import('./HomePopups.tsx'))
const wait = <p className="empty">Loading…</p>

/* ---------- Bilateral ---------- */
const AuctionRow = ({ a }: { a: Auction }) => (
  <li><PlatformTag name={a.platform} /><p><b>{a.buyer}</b><small>{a.delivery}</small></p><strong>{a.allocated === null ? fmt(a.required) : mw(a.allocated)} <small>MW</small>{a.price !== null && <small>₹{priceOf(a)}/kWh</small>}</strong>{a.price === null && <Badge>{a.status}</Badge>}</li>
)
function Tam() {
  const block = useBlock(), now = DAY[block]
  return <p className="tam"><span>Term-ahead (TAM)</span><b>₹{fmt(now.prices.TAM, 2)}</b>/kWh<b>{fmt(now.volumes.TAM)}</b>MW</p>
}
function Bilateral() {
  const [show, setShow] = useState<'result' | 'notice'>('result')
  // An award first: an auction that sold nothing says less.
  const rows = show === 'result' ? auctionResults.filter((a) => a.allocated) : auctionNotices
  return (
    <div className="home-stack">
      <Tam />
      <div className="home-row"><p>Reverse auctions</p><InCardHeader><Segmented label="Reverse auctions" value={show} onChange={setShow} options={[{ value: 'result', label: 'Result' }, { value: 'notice', label: 'Notice' }]} /></InCardHeader></div>
      <ul className="home-auctions">{rows.slice(0, 4).map((a) => <AuctionRow key={a.platform + a.no} a={a} />)}</ul>
    </div>
  )
}

/* ---------- Hydro reservoirs ---------- */
const LARGEST = d.reservoirs.toSorted((a, b) => b.live - a.live).slice(0, 5), LIVE = sum(d.reservoirs.map((r) => r.live)), CAP = sum(d.reservoirs.map((r) => r.cap))
const Hydro = () => (
  <div className="home-stack">
    <p className="water"><b>{fmt((LIVE / CAP) * 100)}%</b><span>{fmt(LIVE, 1)} of {fmt(CAP, 1)} BCM</span></p>
    <ul className="h-tanks">{LARGEST.map((r) => <li key={r.reservoir} title={`${r.reservoir}, ${r.state}: ${fmt(r.pct)}% full, normal ${fmt(r.normal)}%`}><b>{fmt(r.pct)}%</b><div aria-hidden><i style={{ height: `${r.pct}%` }} /><em style={{ bottom: `${r.normal}%` }} /></div><span>{r.reservoir}</span></li>)}</ul>
  </div>
)

/** A card with its toggle in its header, beside the button that opens it. */
function HomePanel({ id, title, onOpen, children }: { id: string; title: string; onOpen: () => void; children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  return (
    <Panel className={`h-${id}`} title={title} actions={<><div ref={setSlot} className="home-slot" /><IconButton label={`Open ${title}`} icon={ExternalLink} aria-haspopup="dialog" onClick={onOpen} /></>}>
      <DialogTools value={slot}><FilterPlace value={null}>{children}</FilterPlace></DialogTools>
    </Panel>
  )
}

/** Where a login leads: the day in the power market on one screen. Every card opens the page behind it. */
export default function Home() {
  const phone = usePhone(), { account, level } = useAccount(), name = account?.name ?? 'Guest'
  const [market, setMarket] = useState<Product>('DAM')
  const [side, setSide] = useState<Side>('buyer')
  const [popup, setPopup] = useState<PopupId | null>(null)
  const cards: { id: PopupId; title: string; to: string; node: ReactNode }[] = [
    { id: 'sides', title: `Top ${market} Buyers and Sellers`, to: '#/market/buyers', node: <Sides market={market} /> },
    { id: 'gna', title: 'Top Buyer-Seller', to: '#/market/summary', node: <OpenAccess /> },
    { id: 'drivers', title: 'Change Drivers', to: side === 'buyer' ? '#/market/buyers' : '#/market/sellers', node: <Suspense fallback={wait}><Drivers side={side} onSide={setSide} /></Suspense> },
    { id: 'bilateral', title: 'Bilateral', to: '#/market/auctions', node: <Bilateral /> },
    { id: 'hydro', title: 'Hydro Reservoirs', to: '#/atlas/reservoir', node: <Hydro /> },
  ]
  const top = <div className="home-top"><Greeting name={name} mark />{!phone && <KpiStrip items={SUPPLY} />}</div>, lead = <Exchange market={market} onMarket={setMarket} onOpen={() => setPopup('exchange')} />
  const shown = popup === 'exchange' ? { title: 'Power Exchange', to: '#/market/exchange' } : cards.find((c) => c.id === popup)
  const dialog = popup && shown && (
    <Dialog large title={shown.title} onClose={() => setPopup(null)}>
      <InDialogHeader>{popup === 'exchange' && <MarketToggle value={market} onChange={setMarket} />}<Button variant="soft" icon={level === 1 ? Lock : ArrowUpRight} title={level === 1 ? 'Premium' : undefined} onClick={() => { location.replace(shown.to); setPopup(null) }}>Full View</Button></InDialogHeader>
      <Suspense fallback={wait}><HomePopup id={popup} market={market} side={side} onSide={setSide} /></Suspense>
    </Dialog>
  )
  // On a phone the largest buyers and sellers follow the exchange card, whose market they share.
  if (phone) return <>{top}{lead}{cards.toSorted((a, b) => +(b.id === 'sides') - +(a.id === 'sides')).map((c) => <Card key={c.id} title={c.title} onOpen={() => setPopup(c.id)}><FilterPlace value={null}>{c.node}</FilterPlace></Card>)}<Card title="Power Supply Position" onOpen={go('#/atlas')}><StatGrid items={SUPPLY} /></Card>{dialog}</>
  return <>
    <div className="home">
      {top}
      <div className="home-grid">{lead}{cards.map((c) => <HomePanel key={c.id} id={c.id} title={c.title} onOpen={() => setPopup(c.id)}>{c.node}</HomePanel>)}</div>
    </div>
    {dialog}
  </>
}
