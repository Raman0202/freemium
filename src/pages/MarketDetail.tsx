import { useState, type CSSProperties, type JSX, type ReactNode } from 'react'
import { ArrowRight, Building2, CalendarCheck, CalendarDays, CircleCheck, FileText, Gavel, Hash, Link2, TriangleAlert, Zap, type LucideIcon } from 'lucide-react'
import { BarList, Button, C, Chart, Dialog, InDialogHeader, KpiStrip, Legend, Panel, PlatformTag, Segmented, TablePanel, type BarItem, type Column, type Kpi } from '../components/index.ts'
import * as d from '../data/index.ts'
import * as x from '../data/market-details.ts'
import * as f from '../data/market-full.ts'
import * as m from '../data/market.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { usePhone } from '../lib/hooks.ts'
import { StatGrid } from '../mobile/kit.tsx'
import { PRODUCT_COLOR, SOURCE, ZONES } from './Market.tsx'
import { ACCESS_COLOR, ACCESS_SOURCE, AUCTION_BUYERS, day, DEAL_COLUMNS, MarketTag, pct, RegionTag, SHAPE_LOOK, STEP_LOOK, useOpen, WINDOW_LOOK, type Kind, type Open } from './MarketFull.tsx'
import { REGION_COLOR, SourceTiles, type Tile } from './Supply.tsx'

const TRADER_SOURCE = `${SOURCE}, ${m.TRADER_PERIOD}`
const digits = (v: number) => (v < 10 ? 2 : v < 100 ? 1 : 0)
type Tab = { id: string; label: string; /** A number after the label. */ n?: number; node: ReactNode; /** Tiles over the cards of `node`. */ top?: ReactNode; /** One table, over the whole height. */ table?: boolean }
/** Key figures over tabs. A tab with nothing in it is left out. */
function Sheet({ kpis, tags, tabs, links = [] }: { kpis: Kpi[]; tags?: ReactNode; tabs: Tab[]; /** Other panels, as buttons beside the tabs. */ links?: Link[] }) {
  const shown = tabs.filter((t) => t.n !== 0), [at, setAt] = useState(shown[0].id), tab = shown.find((t) => t.id === at)!
  const tools = <InDialogHeader>{tags}</InDialogHeader>
  const pick = shown.length > 1 && <Segmented label="Details" value={at} onChange={setAt} options={shown.map((t) => ({ value: t.id, label: t.n ? `${t.label} (${fmt(t.n)})` : t.label }))} />
  if (usePhone()) return <div className="m-stack">{tools}<StatGrid items={kpis} />{pick && <div className="detail-tabs">{pick}</div>}<Links to={links} />{tab.top}{tab.node}</div>
  return (
    <>
      {tools}
      <KpiStrip items={kpis} twoRows />
      {(pick || links.length > 0) && <div className="detail-tabs">{pick}<Links to={links} /></div>}
      <div key={tab.id} className={tab.table ? 'detail detail-table' : 'detail'}>{tab.top}{tab.table ? tab.node : <div className="detail-cards">{tab.node}</div>}</div>
    </>
  )
}

const TITLES = f.accessBlocks.map((b) => b.title)
/** A top for the axis that leaves the names of the hours clear of the line, at four even steps. */
const headroom = (max: number) => { const step = (max * 1.15) / 4, ten = 10 ** Math.floor(Math.log10(step || 1)); return 4 * ten * [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * ten >= step)! }
/** MW through the average day, one line for each `load`. */
const DayChart = ({ title = 'Average day', lines }: { title?: string; lines: { name: string; color: string; load: number[] }[] }) => (
  <Panel title={title} className="wide">
    <Chart label={`${title}, MW in each block`} unit="MW" x="time" zones={ZONES} domain={[0, headroom(Math.max(...lines.flatMap((l) => l.load)))]} digits={lines.some((l) => Math.max(...l.load) >= 100) ? 0 : 1}
      data={f.accessBlocks.map((b, i) => ({ time: b.time, title: TITLES[i], ...Object.fromEntries(lines.map((l) => [l.name, l.load[i]])) }))}
      series={lines.map((l) => ({ key: l.name, name: l.name, color: l.color, type: lines.length > 1 ? 'line' as const : 'soft' as const }))} />
  </Panel>
)
const DaysChart = ({ lines }: { lines: { name: string; color: string; days: number[] }[] }) => (
  <Panel title="Energy each day">
    <Chart label="Energy each day" unit="MU" x="day" digits={digits(Math.max(...lines.flatMap((l) => l.days)))} data={f.accessDays.map((r, i) => ({ day: r.day, ...Object.fromEntries(lines.map((l) => [l.name, l.days[i]])) }))} series={lines.map((l) => ({ key: l.name, name: l.name, color: l.color, type: 'bar' as const }))} />
  </Panel>
)
/** The largest parts of a total, each with its share. */
const Shares = ({ title, items, total, unit = 'MU', top = 6 }: { title: string; items: BarItem[]; total: number; unit?: string; top?: number }) => (
  <Panel title={title}>{items.length ? <BarList unit={unit} digits={digits} total={total} items={items.slice(0, top)} /> : <p className="empty">None</p>}</Panel>
)
const regionLabel = (e: x.End) => (e.exchange ? x.EXCHANGE : e.region ? d.REGION_NAME[e.region] : x.UNSTATED)
const REGION_BY_NAME = Object.fromEntries(d.REGIONS.map((r) => [d.REGION_NAME[r], r])) as Record<string, d.Region | undefined>
const byMarket = (rows: x.Trade[]) => x.split(rows, (t) => t.market).map((r) => ({ ...r, color: ACCESS_COLOR[r.label as f.AccessMarket] }))
const byHours = (rows: x.Trade[]) => x.split(rows, (t) => t.hours).map((r) => ({ ...r, color: SHAPE_LOOK[r.label][1] }))
const byRegion = (rows: x.Trade[], side: x.Side, open: Open) => x.split(rows, (t) => regionLabel(t[side])).map((r) => { const id = REGION_BY_NAME[r.label]; return { ...r, color: id ? REGION_COLOR[id] : C[4], onOpen: id && (() => open('region', id)) } })
const byApplicant = (rows: x.Trade[], open: Open) => x.split(rows, (t) => t.applicant).map((r) => ({ ...r, onOpen: () => open('applicant', r.label) }))
const isExchange = (t: x.Trade) => t.seller.exchange || t.buyer.exchange
const other = (side: x.Side): x.Side => (side === 'seller' ? 'buyer' : 'seller')

