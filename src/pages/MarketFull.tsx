import { createContext, Fragment, lazy, Suspense, useContext, useState, type CSSProperties, type JSX, type ReactNode } from 'react'
import { ArrowLeftRight, Clock3, Gavel, Leaf, MapPin, Moon, Shuffle, Sun, Sunrise, Sunset, Zap, type LucideIcon } from 'lucide-react'
import { BarList, C, Chart, Legend, PageBody, Panel, PLATFORM_COLOR, PlatformTag, RegionMap, Segmented, TablePanel, type Column } from '../components/index.ts'
import * as d from '../data/index.ts'
import * as f from '../data/market-full.ts'
import * as m from '../data/market.ts'
import type { Filter } from '../lib/filters.ts'
import { fmt, sum } from '../lib/format.ts'
import { useMedia, usePhone } from '../lib/hooks.ts'
import { useTarget } from '../lib/target.ts'
import { MAP_REGIONS } from './Atlas.tsx'
import { ALLOCATED, BY_PLATFORM, CURVE_COLOR, PriceCurves, REQUIRED, SOURCE } from './Market.tsx'
import { REGION_COLOR, SourceTiles, type Tile } from './Supply.tsx'

/** What a side panel can be about. The id is a name, or a place in its list. */
export type Kind = 'seller' | 'buyer' | 'applicant' | 'region' | 'state' | 'route' | 'schedule' | 'auction' | 'auctionBuyer' | 'trader' | 'utility' | 'deal'
export type Open = (kind: Kind, id: string) => void
/** Opens a side panel, over the page or over another one. */
export const Opener = createContext<Open>(() => {})
export const useOpen = () => useContext(Opener)
const MarketDetail = lazy(() => import('./MarketDetail.tsx'))

export const ACCESS_SOURCE = `${SOURCE}, ${m.PERIOD}`, DEAL_SOURCE = `${SOURCE}, results ${f.DEAL_PERIOD}`
export const ACCESS_COLOR: Record<f.AccessMarket, string> = { GNA: C[0], 'T-GNA': '#8B6FC0', REMC: '#D9A21B', ...CURVE_COLOR }
export const pct = (part: number, of: number) => (part / of) * 100
/** Share of the largest `n`, %. `rows` must be sorted, largest first. */
const topShare = (rows: { share: number }[], n: number) => fmt(sum(rows.slice(0, n).map((r) => r.share)), 1)
export const day = (iso: string, year?: boolean) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' })
export const RegionTag = ({ id }: { id: d.Region | null }) => (id ? <span className="region-tag" title={d.REGION_NAME[id]} style={{ '--c': REGION_COLOR[id] } as CSSProperties}>{id}</span> : <span className="missing">—</span>)
export const MarketTag = ({ id }: { id: f.AccessMarket }) => <span className="venue" style={{ '--c': ACCESS_COLOR[id] } as CSSProperties}>{id}</span>

/** A figure on a tint that grows with it. */
export const Heat = ({ value, max, digits = 0 }: { value: number; max: number; digits?: number }) => <span className="heat-cell" style={{ '--h': `${Math.round((value / max) * 70)}%` } as CSSProperties}>{fmt(value, digits)}</span>

/* ---------- Filters of each table ---------- */
export const monthName = (v: string) => new Date(v).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
/** Every month from one date to another, as 2026-12. */
export const monthsBetween = (from: string, to: string) => {
  const at = (iso: string) => +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1
  return Array.from({ length: at(to) - at(from) + 1 }, (_, i) => `${Math.floor((at(from) + i) / 12)}-${String((at(from) + i) % 12 + 1).padStart(2, '0')}`)
}
const windowAt = (time: string) => { const h = parseInt(time); return h < 6 || h >= 22 ? 'Night' : h < 10 ? 'Morning' : h < 18 ? 'Solar' : 'Evening' }
const PARTY_FILTERS: Filter<f.Party>[] = [
  { id: 'region', label: 'Region', phoneOnly: true, of: (p) => p.region, name: (r) => d.REGION_NAME[r as d.Region] }, { id: 'state', label: 'State', of: (p) => p.state },
  { id: 'market', label: 'Main market', of: (p) => p.market }, { id: 'applicant', label: 'Main applicant', of: (p) => p.applicant },
]
const ROUTE_FILTERS: Filter<(typeof f.stateRoutes)[number]>[] = [{ id: 'from', label: 'Seller state', of: (r) => r.from }, { id: 'to', label: 'Buyer state', of: (r) => r.to }]
const SHAPE_NAME: Record<string, string> = { RTC: 'Round the clock', Solar: 'Solar hours', Other: 'Mixed hours' }
const SCHEDULE_FILTERS: Filter<(typeof f.schedules)[number]>[] = [
  { id: 'market', label: 'Market', of: (s) => s.market }, { id: 'trader', label: 'Trader', of: (s) => s.trader }, { id: 'shape', label: 'Hours', of: (s) => s.shape, name: (v) => SHAPE_NAME[v] ?? v }, { id: 'date', label: 'Date', of: (s) => s.date, name: (v) => day(v), inOrder: true },
]
const CEILING = m.exchange.ceiling // ₹/MWh
const BLOCK_FILTERS: Filter<(typeof m.exchangeBlocks)[number]>[] = [{ id: 'window', label: 'Time of day', of: (b) => windowAt(b.time), name: (v) => `${v}, ${f.windows.find((w) => w.name === v)!.hours}` }, { id: 'cap', label: 'DAM price ceiling', of: (b) => (b.DAM >= CEILING ? 'At the ceiling every day' : 'Below it on some days') }]
const DAY_FILTERS: Filter<(typeof f.exchangeDays)[number]>[] = [{ id: 'exchange', label: 'Exchange', of: (r) => r.exchange }, { id: 'date', label: 'Date', of: (r) => r.date, name: (v) => day(v), inOrder: true }]
const AUCTION_FILTERS: Filter<m.Auction>[] = [
  { id: 'platform', label: 'Platform', phoneOnly: true, of: (a) => a.platform }, { id: 'product', label: 'Product', of: (a) => a.product }, { id: 'status', label: 'Status', of: (a) => a.status }, { id: 'buyer', label: 'Buyer', of: (a) => a.buyer },
  { id: 'day', label: 'Auction day', of: (a) => a.date.slice(0, 10), name: (v) => day(v, true), inOrder: true }, { id: 'month', label: 'Delivery starts in', of: (a) => m.startMonth(a.delivery), name: monthName, inOrder: true }, { id: 'required', label: 'Required', unit: 'MW', range: (a) => a.required },
]
const RESULT_FILTERS: Filter<m.Auction>[] = [...AUCTION_FILTERS, { id: 'price', label: 'Lowest price', unit: '₹/kWh', range: (a) => a.price }]