/** Energy and average load in the four parts of the day. */
const DayTiles = ({ load, days = 10 }: { load: number[]; /** Days the load is the average of. */ days?: number }) => {
  const parts = { Night: [[0, 24], [88, 96]], Morning: [[24, 40]], Solar: [[40, 72]], Evening: [[72, 88]] }, all = sum(load) || 1
  return <SourceTiles slim items={f.windows.map((w): Tile => {
    const in_ = parts[w.name as keyof typeof parts].flatMap(([a, b]) => load.slice(a, b)), energy = (sum(in_) / 4000) * days
    return { id: w.name, label: w.name, icon: WINDOW_LOOK[w.name][0], color: WINDOW_LOOK[w.name][1], value: fmt(energy, digits(energy)), share: pct(sum(in_), all), facts: [['Hours', w.hours, ''], ['Average', fmt(sum(in_) / in_.length, digits(sum(in_) / in_.length)), 'MW']] }
  })} />
}

type Ranked = { name: string; region: d.Region | null; markets: string; n: number; energy: number; share: number }
/** Everyone on the other end, or every applicant. */
function PartyTable({ title, rows, kind }: { title: string; rows: x.Trade[]; kind: x.Side | 'applicant' }) {
  const open = useOpen(), total = x.energyOf(rows)
  const ends = new Map(rows.map((t) => (kind === 'applicant' ? [t.applicant, null] : [t[kind].name, t[kind]])))
  const list = x.split(rows, (t) => (kind === 'applicant' ? t.applicant : t[kind].name)).map((r): Ranked => ({ name: r.label, region: ends.get(r.label)?.region ?? null, markets: f.MARKETS.filter((k) => r.markets.has(k)).join(', '), n: r.n, energy: r.value, share: pct(r.value, total) }))
  return <TablePanel title={title} source={ACCESS_SOURCE} rows={list} initialSort={{ key: 'energy', dir: -1 }} onOpen={(r) => open(ends.get(r.name)?.exchange ? 'applicant' : kind, r.name)} direct openLabel="Open" columns={[
    { key: 'name', label: kind === 'applicant' ? 'Applicant' : kind === 'seller' ? 'Seller' : 'Buyer' }, ...(kind === 'applicant' ? [] : [{ key: 'region', label: 'Region', kind: 'mono', render: (r: Ranked) => <RegionTag id={r.region} /> } as Column<Ranked>]),
    { key: 'markets', label: 'Markets', kind: 'mono' }, { key: 'n', label: 'Schedules', kind: 'num' }, { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 2, bar: { max: list[0]?.energy ?? 1, color: (r) => (r.region ? REGION_COLOR[r.region] : C[0]) } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 },
  ]} />
}
const DealTable = ({ rows, hide }: { rows: f.Deal[]; hide?: 'seller' | 'buyer' }) => {
  const open = useOpen()
  return <TablePanel title="Reverse auction deals" source={`${SOURCE}, results ${f.DEAL_PERIOD}`} rows={rows} initialSort={{ key: 'date', dir: -1 }} onOpen={(r) => open('deal', String(r.id))} direct openLabel="Open deal" columns={[...DEAL_COLUMNS.filter((c) => c.key !== hide && c.key !== 'product'), { key: 'delivery', label: 'Delivery status', kind: 'badge' }]} />
}

/* ---------- Open access ---------- */
function PartySheet({ side, id }: { side: x.Side; id: string }) {
  const open = useOpen(), p = x.party(side, id)
  if (!p) return <Missing />
  const to = other(side), verb = side === 'seller' ? 'Sold' : 'Bought', average = (p.energy * 1000) / 240
  const bilateral = p.rows.filter((t) => !isExchange(t)), deals = f.deals.filter((q) => (side === 'seller' ? q.seller : q.wbes) === id), color = side === 'seller' ? C[0] : C[1]
  const people = x.split(p.rows, (t) => t[to].name).length, applicants = x.split(bilateral, (t) => t.applicant).length
  return (
    <Sheet
      tags={<><RegionTag id={p.region} /><MarketTag id={p.market} /></>}
      kpis={[
        { label: verb, value: x.mu(p.energy), unit: 'MU', sub: m.PERIOD }, { label: `Share of all ${verb.toLowerCase()}`, value: fmt(p.share, 2), unit: '%' }, { label: 'Rank', value: fmt(p.rank), sub: `of ${p.of} ${side}s` },
        { label: 'Highest block', value: fmt(p.peak, digits(p.peak)), unit: 'MW', sub: p.peakAt }, { label: 'Average load', value: fmt(average, digits(average)), unit: 'MW' }, { label: 'Load factor', value: p.peak ? fmt(Math.min(100, pct(average, p.peak))) : '—', unit: p.peak ? '%' : undefined },
      ]}
      tabs={[
        { id: 'over', label: 'Overview', top: <DayTiles load={p.load} />, node: <>
          <DayChart lines={[{ name: verb, color, load: p.load }]} /><DaysChart lines={[{ name: verb, color, days: p.days }]} />
          <Shares title="Markets" items={byMarket(p.rows)} total={p.energy} /><Shares title="Hours of the schedules" items={byHours(p.rows)} total={p.energy} />
          <Shares title={side === 'seller' ? 'Sells to' : 'Buys from'} items={byRegion(p.rows, to, open)} total={p.energy} top={7} />
        </> },
        { id: 'other', label: side === 'seller' ? 'Buyers' : 'Sellers', n: people, table: true, node: <PartyTable title={side === 'seller' ? `Buyers from ${id}` : `Sellers to ${id}`} rows={p.rows} kind={to} /> },
        { id: 'applicants', label: 'Applicants', n: applicants, table: true, node: <PartyTable title="Applicants on bilateral schedules" rows={bilateral} kind="applicant" /> },
        { id: 'deals', label: 'Auction deals', n: deals.length, table: true, node: <DealTable rows={deals} hide={side} /> },
      ]}
    />
  )
}