/* ---------- Open access ---------- */
const PARTY_LISTS = { sellers: f.sellers, buyers: f.buyers }
function Summary() {
  const open = useOpen()
  const [market, setMarket] = useState<string | null>(null)
  const [who, setWho] = useState<'sellers' | 'buyers' | 'pairs'>('sellers')
  const [by, setBy] = useState<'blocks' | 'days'>('blocks')
  const shown = f.MARKETS.filter((k) => !market || k === market)
  return (
    <PageBody
      kpis={[
        { label: 'Energy scheduled', value: fmt(f.access.energy), unit: 'MU', sub: `${fmt(f.access.perDay)} MU a day` }, { label: 'Through exchanges', value: fmt(f.access.exchanges), unit: 'MU', sub: `${fmt(pct(f.access.exchanges, f.access.energy), 1)}%` },
        { label: 'Sellers', value: fmt(f.sellers.length), sub: `top 5 sold ${topShare(f.sellers, 5)}%` }, { label: 'Buyers', value: fmt(f.buyers.length), sub: `top 5 bought ${topShare(f.buyers, 5)}%` }, { label: 'Pairs', value: fmt(f.access.pairs) },
        { label: 'From reverse auctions', value: fmt(f.access.linkedEnergy, 1), unit: 'MU', sub: `${f.access.linkedSchedules} schedules` },
      ]}
      top={<SourceTiles slim pick={market} onPick={setMarket} items={f.MARKETS.map((k): Tile => ({
        id: k, label: k, icon: k === 'REMC' ? Sun : k === 'GDAM' ? Leaf : k === 'DAM' || k === 'RTM' ? Zap : ArrowLeftRight, color: ACCESS_COLOR[k], value: fmt(f.access.sold[k]), unit: 'MU sold', share: pct(f.access.sold[k], f.access.energy),
        facts: [['Bought', fmt(f.access.bought[k]), 'MU'], ['Highest', fmt(Math.max(...f.accessBlocks.map((b) => b[k])) / 1000, 1), 'GW']],
      }))} />}
      columns="11fr 9fr"
      panes={[
        { id: 'day', label: 'Energy', node: (
          <Panel title={by === 'days' ? 'Energy sold each day, all markets' : market ? `${market} through the average day` : 'Open access through the average day'} actions={<Segmented label="Energy by" value={by} onChange={setBy} options={[{ value: 'blocks', label: 'Blocks' }, { value: 'days', label: 'Days' }]} />}>
            {by === 'days' ? <Chart label="Energy sold each day" data={f.accessDays} x="day" unit="MU" series={[{ key: 'energy', name: 'Energy sold', color: C[0], type: 'bar' }]} />
              : <Chart key={market} label="Energy sold in each block, by market" data={f.accessBlocks} x="block" continuous unit="MW" series={shown.map((k) => ({ key: k, name: k, color: ACCESS_COLOR[k], type: market ? 'soft' as const : 'area' as const }))} />}
          </Panel>
        ) },
        { id: 'top', label: 'Largest', node: (
          <Panel title={`Largest ${who}`} actions={<Segmented label="Largest" value={who} onChange={setWho} options={[{ value: 'sellers', label: 'Sellers' }, { value: 'buyers', label: 'Buyers' }, { value: 'pairs', label: 'Pairs' }]} />}>
            <BarList unit="MU" items={who === 'pairs' ? f.pairs.slice(0, 10).map((p) => ({ label: `${p.seller} to ${p.buyer}`, value: p.energy })) : PARTY_LISTS[who].slice(0, 10).map((p) => ({ label: p.name, value: p.energy, onOpen: () => open(who === 'sellers' ? 'seller' : 'buyer', p.name) }))} />
          </Panel>
        ) },
      ]}
    />
  )
}

function Parties({ side }: { side: 'sellers' | 'buyers' }) {
  const open = useOpen()
  const [region, setRegion] = useState<string | null>(null)
  const roomy = useMedia('(min-width: 1400px)')
  const all = PARTY_LISTS[side], [one, other] = side === 'sellers' ? ['Seller', 'Main buyer'] : ['Buyer', 'Main seller'], total = sum(all.map((p) => p.energy))
  const verb = side === 'sellers' ? 'sold' : 'bought'
  const columns: Column<f.Party>[] = [
    { key: 'name', label: one }, { key: 'region', label: 'Region', kind: 'mono', render: (p) => <RegionTag id={p.region} /> }, ...(roomy ? [{ key: 'state' as const, label: 'State' }] : []),
    { key: 'market', label: 'Main market', kind: 'mono', render: (p) => <MarketTag id={p.market} /> },
    { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 1, bar: { max: all[0].energy, color: (p) => (p.region ? REGION_COLOR[p.region] : C[4]) } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 },
    { key: 'peak', label: 'Highest block', unit: 'MW, average day', kind: 'num' }, { key: 'peakAt', label: 'At', kind: 'mono' }, { key: 'partner', label: other }, { key: 'applicant', label: 'Main applicant' },
    ...(roomy ? [{ key: 'linked' as const, label: 'From auctions', unit: 'MU', kind: 'num' as const, digits: 1 }] : []),
  ]
  return (
    <PageBody
      kpis={[
        { label: one + 's', value: fmt(all.length), sub: `${verb} ${fmt(total)} MU` }, { label: `Large ${side}`, value: fmt(all.filter((p) => p.energy >= 100).length), sub: '10 MU a day or more' }, 
        { label: 'Share of top 5', value: topShare(all, 5), unit: '%' }, { label: 'Share of top 10', value: topShare(all, 10), unit: '%' }, { label: 'Concentration (HHI)', value: fmt(sum(all.map((p) => p.share ** 2))), sub: 'of 10,000' }, { label: 'In reverse auctions', value: fmt(all.filter((p) => p.linked).length), unit: side },
      ]}
      top={<SourceTiles slim pick={region} onPick={setRegion} items={d.REGIONS.map((r): Tile => {
        const rows = all.filter((p) => p.region === r), energy = sum(rows.map((p) => p.energy))
        return { id: r, label: d.REGION_NAME[r], icon: MapPin, color: REGION_COLOR[r], value: fmt(energy), share: pct(energy, total), facts: [[one + 's', fmt(rows.length), ''], ['Largest', fmt(rows[0].energy), 'MU']] }
      }).sort((a, b) => b.share - a.share)} />}
      panes={[{ id: 'table', label: one + 's', node: <TablePanel filters={PARTY_FILTERS} title={region ? `${d.REGION_NAME[region as d.Region]} ${side}` : `All ${side}`} source={ACCESS_SOURCE} rows={region ? all.filter((p) => p.region === region) : all} initialSort={{ key: 'energy', dir: -1 }} columns={columns} onOpen={(p) => open(side === 'sellers' ? 'seller' : 'buyer', p.name)} direct openLabel={`Open ${one.toLowerCase()}`} /> }]}
    />
  )
}