type StateRow = { state: string; sold: number; bought: number; net: number; position: string }
function AreaSheet({ by, id }: { by: 'region' | 'state'; id: string }) {
  const open = useOpen(), s = x.area(by, id, 'seller'), b = x.area(by, id, 'buyer'), sold = x.energyOf(s.rows), bought = x.energyOf(b.rows), net = sold - bought
  if (!sold && !bought) return <Missing />
  const lines = [{ name: 'Sold', color: C[0], load: s.load, days: s.days }, { name: 'Bought', color: C[1], load: b.load, days: b.days }]
  // A region lists its states. A state lists the states it trades with.
  const value = (rows: x.Trade[], side: x.Side) => new Map(x.split(rows.filter((t) => !t[side].exchange), (t) => t[side].state).map((r) => [r.label, r.value]))
  const out = by === 'region' ? value(s.rows, 'seller') : value(s.rows, 'buyer'), in_ = by === 'region' ? value(b.rows, 'buyer') : value(b.rows, 'seller')
  const states = [...new Set([...out.keys(), ...in_.keys()])].map((state): StateRow => { const a = out.get(state) ?? 0, c = in_.get(state) ?? 0; return { state, sold: a, bought: c, net: a - c, position: a >= c ? 'Net seller' : 'Net buyer' } }).sort((p, q) => q.sold + q.bought - p.sold - p.bought)
  const max = Math.max(...states.flatMap((r) => [r.sold, r.bought]), 0.01)
  const elsewhere = (rows: x.Trade[], side: x.Side) => (by === 'region' ? byRegion(rows, side, open).filter((r) => r.label !== d.REGION_NAME[id as d.Region]) : byRegion(rows, side, open))
  return (
    <Sheet
      kpis={[
        { label: 'Sold', value: x.mu(sold), unit: 'MU', sub: `${fmt(pct(sold, f.access.energy), 1)}% of all` }, { label: 'Bought', value: x.mu(bought), unit: 'MU', sub: `${fmt(pct(bought, sum(f.buyers.map((q) => q.energy))), 1)}% of all` },
        { label: net < 0 ? 'Net buyer' : 'Net seller', value: x.mu(Math.abs(net)), unit: 'MU', sub: `${fmt(pct(Math.abs(net), sold + bought), 1)}% of its trade` }, { label: 'Sellers', value: fmt(s.parties.length) }, { label: 'Buyers', value: fmt(b.parties.length) }, { label: 'From reverse auctions', value: fmt(sum(s.parties.map((q) => q.linked ?? 0)), 1), unit: 'MU' },
      ]}
      tabs={[
        { id: 'over', label: 'Overview', node: <>
          <DayChart lines={lines} /><DaysChart lines={lines} />
          <Shares title={by === 'region' ? 'Sells to other regions' : 'Sells to'} items={elsewhere(s.rows, 'buyer')} total={sold} /><Shares title={by === 'region' ? 'Buys from other regions' : 'Buys from'} items={elsewhere(b.rows, 'seller')} total={bought} />
          <Shares title="Largest sellers" items={s.parties.map((q) => ({ label: q.name, value: q.energy, onOpen: () => open('seller', q.name) }))} total={sold} />
          <Shares title="Sold in" items={byMarket(s.rows)} total={sold} /><Shares title="Bought in" items={byMarket(b.rows)} total={bought} />
          <Shares title="Largest buyers" items={b.parties.map((q) => ({ label: q.name, value: q.energy, color: C[1], onOpen: () => open('buyer', q.name) }))} total={bought} />
          <Shares title="Applicants, sold" items={byApplicant(s.rows, open)} total={sold} /><Shares title="Applicants, bought" items={byApplicant(b.rows, open)} total={bought} />
        </> },
        { id: 'sellers', label: 'Sellers', n: s.parties.length, table: true, node: <PartyTable title="Sellers" rows={s.rows} kind="seller" /> },
        { id: 'buyers', label: 'Buyers', n: b.parties.length, table: true, node: <PartyTable title="Buyers" rows={b.rows} kind="buyer" /> },
        { id: 'states', label: by === 'region' ? 'States' : 'Trades with', n: states.length, table: true, node: (
          <TablePanel title={by === 'region' ? 'States of the region' : 'States it trades with'} source={ACCESS_SOURCE} rows={states} initialSort={{ key: 'sold', dir: -1 }} onOpen={(r) => open('state', r.state)} direct openLabel="Open state" columns={[
            { key: 'state', label: 'State' }, { key: 'sold', label: by === 'region' ? 'Sold' : 'Sold to it', unit: 'MU', kind: 'num', digits: 1, bar: { max, color: () => C[0] } }, { key: 'bought', label: by === 'region' ? 'Bought' : 'Bought from it', unit: 'MU', kind: 'num', digits: 1, bar: { max, color: () => C[1] } }, { key: 'net', label: 'Net', unit: 'MU', kind: 'signed' }, { key: 'position', label: 'Position', kind: 'mono' },
          ]} />
        ) },
      ]}
    />
  )
}

type Pair = { seller: string; buyer: string; n: number; energy: number; share: number }
function RouteSheet({ id }: { id: string }) {
  const open = useOpen(), r = x.route(id)
  if (!r) return <Missing />
  const total = r.energy, base = r.by === 'state' ? sum(f.stateRoutes.map((q) => q.value)) : r.from === r.to ? m.flow.bilateral - m.flow.interRegional : m.flow.interRegional
  const pairs = x.split(r.rows, (t) => `${t.seller.name}|${t.buyer.name}`).map((p): Pair => { const [seller, buyer] = p.label.split('|'); return { seller, buyer, n: p.n, energy: p.value, share: pct(p.value, total) } })
  return (
    <Sheet
      tags={r.by === 'region' && <><RegionTag id={r.from as d.Region} /><ArrowRight size={13} aria-hidden /><RegionTag id={r.to as d.Region} /></>}
      kpis={[{ label: 'Energy', value: x.mu(total), unit: 'MU', sub: m.PERIOD }, { label: 'Share', value: fmt(pct(total, base), 1), unit: '%', sub: r.by === 'state' ? 'of state routes' : r.from === r.to ? 'of trade within regions' : 'of trade between regions' }, { label: 'Average flow', value: fmt((total * 1000) / 240, digits((total * 1000) / 240)), unit: 'MW' }, { label: 'Schedules', value: fmt(r.n) }, { label: 'Seller and buyer pairs', value: fmt(pairs.length) }]}
      tabs={[
        { id: 'over', label: 'Overview', node: <>
          <DayChart lines={[{ name: 'Flow', color: C[0], load: r.load }]} /><DaysChart lines={[{ name: 'Flow', color: C[0], days: r.days }]} />
          <Shares title="Markets" items={byMarket(r.rows)} total={total} /><Shares title="Hours of the schedules" items={byHours(r.rows)} total={total} /><Shares title="Applicants" items={byApplicant(r.rows, open)} total={total} />
          <Shares title="Sellers" items={x.split(r.rows, (t) => t.seller.name).map((q) => ({ ...q, onOpen: () => open('seller', q.label) }))} total={total} /><Shares title="Buyers" items={x.split(r.rows, (t) => t.buyer.name).map((q) => ({ ...q, color: C[1], onOpen: () => open('buyer', q.label) }))} total={total} />
        </> },
        { id: 'pairs', label: 'Pairs', n: pairs.length, table: true, node: <TablePanel title="Seller and buyer pairs" source={ACCESS_SOURCE} rows={pairs} initialSort={{ key: 'energy', dir: -1 }} onOpen={(p) => open('seller', p.seller)} direct openLabel="Open seller" columns={[{ key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, { key: 'n', label: 'Schedules', kind: 'num' }, { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 2, bar: { max: pairs[0].energy } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }]} /> },
      ]}
    />
  )
}

function ApplicantSheet({ id }: { id: string }) {
  const open = useOpen(), rows = x.trades.filter((t) => t.applicant.toLowerCase() === id.toLowerCase()), total = x.energyOf(rows)
  if (!rows.length) return <Missing />
  const sellers = x.split(rows.filter((t) => !t.seller.exchange), (t) => t.seller.name), buyers = x.split(rows.filter((t) => !t.buyer.exchange), (t) => t.buyer.name)
  return (
    <Sheet
      kpis={[{ label: 'Energy', value: x.mu(total), unit: 'MU', sub: m.PERIOD }, { label: 'Schedules', value: fmt(sum(rows.map((t) => t.n))) }, { label: 'Sellers', value: fmt(sellers.length) }, { label: 'Buyers', value: fmt(buyers.length) }]}
      tabs={[
        { id: 'over', label: 'Overview', node: <>
          <Shares title="Markets" items={byMarket(rows)} total={total} /><Shares title="Hours of the schedules" items={byHours(rows)} total={total} /><Shares title="Seller regions" items={byRegion(rows, 'seller', open)} total={total} top={7} />
          <Shares title="Largest sellers" items={sellers.map((q) => ({ ...q, onOpen: () => open('seller', q.label) }))} total={total} /><Shares title="Largest buyers" items={buyers.map((q) => ({ ...q, color: C[1], onOpen: () => open('buyer', q.label) }))} total={total} /><Shares title="Buyer regions" items={byRegion(rows, 'buyer', open)} total={total} top={7} />
        </> },
        { id: 'sellers', label: 'Sellers', n: sellers.length, table: true, node: <PartyTable title="Sellers" rows={rows} kind="seller" /> }, { id: 'buyers', label: 'Buyers', n: buyers.length, table: true, node: <PartyTable title="Buyers" rows={rows} kind="buyer" /> },
      ]}
    />
  )
}

/** Buttons to the panels of those named here. */
type Link = [kind: Kind, id: string, label: string]
const Links = ({ to }: { to: Link[] }) => { const open = useOpen(); return to.length ? <div className="detail-links">{to.map(([kind, id, label]) => <Button key={kind + id} onClick={() => open(kind, id)}><span title={label}>{label}</span><ArrowRight size={13} aria-hidden /></Button>)}</div> : null }
const partyLinks = (seller: string, buyer: string): [Kind, string, string][] => [...(x.party('seller', seller) ? [['seller', seller, `Seller: ${seller}`] as [Kind, string, string]] : []), ...(x.party('buyer', buyer) ? [['buyer', buyer, `Buyer: ${buyer}`] as [Kind, string, string]] : [])]

function ScheduleSheet({ id }: { id: string }) {
  const s = f.schedules[+id], load = x.scheduleLoad(+id), active = load.filter((v) => v > 0), pair = x.trades.filter((t) => t.seller.name === s.seller && t.buyer.name === s.buyer), total = x.energyOf(pair)
  return (
    <Sheet
      tags={<MarketTag id={s.market} />}
      links={[...partyLinks(s.seller, s.buyer), ...(s.trader && x.applicantNames.has(s.trader) ? [['applicant', s.trader, `Trader: ${s.trader}`] as [Kind, string, string]] : [])]}
      kpis={[{ label: 'Energy', value: fmt(s.energy, 2), unit: 'MU', sub: day(s.date, true) }, { label: 'Highest block', value: fmt(s.peak), unit: 'MW', sub: TITLES[load.indexOf(Math.max(...load))] }, { label: 'Average load', value: fmt(sum(active) / active.length), unit: 'MW' }, { label: 'Hours', value: s.hours, sub: `${active.length} of 96 blocks` }, { label: 'Trader', value: s.trader ?? '—' }]}
      tabs={[{ id: 'over', label: 'Overview', top: <DayTiles load={load} days={1} />, node: <>
        <DayChart title="Load in each block" lines={[{ name: 'Load', color: ACCESS_COLOR[s.market], load }]} />
        <Shares title={`All trade of this pair, ${m.PERIOD}`} items={byMarket(pair)} total={total} />
      </> }]}
    />
  )
}

/* ---------- Auctions and deals ---------- */
const AUCTION_SOURCE = `${SOURCE}, ${m.AUCTION_PERIOD}`
const AUCTION_COLUMNS: Column<(typeof m.auctions)[number]>[] = [
  { key: 'date', label: 'Auction date', kind: 'mono' }, { key: 'platform', label: 'Platform', kind: 'mono', render: (a) => <PlatformTag name={a.platform} /> }, { key: 'product', label: 'Product' }, { key: 'delivery', label: 'Delivery' }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num' }, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'price', label: 'Lowest price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'status', label: 'Status', kind: 'badge' },
]
/** Whether each offer won. Only DEEP names the winners; elsewhere an offer is within the highest price that won. Null without a result. */
const wonBy = (bids: x.Bid[], price: number | null) => {
  const deep = bids.some((b) => b.awarded !== null)
  return { names: deep ? ['Awarded', 'Not awarded'] : ['Within price', 'Over price'], won: (b: x.Bid) => (deep ? !!b.awarded : price === null ? null : b.price <= price + 1e-6) }
}
/** The cheapest offers, those that won in a stronger colour. */
function Offers({ bids, price, total }: { bids: x.Bid[]; price: number | null; total: number }) {
  const { names, won } = wonBy(bids, price), top = bids.slice(0, 6), max = Math.max(...top.map((b) => b.mw)) || 1
  return (
    <Panel title={bids.length > top.length ? `Cheapest ${top.length} of ${bids.length} offers` : 'Offers'} actions={won(bids[0]) !== null && <Legend series={[{ name: names[0], color: C[0], type: 'bar' }, { name: names[1], color: '#A6C6CA', type: 'bar' }]} />}>
      <ol className="offers">{top.map((b, i) => (
        <li key={i} className={won(b) === false ? 'lost' : undefined}>
          <i>{b.rank}</i><span><b>₹{fmt(b.price, 2)}</b> /kWh</span><div><i style={{ width: `${(b.mw / max) * 100}%` }} /></div><span><b>{fmt(b.mw, 1)}</b> MW</span><small>{fmt(pct(b.mw, total), 1)}%</small>
        </li>
      ))}</ol>
    </Panel>
  )
}
function BidTable({ bids, price }: { bids: x.Bid[]; /** Highest price that won, ₹/kWh. */ price: number | null }) {
  const deep = bids.some((b) => b.awarded !== null), { names, won } = wonBy(bids, price)
  const rows = bids.map((b) => ({ ...b, result: names[won(b) ? 0 : 1] }))
  return <TablePanel title="Offers, cheapest first" search={false} source={AUCTION_SOURCE} rows={rows} initialSort={{ key: 'price', dir: 1 }} columns={[
    { key: 'rank', label: 'Offer', kind: 'mono' }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'mw', label: 'Offered', unit: 'MW', kind: 'num', digits: 1, bar: { max: Math.max(...bids.map((b) => b.mw)) } }, ...(deep ? [{ key: 'awarded' as const, label: 'Awarded', unit: 'MW', kind: 'num' as const, digits: 1 }] : []), ...(deep || price !== null ? [{ key: 'result' as const, label: 'Result', kind: 'mono' as const }] : []),
  ]} />
}
function AuctionSheet({ id }: { id: string }) {
  const a = m.auctions.find((q) => q.no === id)!, bids = x.bidsOf(id), deals = x.dealsIn(id), offered = sum(bids.map((b) => b.mw))
  const open = useOpen(), others = m.auctions.filter((q) => q.buyer === a.buyer && q.no !== a.no), wonAt = a.allocated ? a.priceTo ?? a.price : null
  const facts: [label: string, value: string, icon: LucideIcon, color: string][] = [
    ['Auction number', a.no, Hash, C[4]], ['Buyer', a.buyer, Building2, C[0]], ['Auction date', `${day(a.date.slice(0, 10), true)}, ${a.date.slice(11)}`, CalendarDays, C[1]], ['Product', a.product, Zap, C[2]], ['Delivery', a.delivery, CalendarCheck, '#8B6FC0'],
  ]
  return (
    <Sheet
      tags={<PlatformTag name={a.platform} />}
      links={[['auctionBuyer', a.buyer, `All auctions of ${a.buyer}`]]}
      kpis={[
        { label: 'Required', value: fmt(a.required), unit: 'MW' }, ...(a.allocated === null ? [] : [{ label: 'Allocated', value: fmt(a.allocated, 1), unit: 'MW', sub: `${fmt(pct(a.allocated, a.required))}% filled` }]),
        ...(a.price ? [{ label: 'Price', value: a.priceTo && a.priceTo !== a.price ? `${fmt(a.price, 2)}–${fmt(a.priceTo, 2)}` : fmt(a.price, 2), unit: '₹/kWh' }] : []), ...(offered ? [{ label: 'Offered', value: fmt(offered, 1), unit: 'MW', sub: `${bids.length} offers` }] : []), { label: 'Status', value: a.status },
      ]}
      tabs={[
        { id: 'over', label: 'Overview', node: <div className="auction-view">
          <div className="auction-top">
            <Panel title="Auction"><dl className="auction-facts">{facts.map(([label, value, Icon, color]) => <div key={label} style={{ '--c': color } as CSSProperties}><i aria-hidden><Icon size={16} /></i><dt>{label}</dt><dd>{value}</dd></div>)}</dl></Panel>
            {bids.length > 0 && <Offers bids={bids} price={wonAt} total={offered} />}
          </div>
          {others.length > 0 && <TablePanel title={`Other auctions of ${a.buyer}`} search={false} source={AUCTION_SOURCE} rows={others} initialSort={{ key: 'date', dir: -1 }} onOpen={(q) => open('auction', q.no)} direct openLabel="Open auction" columns={AUCTION_COLUMNS} />}
        </div> },
        { id: 'bids', label: 'Offers', n: bids.length, table: true, node: <BidTable bids={bids} price={wonAt} /> },
        { id: 'deals', label: 'Deals', n: deals.length, table: true, node: <DealTable rows={deals} hide="buyer" /> },
      ]}
    />
  )
}
function AuctionBuyerSheet({ id }: { id: string }) {
  const open = useOpen(), rows = m.auctions.filter((a) => a.buyer === id), known = AUCTION_BUYERS.find((b) => b.buyer === id)
  if (!rows.length) return <Missing />
  const results = rows.filter((a) => a.allocated !== null), won = results.filter((a) => a.allocated! > 0), allocated = sum(won.map((a) => a.allocated!)), required = sum(rows.map((a) => a.required)), asked = sum(results.map((a) => a.required))
  const by = m.PLATFORMS.map((p) => ({ label: p, value: sum(rows.filter((a) => a.platform === p).map((a) => a.required)), got: sum(won.filter((a) => a.platform === p).map((a) => a.allocated!)) })).filter((p) => p.value)
  return (
    <Sheet
      tags={by.map((p) => <PlatformTag key={p.label} name={p.label} />)}
      kpis={[{ label: 'Auctions', value: fmt(rows.length), sub: m.AUCTION_PERIOD }, { label: 'Required', value: fmt(required), unit: 'MW' }, { label: 'Allocated', value: fmt(allocated), unit: 'MW' }, { label: 'Fill rate', value: asked ? fmt(pct(allocated, asked), 1) : '—', unit: asked ? '%' : undefined, sub: `${results.length} with a result` }, ...(known?.price ? [{ label: 'Average price', value: fmt(known.price, 2), unit: '₹/kWh' }] : [])]}
      tabs={[{ id: 'over', label: 'Auctions', table: true, node: <TablePanel title="All auctions" source={AUCTION_SOURCE} rows={rows} initialSort={{ key: 'date', dir: -1 }} onOpen={(a) => open('auction', a.no)} direct openLabel="Open auction" columns={AUCTION_COLUMNS} /> }, { id: 'platforms', label: 'Platforms', node: <><Shares title="Required" unit="MW" items={by} total={required} /><Shares title="Allocated" unit="MW" items={by.filter((p) => p.got).map((p) => ({ label: p.label, value: p.got }))} total={allocated} /></> }]}
    />
  )
}