const LABEL_AT: Record<d.Region, [number, number]> = { NR: [290, 330], WR: [290, 640], SR: [370, 860], ER: [620, 560], NER: [850, 420] }
const REGION_ROUTES = m.corridors.map((c) => ({ ...c, seller: d.REGION_NAME[c.from], buyer: d.REGION_NAME[c.to], share: pct(c.value, m.flow.interRegional) }))
const STATE_TOTAL = sum(f.stateRoutes.map((r) => r.value))
const STATE_ROUTES = f.stateRoutes.map((r) => ({ ...r, share: pct(r.value, STATE_TOTAL) }))
const SOLD = sum(m.regionTrade.map((r) => r.sold))
const MATRIX_ENDS = [...d.REGIONS, 'EX'], MATRIX_MAX = Math.max(...f.matrix.values())
const endName = (r: string) => (r === 'EX' ? 'Exchanges' : d.REGION_NAME[r as d.Region])
/** What each region sold to each other one. The darker, the more. Phones print region codes, so that every column fits. */
const Matrix = ({ pick }: { pick: string | null }) => {
  const phone = usePhone()
  const name = (r: string) => (phone ? <abbr title={endName(r)} aria-label={endName(r)}>{r === 'EX' ? 'Exch.' : r}</abbr> : endName(r))
  return (
  <div className="heat-table"><p><span className="sell">Seller, down</span><span className="buy">Buyer, across</span></p><table>
    <thead><tr><td />{MATRIX_ENDS.map((to) => <th key={to} scope="col">{name(to)}</th>)}<th scope="col">Sold</th></tr></thead>
    <tbody>{MATRIX_ENDS.map((from) => {
      const row = MATRIX_ENDS.map((to) => f.matrix.get(`${from}|${to}`) ?? 0)
      return <tr key={from}><th scope="row">{name(from)}</th>{row.map((v, i) => <td key={i} className={pick && from !== pick && MATRIX_ENDS[i] !== pick ? 'off' : undefined}>{v ? <Heat value={v} max={MATRIX_MAX} /> : <span className="missing">—</span>}</td>)}<td><b>{fmt(sum(row))}</b></td></tr>
    })}</tbody>
    <tfoot><tr><th scope="row">Bought</th>{MATRIX_ENDS.map((to) => <td key={to}><b>{fmt(sum(MATRIX_ENDS.map((from) => f.matrix.get(`${from}|${to}`) ?? 0)))}</b></td>)}<td /></tr></tfoot>
  </table></div>
  )
}
function Flow() {
  const open = useOpen()
  const [region, setRegion] = useState<string | null>(null)
  const [net, setNet] = useState<'map' | 'days'>('map')
  const [by, setBy] = useState<'matrix' | 'regions' | 'states'>('matrix')
  const toggle = <Segmented label="Routes as" value={by} onChange={setBy} options={[{ value: 'matrix', label: 'Matrix' }, { value: 'regions', label: 'Regions' }, { value: 'states', label: 'States' }]} />
  const of = (from: string | null, to: string | null) => !region || from === region || to === region
  return (
    <PageBody
      kpis={[
        { label: 'Bilateral flow', value: fmt(m.flow.bilateral), unit: 'MU', sub: m.PERIOD }, { label: 'Between regions', value: fmt(m.flow.interRegional), unit: 'MU', sub: `${fmt(pct(m.flow.interRegional, m.flow.bilateral), 1)}% of bilateral` },
        { label: 'Within a region', value: fmt(m.flow.bilateral - m.flow.interRegional), unit: 'MU' }, { label: 'Exchange trades', value: fmt(m.flow.exchangeLegs), unit: 'MU' }, { label: 'State routes', value: fmt(m.flow.stateRoutes) },
      ]}
      top={<SourceTiles slim pick={region} onPick={setRegion} items={m.regionTrade.map((r): Tile => ({ id: r.region, label: d.REGION_NAME[r.region], icon: MapPin, color: REGION_COLOR[r.region], value: fmt(r.sold), unit: 'MU sold', share: pct(r.sold, SOLD), facts: [['Bought', fmt(r.bought), 'MU'], [r.bought > r.sold ? 'Net buyer' : 'Net seller', fmt(Math.abs(r.bought - r.sold)), 'MU'], ['Exchange', fmt(r.exchange), 'MU']] }))} />}
      panes={[
        { id: 'map', label: 'Net position', node: <Panel title={net === 'map' ? 'Net position by region' : 'Net position each day, sold less bought'} actions={<Segmented label="Net position as" value={net} onChange={setNet} options={[{ value: 'map', label: 'Map' }, { value: 'days', label: 'Days' }]} />}>{net === 'days' ? <Chart label="Net position of each region, each day" data={f.netDays} x="day" unit="MU" series={d.REGIONS.filter((r) => !region || r === region).map((r) => ({ key: r, name: d.REGION_NAME[r], color: REGION_COLOR[r] }))} /> : <RegionMap unit="MU" onOpen={(r) => open('region', r)} regionOf={(s) => MAP_REGIONS.find((r) => r.states.includes(s))?.id} regions={m.regionTrade.map((r) => ({ id: r.region, label: d.REGION_NAME[r.region], buy: r.bought, sell: r.sold, net: r.sold - r.bought, at: LABEL_AT[r.region] }))} />}</Panel> },
        { id: 'table', label: 'Routes', node: by === 'matrix' ? <Panel title="Seller region to buyer region, MU" actions={toggle}><Matrix pick={region} /></Panel> : by === 'regions' ? (
          <TablePanel key={`r${region}`} title="Routes between regions" actions={toggle} search={false} onOpen={(r) => open('route', `${r.from}|${r.to}`)} direct openLabel="Open route" source={ACCESS_SOURCE} rows={REGION_ROUTES.filter((r) => of(r.from, r.to))} initialSort={{ key: 'value', dir: -1 }} columns={[
            { key: 'seller', label: 'Seller region' }, { key: 'buyer', label: 'Buyer region' }, { key: 'value', label: 'Energy', unit: 'MU', kind: 'num', digits: 1, bar: { max: REGION_ROUTES[0].value, color: (r) => REGION_COLOR[r.from as d.Region] } }, { key: 'share', label: 'Share', unit: '% between regions', kind: 'num', digits: 1 },
          ]} />
        ) : (
          <TablePanel key="states" filters={ROUTE_FILTERS} title="Routes between states" actions={toggle} onOpen={(r) => open('route', `${r.from}|${r.to}`)} direct openLabel="Open route" source={ACCESS_SOURCE} rows={STATE_ROUTES.filter((r) => of(r.fromRegion, r.toRegion))} initialSort={{ key: 'value', dir: -1 }} columns={[
            { key: 'from', label: 'Seller state' }, { key: 'to', label: 'Buyer state' }, { key: 'value', label: 'Energy', unit: 'MU', kind: 'num', digits: 1, bar: { max: STATE_ROUTES[0].value, color: (r) => (r.fromRegion ? REGION_COLOR[r.fromRegion] : C[4]) } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'seller', label: 'Largest seller' }, { key: 'buyer', label: 'Largest buyer' },
          ]} />
        ) },
      ]}
    />
  )
}