const STEP_ICONS = [Gavel, CircleCheck, Building2, FileText, CalendarCheck]
/** Who sells to whom, the terms, and the MW each source gives for the deal. */
function DealFacts({ q }: { q: ReturnType<typeof x.deal> }) {
  const facts: [LucideIcon, string, string, string][] = [[Hash, 'Auction number', q.auction, C[0]], [Zap, 'Product', q.product, C[1]], [CalendarDays, 'Delivery', `${day(q.from, true)} – ${day(q.to, true)}`, C[2]], [Link2, 'Mapping', q.mapping, '#8B6FC0'], [CalendarCheck, 'Delivery status', q.delivery, C[0]]]
  const mw = ([['Allocated', q.mw], ['Found in WBES', q.found], ['Filed by the trader', q.filed]] as [string, number | null][]).filter((r): r is [string, number] => r[1] !== null), max = Math.max(...mw.map((r) => r[1])) || 1
  return (
    <div className="deal-facts">
      <div className="deal-ends"><p><small>Seller</small><b>{q.seller}</b></p><i aria-hidden><ArrowRight size={16} /></i><p><small>Buyer</small><b>{q.buyer}</b></p></div>
      <dl className="auction-facts">{facts.map(([Icon, k, v, c]) => <div key={k} style={{ '--c': c } as CSSProperties}><i aria-hidden><Icon size={17} /></i><dt>{k}</dt><dd>{v || '—'}</dd></div>)}</dl>
      {mw.length > 1 && <ul className="deal-mw">{mw.map(([k, v], i) => <li key={k}><span>{k}</span><div><i style={{ width: `${(v / max) * 100}%`, background: C[i] }} /></div><b>{fmt(v, 1)} <small>MW</small></b></li>)}</ul>}
      <p className={q.gapList.length ? 'deal-gaps' : 'deal-gaps none'}>{q.gapList.length ? <TriangleAlert size={16} aria-hidden /> : <CircleCheck size={16} aria-hidden />}<b>{q.gapList.length ? 'Gaps' : 'No gaps'}</b>{q.gapList.map((g) => <span key={g} title={f.GAPS[g][1]}>{f.GAPS[g][0]}</span>)}</p>
    </div>
  )
}
function DealSheet({ id }: { id: string }) {
  const q = x.deal(+id), bids = x.bidsOf(q.auction), rest = x.dealsIn(q.auction).filter((o) => o !== f.deals[+id])
  const notes = [
    `${q.platform}, result on ${day(q.date, true)}`, `${fmt(q.mw, 1)} MW${q.required ? ` of ${fmt(q.required)} MW asked for` : ''}, ${rest.length ? `one of ${rest.length + 1} awards` : 'the only award'}`,
    q.map === 'deep' ? 'DEEP does not name the sellers' : q.map === 'pend' ? 'The result is not in the WBES mapping yet' : q.steps[2] === 'done' ? `${q.seller}${q.approvals ? `, ${q.approvals} approval number${q.approvals > 1 ? 's' : ''}` : ''}` : q.unclear ? 'Several sellers fit the allocation' : 'No WBES schedule matches',
    q.trader ? `${q.trader}${q.filed ? `, ${fmt(q.filed, 1)} MW filed` : ''}` : q.steps[3] === 'none' ? 'Not known yet' : 'No trader filed this sale with CERC',
    q.due === 'seen' ? `${x.mu(q.seen)} MU on ${fmt(q.schedules)} schedules, ${m.PERIOD}` : q.due === 'notdue' ? `Delivery is outside ${m.PERIOD}` : q.due === 'notseen' ? 'Due by now, but no schedule belongs to it' : 'No approval number to follow',
  ]
  const licensees = q.trader ? q.trader.split(', ') : []
  return (
    <Sheet
      tags={<PlatformTag name={q.platform} />}
      links={[...partyLinks(q.seller, q.wbes), ...licensees.map((t): [Kind, string, string] => ['trader', t, `Trader: ${t}`])]}
      kpis={[{ label: 'Allocated', value: fmt(q.mw, 1), unit: 'MW', sub: q.required ? `${fmt(pct(q.mw, q.required), 1)}% of the auction` : undefined }, { label: 'Price', value: fmt(q.price, 2), unit: '₹/kWh' }, { label: 'Delivered in WBES', value: q.delivered === null ? '—' : fmt(q.delivered, 1), unit: q.delivered === null ? undefined : '%' }, { label: 'Seen in schedules', value: x.mu(q.seen), unit: 'MU' }]}
      tabs={[
        { id: 'over', label: 'Overview', node: <>
          <Panel title="Journey"><ol className="deal-journey">{f.STEPS.map((s, i) => { const Icon = STEP_ICONS[i], [name, color] = STEP_LOOK[q.steps[i]]; return <li key={s} data-step={q.steps[i]} style={{ '--c': color } as CSSProperties}><i aria-hidden><Icon size={18} /></i><div><b>{s}</b><span>{notes[i]}</span></div><em>{name}</em></li> })}</ol></Panel>
          <Panel title="Deal"><DealFacts q={q} /></Panel>
        </> },
        { id: 'rest', label: 'Same auction', n: rest.length, table: true, node: <DealTable rows={rest} hide="buyer" /> },
        { id: 'bids', label: 'Offers', n: bids.length, table: true, node: <BidTable bids={bids} price={q.price} /> },
      ]}
    />
  )
}

/* ---------- Traders and utilities ---------- */
/** Volume and price of each month, in two charts, as they have two units. */
const Months = ({ rows, price }: { rows: { month: string; volume: number | null; price: number | null }[]; price: string }) => <>
  <Panel title="Volume each month" className="wide"><Chart label="Volume each month" unit="MU" x="month" data={rows} series={[{ key: 'volume', name: 'Volume', color: C[0], type: 'bar' }]} /></Panel>
  {rows.some((r) => r.price !== null) && <Panel title={`${price}, last 12 months`}><Chart label={`${price}, last 12 months`} unit="₹/kWh" x="month" digits={2} data={rows.slice(-12)} series={[{ key: 'price', name: price, color: C[1] }]} /></Panel>}
</>
const NameTable = ({ title, name, state, rows, onOpen }: { title: string; name: string; state: string; rows: x.Deal12[]; onOpen?: (r: x.Deal12) => void }) => (
  <TablePanel title={title} source={TRADER_SOURCE} rows={rows} initialSort={{ key: 'volume', dir: -1 }} onOpen={onOpen} direct openLabel="Open" columns={[{ key: 'name', label: name }, { key: 'state', label: state }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1, bar: { max: rows[0].volume } }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }]} />
)
const UTILITY_NAMES = new Set(f.utilities.map((u) => u.utility))
function TraderSheet({ id }: { id: string }) {
  const open = useOpen(), t = m.licensees.find((q) => q.trader === id), r = x.trader(id)
  if (!t || !r) return <Missing />
  const named = (rows: x.Deal12[]) => rows.map((q) => ({ label: q.name, value: q.volume, onOpen: UTILITY_NAMES.has(q.name) ? () => open('utility', q.name) : undefined }))
  const deals = f.deals.filter((q) => q.trader.split(', ').includes(id))
  return (
    <Sheet
      kpis={[{ label: 'Traded volume', value: fmt(t.volume), unit: 'MU', sub: `${fmtSigned(t.change)}% vs previous 12 months` }, { label: 'Market share', value: fmt(t.share, 1), unit: '%', sub: `no. ${m.licensees.indexOf(t) + 1} of ${m.licensees.length}` }, { label: 'Sale price', value: fmt(t.price, 2), unit: '₹/kWh' }, ...(r.purchase === null ? [] : [{ label: 'Purchase price', value: fmt(r.purchase, 2), unit: '₹/kWh' }]), { label: 'Margin', value: fmt(t.margin, 3), unit: '₹/kWh' }, ...(r.marginEarned === null ? [] : [{ label: 'Margin earned', value: fmt(r.marginEarned, 1), unit: '₹ crore' }])]}
      tabs={[
        { id: 'over', label: 'Overview', node: <>
          <Months rows={r.months} price="Sale price" />
          <Shares title="Products" items={r.products.map((p) => ({ label: p.product, value: p.volume, color: PRODUCT_COLOR[p.product] }))} total={t.volume} /><Shares title="Largest clients" items={named(r.topClients)} total={t.volume} /><Shares title="Largest sources" items={named(r.topSources)} total={t.volume} /><Shares title="Types of buyers" items={r.buyerTypes} total={t.volume} />
        </> },
        { id: 'products', label: 'Products', n: r.products.length, table: true, node: <TablePanel title="Products and prices" search={false} source={TRADER_SOURCE} rows={r.products} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'product', label: 'Product' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1, bar: { max: r.products[0].volume } }, { key: 'price', label: 'Sale price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'bought', label: 'Purchase price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'margin', label: 'Margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} /> },
        { id: 'clients', label: 'Clients', n: r.clients, table: true, node: <NameTable title={r.clients > r.topClients.length ? `${r.topClients.length} largest clients` : 'Clients'} name="Client" state="State" rows={r.topClients} /> },
        { id: 'sources', label: 'Sources', n: r.sources, table: true, node: <NameTable title={r.sources > r.topSources.length ? `${r.topSources.length} largest sources` : 'Sources'} name="Source" state="State" rows={r.topSources} /> },
        { id: 'deals', label: 'Auction deals', n: deals.length, table: true, node: <DealTable rows={deals} /> },
      ]}
    />
  )
}
function UtilitySheet({ id }: { id: string }) {
  const open = useOpen(), i = f.utilities.findIndex((q) => q.utility === id), u = f.utilities[i], r = x.utility(id)
  if (!u || !r) return <Missing />
  return (
    <Sheet
      kpis={[{ label: 'Volume bought', value: fmt(u.volume, digits(u.volume)), unit: 'MU', sub: u.change === null ? m.TRADER_PERIOD : `${fmtSigned(u.change)}% in a year` }, { label: 'Average price', value: u.price === null ? '—' : fmt(u.price, 2), unit: u.price === null ? undefined : '₹/kWh' }, { label: 'Rank', value: fmt(i + 1), sub: `of ${f.utilities.length} utilities` }, { label: 'Traders', value: fmt(u.traders) }, { label: 'Sellers', value: fmt(u.sellers) }, { label: 'State', value: u.state || '—' }]}
      tabs={[
        { id: 'over', label: 'Overview', node: <>
          {r.months && <Months rows={r.months} price="Price paid" />}
          <Shares title="Traders" items={(r.traders.length ? r.traders : u.top ? [{ trader: u.top, volume: (u.volume * u.topShare) / 100 }] : []).map((t) => ({ label: t.trader, value: t.volume, onOpen: () => open('trader', t.trader) }))} total={u.volume} />
          {r.products.length > 0 && <Shares title="Products" items={r.products.map((p) => ({ label: p.name, value: p.volume, color: PRODUCT_COLOR[p.name] }))} total={u.volume} />}{r.sources.length > 0 && <Shares title="Largest sources" items={r.sources.map((s) => ({ label: s.name, value: s.volume }))} total={u.volume} />}
          {r.bankedIn.length > 0 && <Shares title="Banking, energy received" items={r.bankedIn} total={sum(r.bankedIn.map((q) => q.value))} />}{r.bankedOut.length > 0 && <Shares title="Banking, energy given" items={r.bankedOut} total={sum(r.bankedOut.map((q) => q.value))} />}
        </> },
        { id: 'traders', label: 'Traders', n: r.traders.length, table: true, node: <TablePanel title="Traders and prices" search={false} source={TRADER_SOURCE} rows={r.traders} initialSort={{ key: 'volume', dir: -1 }} onOpen={(t) => open('trader', t.trader)} direct openLabel="Open trader" columns={[{ key: 'trader', label: 'Trader' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1, bar: { max: r.traders[0]?.volume } }, { key: 'price', label: 'Price paid', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'margin', label: 'Trader margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} /> },
        { id: 'sources', label: 'Sources', n: r.sources.length && u.sellers, table: true, node: r.sources.length > 0 && <NameTable title={u.sellers > r.sources.length ? `${r.sources.length} largest sources` : 'Sources'} name="Source" state="State" rows={r.sources} /> },
      ]}
    />
  )
}

const Missing = () => <p className="empty">No details for this one.</p>
const LOOK: Record<Kind, [kind: string, title: (id: string) => string, body: (id: string) => JSX.Element]> = {
  seller: ['Seller', (id) => id, (id) => <PartySheet side="seller" id={id} />], buyer: ['Buyer', (id) => id, (id) => <PartySheet side="buyer" id={id} />], applicant: ['Applicant', (id) => id, (id) => <ApplicantSheet id={id} />],
  region: ['Region', (id) => d.REGION_NAME[id as d.Region], (id) => <AreaSheet by="region" id={id} />], state: ['State', (id) => id, (id) => <AreaSheet by="state" id={id} />], route: ['Route', (id) => id.split('|').map((r) => d.REGION_NAME[r as d.Region] ?? r).join(' to '), (id) => <RouteSheet id={id} />],
  schedule: ['Schedule', (id) => `${f.schedules[+id].seller} to ${f.schedules[+id].buyer}`, (id) => <ScheduleSheet id={id} />], auction: ['Auction', (id) => { const a = m.auctions.find((q) => q.no === id)!; return `${a.buyer}, ${day(a.date.slice(0, 10))}` }, (id) => <AuctionSheet id={id} />], auctionBuyer: ['Auction buyer', (id) => id, (id) => <AuctionBuyerSheet id={id} />],
  trader: ['Trader', (id) => id, (id) => <TraderSheet id={id} />], utility: ['Utility', (id) => id, (id) => <UtilitySheet id={id} />], deal: ['Deal', (id) => { const q = f.deals[+id]; return q.seller === f.UNNAMED ? `${q.buyer}, seller not named` : `${q.seller} to ${q.buyer}` }, (id) => <DealSheet id={id} />],
}
/** Everything about one item of Market Monitoring, in a panel from the side. */
export default function MarketDetail({ kind, id, onClose }: { kind: Kind; id: string; onClose: () => void }) {
  const [name, title, body] = LOOK[kind]
  return <Dialog side kind={name} title={title(id)} onClose={onClose}>{body(id)}</Dialog>
}