export const WINDOW_LOOK: Record<string, [LucideIcon, string]> = { Night: [Moon, '#64748B'], Morning: [Sunrise, '#D64545'], Solar: [Sun, '#B7791F'], Evening: [Sunset, '#C8642B'] }
export const SHAPE_LOOK: Record<string, [LucideIcon, string]> = { 'Round the clock': [Clock3, C[0]], 'Solar hours': WINDOW_LOOK.Solar, 'Mixed hours': [Shuffle, C[4]], Morning: WINDOW_LOOK.Morning, Evening: WINDOW_LOOK.Evening }
const SCHEDULE_LISTS = { all: f.schedules.slice(0, 100), bilateral: f.schedules.filter((s) => !s.exchange).slice(0, 100), exchange: f.schedules.filter((s) => s.exchange).slice(0, 100), linked: f.schedules.filter((s) => s.linked) }
const SCHEDULE_TITLES = { all: '100 largest schedules', bilateral: '100 largest bilateral schedules', exchange: '100 largest exchange trades', linked: 'Schedules from reverse auctions' }
function Schedules() {
  const open = useOpen()
  const [show, setShow] = useState<keyof typeof SCHEDULE_LISTS>('all')
  return <PageBody
    kpis={[
      { label: 'Schedules', value: fmt(f.access.schedules), sub: m.PERIOD }, { label: 'Energy sold', value: fmt(f.access.energy), unit: 'MU' }, { label: 'Sellers', value: fmt(f.sellers.length) }, { label: 'Buyers', value: fmt(f.buyers.length) },
      { label: 'From reverse auctions', value: fmt(f.access.linkedSchedules), sub: `${fmt(f.access.linkedEnergy, 1)} MU` },
    ]}
    top={<SourceTiles slim items={f.shapes.map((s): Tile => ({ id: s.name, label: s.name, icon: SHAPE_LOOK[s.name][0], color: SHAPE_LOOK[s.name][1], value: fmt(s.energy, s.energy < 100 ? 1 : 0), share: pct(s.energy, f.access.energy), facts: [['Sellers', fmt(s.sellers), ''], ['Per seller', fmt(s.energy / s.sellers, 1), 'MU']] }))} />}
    columns="4fr 8fr"
    panes={[
      { id: 'days', label: 'Days', node: <Panel title="Energy sold each day"><Chart label="Energy sold each day" data={f.accessDays} x="day" unit="MU" series={[{ key: 'energy', name: 'Energy sold', color: C[0], type: 'bar' }]} /></Panel> },
      { id: 'table', label: 'Schedules', node: (
        <TablePanel filters={SCHEDULE_FILTERS} key={show} title={SCHEDULE_TITLES[show]} actions={<Segmented label="Schedules" value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'bilateral', label: 'Bilateral' }, { value: 'exchange', label: 'Exchange' }, { value: 'linked', label: 'From auctions' }]} />} onOpen={(s) => open('schedule', String(f.schedules.indexOf(s)))} direct openLabel="Open schedule" source={ACCESS_SOURCE} rows={SCHEDULE_LISTS[show]} initialSort={{ key: 'energy', dir: -1 }} columns={[
          { key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, { key: 'trader', label: 'Trader' }, { key: 'date', label: 'Date', kind: 'mono', render: (s) => day(s.date) }, { key: 'market', label: 'Market', kind: 'mono', render: (s) => <MarketTag id={s.market} /> }, { key: 'hours', label: 'Hours', kind: 'mono' },
          { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 1, bar: { max: SCHEDULE_LISTS[show][0].energy, color: (s) => ACCESS_COLOR[s.market] } }, { key: 'peak', label: 'Highest block', unit: 'MW', kind: 'num' },
        ]} />
      ) },
    ]}
  />
}

/* ---------- Markets ---------- */
const CLEARED = sum(Object.values(m.clearing).map((c) => c.volume))
const HEAT_STEPS: [below: number, name: string, color: string][] = [[3000, 'Below ₹3,000', '#D5E4E6'], [5000, '₹3,000 to 5,000', '#F6E3B4'], [7500, '₹5,000 to 7,500', '#F0B45E'], [CEILING, '₹7,500 to 10,000', '#E07B39'], [Infinity, 'At the ceiling', '#B23A3A']]
/** Price of every block of every day: a row for each day, a cell for each block. */
const PriceHeat = ({ product }: { product: f.Product }) => (
  <div className="price-heat">
    <Legend series={HEAT_STEPS.map(([, name, color]) => ({ name, color, type: 'bar' }))} />
    <div role="img" aria-label={`IEX ${product} price of each block of each day, ₹/MWh`}>
      {f.heat[product].map((row, i) => <Fragment key={i}><b>{f.accessDays[i].day}</b>{row.map((v, b) => <i key={b} title={`${f.accessDays[i].day}, ${f.accessBlocks[b].title}: ₹${fmt(v)}/MWh`} style={{ background: HEAT_STEPS.find(([below]) => v < below)![2] }} />)}</Fragment>)}
      <b />{[0, 6, 12, 18].map((h) => <small key={h}>{String(h).padStart(2, '0')}:00</small>)}
    </div>
  </div>
)
const PRODUCT_TILES = [['DAM', 'Day-ahead (DAM)', Zap], ['RTM', 'Real-time (RTM)', Clock3], ['GDAM', 'Green day-ahead (GDAM)', Leaf]] as const
function Exchange() {
  const wide = useMedia('(min-width: 1280px)')
  const [product, setProduct] = useState<f.Product>('DAM')
  const [chart, setChart] = useState<'prices' | 'heat' | 'volume'>('prices')
  const [by, setBy] = useState<'blocks' | 'days' | 'peaks'>('blocks')
  const toggle = <Segmented label="Table of" value={by} onChange={setBy} options={[{ value: 'blocks', label: 'Blocks' }, { value: 'days', label: 'Days' }, { value: 'peaks', label: 'Peaks' }]} />
  const prices = (['DAM', 'RTM', 'GDAM'] as const).map((key) => ({ key, label: key, color: CURVE_COLOR[key], unit: '₹/MWh', kind: 'num' as const }))
  const market = f.exchangeDays.filter((r) => r.product === product), days = market.filter((r) => r.exchange === 'IEX'), of = (key: 'cleared' | 'buy' | 'sell' | 'cap') => sum(days.map((r) => r[key]))
  const low = Math.min(...days.map((r) => r.low!)), peakAt = f.windows.map((w) => w.name).reduce((a, b) => (f.demand[b as 'Night'] > f.demand[a as 'Night'] ? b : a))
  return (
    <PageBody
      kpis={[
        { label: `IEX ${product} price`, value: fmt(sum(days.map((r) => r.price! * r.cleared)) / of('cleared')), unit: '₹/MWh', sub: 'weighted by volume' }, { label: 'Lowest price', value: fmt(low), unit: '₹/MWh', sub: day(days.find((r) => r.low === low)!.date) }, { label: 'Blocks at the ceiling', value: fmt(of('cap')), sub: `of ${m.exchange.blocks}` },
        { label: 'Cleared', value: fmt(of('cleared')), unit: 'MU' }, { label: 'Buy bids', value: fmt(of('buy') / of('sell'), 2), unit: '× sell bids' }, { label: 'Peak demand', value: fmt(f.demand[peakAt as 'Night'] / 1000, 1), unit: 'GW', sub: f.demand.at[peakAt] },
      ]}
      top={<SourceTiles slim pick={product} onPick={(id) => id && setProduct(id as f.Product)} items={PRODUCT_TILES.map(([k, label, icon]): Tile => ({
        id: k, label, icon, color: CURVE_COLOR[k], value: fmt(m.clearing[k].volume), unit: 'MU cleared', share: pct(m.clearing[k].volume, CLEARED), facts: [['Price (MCP)', fmt(m.clearing[k].price), '₹/MWh'], ['Cheapest 4 hours', fmt(f.fourHours[k].low), '₹/MWh'], ['Dearest 4 hours', fmt(f.fourHours[k].high), '₹/MWh']],
      }))} />}
      columns="1fr 1fr"
      panes={[
        { id: 'chart', label: 'Prices', node: (
          <Panel title={{ prices: 'Price by time of day', heat: `IEX ${product} price, every block`, volume: `IEX ${product} volume each day` }[chart]} actions={<Segmented label="Chart of" value={chart} onChange={setChart} options={[{ value: 'prices', label: 'Prices' }, { value: 'heat', label: 'Heat map' }, { value: 'volume', label: 'Volume' }]} />}>
            {chart === 'prices' ? <PriceCurves /> : chart === 'heat' ? <PriceHeat product={product} />
              : <Chart label={`IEX ${product} volume each day`} data={days.map((r) => ({ ...r, day: day(r.date) }))} x="day" unit="MU" digits={1} series={[{ key: 'cleared', name: 'Cleared', color: CURVE_COLOR[product], type: 'bar' }, { key: 'buy', name: 'Buy bids', color: C[1] }, { key: 'sell', name: 'Sell bids', color: C[3] }]} />}
          </Panel>
        ) },
        { id: 'table', label: 'Table', node: by === 'blocks' ? (
          <TablePanel key="blocks" filters={BLOCK_FILTERS} title="Average of each block" actions={toggle} search={false} source={ACCESS_SOURCE} rows={m.exchangeBlocks} initialSort={{ key: 'title', dir: 1 }} columns={[
            { key: 'title', label: 'Time block', kind: 'mono' }, ...prices, { key: 'cleared', label: 'DAM cleared', unit: 'MW', kind: 'num' }, ...(wide ? [{ key: 'buy', label: 'Buy bids', unit: 'MW', kind: 'num' }, { key: 'sell', label: 'Sell bids', unit: 'MW', kind: 'num' }] as const : []),
          ]} />
        ) : by === 'days' ? (
          <TablePanel key={product} filters={DAY_FILTERS} title={`${product} on every exchange`} actions={toggle} search={false} source={ACCESS_SOURCE} rows={market} initialSort={{ key: 'cleared', dir: -1 }} columns={[
            { key: 'date', label: 'Date', kind: 'mono', render: (r) => day(r.date) }, { key: 'exchange', label: 'Exchange', kind: 'mono', render: (r) => <PlatformTag name={r.exchange} /> }, { key: 'price', label: 'Price', unit: '₹/MWh', kind: 'num' }, ...(wide ? [{ key: 'high', label: 'Highest', unit: '₹/MWh', kind: 'num' }, { key: 'low', label: 'Lowest', unit: '₹/MWh', kind: 'num' }] as const : []),
            { key: 'cap', label: 'Ceiling', unit: 'blocks', kind: 'num' }, { key: 'cleared', label: 'Cleared', unit: 'MU', kind: 'num', digits: 1 }, { key: 'ratio', label: 'Buy bids', unit: '× sell bids', kind: 'num', digits: 2 }, { key: 'unmet', label: 'Not met', unit: 'MU', kind: 'num', digits: 1 },
          ]} />
        ) : (
          <TablePanel key="peaks" roomy title={`IEX ${product} and demand, highest blocks`} actions={toggle} search={false} source={ACCESS_SOURCE} rows={f.positions(product)} columns={[
            { key: 'name', label: 'Load' }, { key: 'average', label: 'Average', unit: 'MW', kind: 'num' }, ...f.windows.map((w) => ({ key: w.name as 'Night', label: w.name, unit: w.hours, kind: 'num' as const, render: (r: (typeof f)['demand']) => <span className="peak-cell">{fmt(r[w.name as 'Night'])}<small>{r.at[w.name]}</small></span> })),
          ]} />
        ) },
      ]}
    />
  )
}

/** Offers for each MW asked for, the hours and the smallest bid of an auction. Offers are not known on DEEP. */
const PARTS = Map.groupBy(f.auctionParts, (p) => p.no)
const asked = (a: m.Auction) => {
  const parts = PARTS.get(a.no) ?? [], offered = sum(parts.map((p) => p.offered ?? 0)), hours = [...new Set(parts.map((p) => p.hours).filter(Boolean))]
  return { ...a, hours: hours.length > 1 ? `${hours.length} slots` : hours[0] ?? null, min: parts[0]?.min ?? null, cover: offered ? offered / a.required : null }
}
const RESULTS = m.auctionResults.map(asked), NOTICES = m.auctionNotices.map(asked)
const COVERS = RESULTS.map((a) => a.cover).filter((v) => v !== null).sort((a, b) => a - b)
/** Everyone who asked for power since 23 Nov. Fill is % of the MW in auctions with a result, and the price is weighted by the MW. */
export const AUCTION_BUYERS = [...Map.groupBy(m.auctions, (a) => a.buyer)].map(([buyer, rows]) => {
  const done = rows.filter((a) => a.allocated !== null), won = rows.flatMap((a) => PARTS.get(a.no) ?? []).filter((p) => p.allocated && p.price), mw = sum(won.map((p) => p.allocated!)), allocated = sum(done.map((a) => a.allocated!)), of = sum(done.map((a) => a.required))
  return { buyer, auctions: rows.length, required: sum(rows.map((a) => a.required)), allocated, fill: of ? pct(allocated, of) : null, price: mw ? sum(won.map((p) => p.allocated! * p.price!)) / mw : null }
}).sort((a, b) => b.required - a.required)
const AUCTION_DAYS = [...Map.groupBy(m.auctionResults, (a) => a.date.slice(0, 10))].sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => ({ day: day(date), allocated: sum(rows.map((a) => a.allocated!)), missing: sum(rows.map((a) => a.required - a.allocated!)) }))
function Auctions() {
  const open = useOpen(), roomy = useMedia('(min-width: 1400px)')
  const [show, setShow] = useState<'results' | 'notices' | 'buyers' | 'days'>('results')
  const [platform, setPlatform] = useState<string | null>(null)
  const results = show === 'results', rows = (results ? RESULTS : NOTICES).filter((a) => !platform || a.platform === platform)
  const toggle = <Segmented label="Auctions" value={show} onChange={setShow} options={[{ value: 'results', label: `Results (${m.auctionResults.length})` }, { value: 'notices', label: `Upcoming (${m.auctionNotices.length})` }, { value: 'buyers', label: `Buyers (${AUCTION_BUYERS.length})` }, { value: 'days', label: 'Trend' }]} />
  return (
    <PageBody
      kpis={[
        { label: 'Auctions', value: fmt(m.auctions.length), sub: m.AUCTION_PERIOD }, { label: 'Allocated', value: fmt(ALLOCATED), unit: 'MW' }, { label: 'Fill rate', value: fmt(pct(ALLOCATED, REQUIRED), 1), unit: '%' },
        { label: 'Average price', value: fmt(m.auctionPrice.All, 2), unit: '₹/kWh' }, { label: 'Accepted', value: fmt(m.auctionResults.filter((a) => a.status === 'Accepted').length), sub: `of ${m.auctionResults.length} results` }, { label: 'Offered', value: fmt(COVERS[COVERS.length >> 1], 2), unit: '× asked for', sub: `median of ${COVERS.length}` },
      ]}
      top={<SourceTiles slim pick={platform} onPick={setPlatform} items={BY_PLATFORM.map((p): Tile => ({ id: p.name, label: p.name, icon: Gavel, color: PLATFORM_COLOR[p.name], value: fmt(p.allocated), unit: 'MW allocated', share: pct(p.allocated, ALLOCATED), facts: [['Fill rate', fmt(p.fill, 1), '%'], ['Average price', fmt(p.price, 2), '₹/kWh'], ['Auctions', fmt(p.auctions), '']] }))} />}
      panes={[{ id: 'table', label: 'Auctions', node: show === 'days' ? (
        <Panel title="MW asked for, by day of the result" actions={toggle}><Chart label="MW allocated and not filled, by day of the result" data={AUCTION_DAYS} x="day" unit="MW" series={[{ key: 'allocated', name: 'Allocated', color: C[0], type: 'bar', stack: true }, { key: 'missing', name: 'Not filled', color: '#A6C6CA', type: 'bar', stack: true }]} /></Panel>
      ) : show === 'buyers' ? (
        <TablePanel key="buyers" title="Buyers, all platforms" onOpen={(b) => open('auctionBuyer', b.buyer)} direct openLabel="Open buyer" actions={toggle} source={`${SOURCE}, ${m.AUCTION_PERIOD}`} rows={AUCTION_BUYERS} initialSort={{ key: 'required', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer' }, { key: 'auctions', label: 'Auctions', kind: 'num' }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num', bar: { max: AUCTION_BUYERS[0].required } }, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num' }, { key: 'fill', label: 'Fill rate', unit: '%', kind: 'num' }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2 },
        ]} />
      ) : (
        <TablePanel key={show} filters={results ? RESULT_FILTERS : AUCTION_FILTERS} title={results ? 'Latest results' : 'Upcoming notices'} onOpen={(a) => open('auction', a.no)} direct openLabel="Open auction" actions={toggle} source={`${SOURCE}, ${m.AUCTION_PERIOD}`} rows={rows} initialSort={{ key: 'date', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer' }, { key: 'date', label: 'Auction date', kind: 'mono' }, { key: 'no', label: 'Auction number' }, { key: 'platform', label: 'Platform', kind: 'mono', render: (a) => <PlatformTag name={a.platform} /> }, { key: 'product', label: 'Product' }, { key: 'delivery', label: 'Delivery' }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num' },
          ...(results ? [{ key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'price', label: 'Lowest price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'priceTo', label: 'Highest price', unit: '₹/kWh', kind: 'num', digits: 2 }] as const : [{ key: 'min', label: 'Smallest bid', unit: 'MW', kind: 'num' }] as const),
          ...(roomy ? [{ key: 'hours', label: 'Hours', kind: 'mono' }, { key: 'cover', label: 'Offered', unit: '× required', kind: 'num', digits: 2 }] as const : []),
          { key: 'status', label: 'Status', kind: 'badge' },
        ]} />
      ) }]}
    />
  )
}

/* ---------- Deals ---------- */
export const STEP_LOOK: Record<f.Step, [name: string, color: string]> = { done: ['Done', C[0]], part: ['Partly', '#E0A030'], missing: ['Not found', '#E58A8A'], none: ['Not applicable', '#DDE2E8'] }
export const DEAL_COLUMNS: Column<f.Deal>[] = [
  { key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, { key: 'platform', label: 'Platform', kind: 'mono', render: (x) => <PlatformTag name={x.platform} /> }, { key: 'product', label: 'Product' },
  { key: 'from', label: 'Delivery', kind: 'mono', render: (x) => `${day(x.from)} – ${day(x.to, true)}` }, { key: 'mw', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'status', label: 'Seller found', kind: 'badge' },
]
const Traders = lazy(() => import('./MarketTraders.tsx')), Tracker = lazy(() => import('./MarketDeals.tsx'))
const VIEWS: Record<string, () => ReactNode> = {
  summary: Summary, sellers: () => <Parties side="sellers" />, buyers: () => <Parties side="buyers" />, flow: Flow, schedules: Schedules, exchange: Exchange, auctions: Auctions,
  ...Object.fromEntries(['traders', 'parties', 'trader', 'utilities'].map((id) => [id, () => <Traders view={id} />])), ...Object.fromEntries(['deals', 'patterns', 'prices'].map((id) => [id, () => <Tracker view={id} />])),
}
/** One full view of Market Monitoring, by link id. Loaded when it is first opened, because of its long lists. */
export default function MarketView({ id }: { id: string }): JSX.Element {
  const View = VIEWS[id]
  const [stack, setStack] = useState<{ kind: Kind; id: string }[]>([])
  useTarget(`#/market/${id}`, (t) => setStack([{ kind: t.kind as Kind, id: t.id }]))
  return (
    <Opener value={(kind, id) => setStack((s) => [...s, { kind, id }])}>
      <View />
      {stack.map((s, i) => <Suspense key={i} fallback={null}><MarketDetail {...s} onClose={() => setStack((all) => all.slice(0, i))} /></Suspense>)}
    </Opener>
  )
}
