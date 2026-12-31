import { createContext, lazy, Suspense, useContext, useMemo, useState, type CSSProperties, type JSX, type ReactNode } from 'react'
import { Clock3, Gavel, Leaf, MapPin, Moon, Shuffle, Sun, Sunrise, Sunset, Zap, type LucideIcon } from 'lucide-react'
import { C, Chart, Narrow, PageBody, Panel, PLATFORM_COLOR, PlatformTag, RegionMap, Segmented, TablePanel, useFilter, useWhen as usePicked, ViewToggle, type Choices, type Column, type TableOrChart } from '../components/index.ts'
import * as d from '../data/index.ts'
import { flowCurves, partyCurves, type Curves } from '../data/market-details.ts'
import * as f from '../data/market-full.ts'
import * as m from '../data/market.ts'
import { blocksOf, meanOf } from '../lib/blocks.ts'
import type { Filter } from '../lib/filters.ts'
import { avg, blockTime, fmt, fmtSigned, sum } from '../lib/format.ts'
import { useMedia, usePhone } from '../lib/hooks.ts'
import { useTarget } from '../lib/target.ts'
import { PriceScreen } from '../mobile/PriceScreen.tsx'
import { MAP_REGIONS, RealTimePrices } from './Atlas.tsx'
import { AccessParties, AccessSummary } from './MarketAccess.tsx'
import { ALLOCATED, BY_PLATFORM, CURVE_COLOR, periodOf, PriceCurves, REQUIRED, SOURCE } from './Market.tsx'
import { Forecast, PriceForecast } from './Price.tsx'
import { REGION_COLOR, SourceTiles, type Tile } from './Supply.tsx'

/** What a side panel can be about. The id is a name, or a place in its list. */
export type Kind = 'seller' | 'buyer' | 'applicant' | 'region' | 'state' | 'route' | 'schedule' | 'auction' | 'auctionBuyer' | 'trader' | 'utility' | 'deal'
export type Open = (kind: Kind, id: string) => void
/** Opens a side panel, over the page or over another one. */
export const Opener = createContext<Open>(() => {})
export const useOpen = () => useContext(Opener)

/** The date and the blocks picked for the page. `on` names the choice for a title, such as ", 3 Dec, 17:00–17:15", and is empty without one. */
export const useWhen = () => {
  const when = usePicked()
  return { ...when, on: `${when.date && `, ${day(when.date)}`}${when.name && `, ${when.name}`}` }
}
const MarketDetail = lazy(() => import('./MarketDetail.tsx'))

export const ACCESS_SOURCE = `${SOURCE}, ${m.PERIOD}`, DEAL_SOURCE = `${SOURCE}, results ${f.DEAL_PERIOD}`
export const ACCESS_COLOR: Record<f.AccessMarket, string> = { GNA: C[0], 'T-GNA': '#8B6FC0', REMC: '#D9A21B', ...CURVE_COLOR }
export const pct = (part: number, of: number) => (of ? (part / of) * 100 : 0)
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
const ROUTE_FILTERS: Filter<(typeof f.stateRoutes)[number]>[] = [{ id: 'from', label: 'Seller state', of: (r) => r.from }, { id: 'to', label: 'Buyer state', of: (r) => r.to }]
const SHAPE_NAME: Record<string, string> = { RTC: 'Round the clock', Solar: 'Solar hours', Other: 'Mixed hours' }
const SCHEDULE_FILTERS: Filter<(typeof f.schedules)[number]>[] = [
  { id: 'market', label: 'Market', of: (s) => s.market }, { id: 'trader', label: 'Trader', of: (s) => s.trader }, { id: 'shape', label: 'Hours', of: (s) => s.shape, name: (v) => SHAPE_NAME[v] ?? v }, { id: 'date', label: 'Date', of: (s) => s.date, name: (v) => day(v), inOrder: true },
]
const CEILING = m.exchange.ceiling // ₹/MWh
const BLOCK_FILTERS: Filter<(typeof m.exchangeBlocks)[number]>[] = [{ id: 'window', label: 'Time of day', of: (b) => windowAt(b.time), name: (v) => `${v}, ${f.windows.find((w) => w.name === v)!.hours}` }, { id: 'cap', label: 'DAM price ceiling', of: (b) => (b.DAM >= CEILING ? 'At ceiling' : 'Below ceiling') }]
const DAY_FILTERS: Filter<(typeof f.exchangeDays)[number]>[] = [{ id: 'exchange', label: 'Exchange', of: (r) => r.exchange }, { id: 'date', label: 'Date', of: (r) => r.date, name: (v) => day(v), inOrder: true }]
const AUCTION_FILTERS: Filter<m.Auction>[] = [
  { id: 'platform', label: 'Platform', phoneOnly: true, of: (a) => a.platform }, { id: 'product', label: 'Product', of: (a) => a.product }, { id: 'status', label: 'Status', of: (a) => a.status }, { id: 'buyer', label: 'Buyer', of: (a) => a.buyer },
  { id: 'day', label: 'Auction day', of: (a) => a.date.slice(0, 10), name: (v) => day(v, true), inOrder: true }, { id: 'month', label: 'Delivery starts in', of: (a) => m.startMonth(a.delivery), name: monthName, inOrder: true }, { id: 'required', label: 'Required', unit: 'MW', range: (a) => a.required },
]
const RESULT_FILTERS: Filter<m.Auction>[] = [...AUCTION_FILTERS, { id: 'price', label: 'Lowest price', unit: '₹/kWh', range: (a) => a.price }]

/* ---------- Open access ---------- */
/** A curve in the choice: the average MW in the blocks picked, or the MU of the date. */
const amount = (c: Curves, date: string, blocks: number[] | null) => (blocks ? avg(blocks.map((b) => c.load[b])) : c.days[+date.slice(8) - 1])
const LABEL_AT: Record<d.Region, [number, number]> = { NR: [290, 330], WR: [290, 640], SR: [370, 860], ER: [620, 560], NER: [850, 420] }
const REGION_ROUTES = m.corridors.map((c) => ({ ...c, seller: d.REGION_NAME[c.from], buyer: d.REGION_NAME[c.to], share: pct(c.value, m.flow.interRegional) }))
const STATE_TOTAL = sum(f.stateRoutes.map((r) => r.value))
const STATE_ROUTES = f.stateRoutes.map((r) => ({ ...r, share: pct(r.value, STATE_TOTAL) }))
const MATRIX_ENDS = [...d.REGIONS, 'EX']
/** Power flow in the choice: MU of the ten days or of the date, or the average MW in the blocks. What a region traded beyond its routes went through the exchanges. */
function flowIn(date: string, blocks: number[] | null) {
  if (!date && !blocks) return { ...m.flow, matrix: f.matrix, trade: m.regionTrade, regions: REGION_ROUTES, states: STATE_ROUTES }
  const on = (id: string) => { const c = flowCurves.get(id); return c ? amount(c, date, blocks) : 0 }
  const of = (side: 'seller' | 'buyer', r: d.Region) => sum((side === 'seller' ? f.sellers : f.buyers).map((p, i) => (p.region === r ? amount(partyCurves[side][i], date, blocks) : 0)))
  const matrix = new Map(d.REGIONS.flatMap((a) => d.REGIONS.map((b): [string, number] => [`${a}|${b}`, on(`${a}|${b}`)])))
  const trade = d.REGIONS.map((region) => {
    const sold = of('seller', region), bought = of('buyer', region), toExchange = Math.max(0, sold - sum(d.REGIONS.map((r) => matrix.get(`${region}|${r}`)!))), fromExchange = Math.max(0, bought - sum(d.REGIONS.map((r) => matrix.get(`${r}|${region}`)!)))
    return { region, sold, bought, exchange: toExchange + fromExchange, toExchange, fromExchange }
  })
  const bilateral = sum([...matrix.values()]), interRegional = bilateral - sum(d.REGIONS.map((r) => matrix.get(`${r}|${r}`)!))
  for (const t of trade) { matrix.set(`${t.region}|EX`, t.toExchange); matrix.set(`EX|${t.region}`, t.fromExchange) }
  const states = f.stateRoutes.map((r) => ({ ...r, value: on(`${r.from}|${r.to}`) })).filter((r) => r.value > 0), total = sum(states.map((r) => r.value))
  return {
    bilateral, interRegional, exchangeLegs: sum(trade.map((t) => t.exchange)), stateRoutes: states.length, matrix, trade,
    regions: REGION_ROUTES.map((r) => { const value = on(`${r.from}|${r.to}`); return { ...r, value, share: pct(value, interRegional) } }).filter((r) => r.value > 0), states: states.map((r) => ({ ...r, share: pct(r.value, total) })),
  }
}
const endName = (r: string) => (r === 'EX' ? 'Exchanges' : d.REGION_NAME[r as d.Region])
const PAIRS = MATRIX_ENDS.flatMap((from) => MATRIX_ENDS.map((to) => ({ from, to })))
const PAIR_FILTERS: Filter<(typeof PAIRS)[number]>[] = [{ id: 'from', label: 'Seller region', of: (p) => p.from, name: (v) => endName(v) }, { id: 'to', label: 'Buyer region', of: (p) => p.to, name: (v) => endName(v) }]
/** What each region sold to each other one. The darker, the more. Phones print region codes with the totals under them, so that every column fits. */
const Matrix = ({ pick, matrix }: { pick: string | null; matrix: Map<string, number> }) => {
  const phone = usePhone(), most = Math.max(1, ...matrix.values())
  const [pairs, filter] = useFilter('Seller region to buyer region', PAIRS, PAIR_FILTERS, 'value'), froms = [...new Set(pairs.map((p) => p.from))], tos = [...new Set(pairs.map((p) => p.to))]
  const at = (from: string, to: string) => matrix.get(`${from}|${to}`) ?? 0
  if (phone) {
    const head = (r: string, total: number) => <><abbr title={endName(r)} aria-label={endName(r)}>{r === 'EX' ? 'Exch.' : r}</abbr><b>{fmt(total)}</b></>
    return <div className="m-matrix">{filter}<p><span>Seller, total sold</span><span>Buyer, total bought</span></p><table>
      <thead><tr><td />{tos.map((to) => <th key={to} scope="col">{head(to, sum(froms.map((from) => at(from, to))))}</th>)}</tr></thead>
      <tbody>{froms.map((from) => <tr key={from}><th scope="row">{head(from, sum(tos.map((to) => at(from, to))))}</th>{tos.map((to) => <td key={to} className={pick && from !== pick && to !== pick ? 'off' : undefined}>{at(from, to) ? <Heat value={at(from, to)} max={most} /> : <span className="missing">—</span>}</td>)}</tr>)}</tbody>
    </table></div>
  }
  return (
  <div className="heat-table">{filter}<p><span className="sell">Seller, down</span><span className="buy">Buyer, across</span></p><table>
    <thead><tr><td />{tos.map((to) => <th key={to} scope="col">{endName(to)}</th>)}<th scope="col">Sold</th></tr></thead>
    <tbody>{froms.map((from) => {
      const row = tos.map((to) => at(from, to))
      return <tr key={from}><th scope="row">{endName(from)}</th>{row.map((v, i) => <td key={i} className={pick && from !== pick && tos[i] !== pick ? 'off' : undefined}>{v ? <Heat value={v} max={most} /> : <span className="missing">—</span>}</td>)}<td><b>{fmt(sum(row))}</b></td></tr>
    })}</tbody>
    <tfoot><tr><th scope="row">Bought</th>{tos.map((to) => <td key={to}><b>{fmt(sum(froms.map((from) => at(from, to))))}</b></td>)}<td /></tr></tfoot>
  </table></div>
  )
}
function Flow() {
  const open = useOpen()
  const [region, setRegion] = useState<string | null>(null)
  const [by, setBy] = useState<'matrix' | 'regions' | 'states'>('matrix')
  const toggle = <Segmented label="Routes as" value={by} onChange={setBy} options={[{ value: 'matrix', label: 'Matrix' }, { value: 'regions', label: 'Regions' }, { value: 'states', label: 'States' }]} />
  const { date, blocks, on, name } = useWhen(), flow = useMemo(() => flowIn(date, blocks), [date, blocks]), unit = blocks ? 'MW' : 'MU', all = sum(flow.trade.map((r) => r.sold)), top = (rows: { value: number }[]) => Math.max(1, ...rows.map((r) => r.value))
  const of = (from: string | null, to: string | null) => !region || from === region || to === region
  return (
    <PageBody
      kpis={[
        { label: 'Bilateral flow', value: fmt(flow.bilateral), unit, sub: blocks ? `${name}, average day` : date ? day(date) : m.PERIOD }, { label: 'Between regions', value: fmt(flow.interRegional), unit, sub: `${fmt(pct(flow.interRegional, flow.bilateral), 1)}% of bilateral` },
        { label: 'Within a region', value: fmt(flow.bilateral - flow.interRegional), unit }, { label: 'Exchange trades', value: fmt(flow.exchangeLegs), unit }, { label: 'State routes', value: fmt(flow.stateRoutes) },
      ]}
      top={<SourceTiles slim pick={region} onPick={setRegion} items={flow.trade.map((r): Tile => ({ id: r.region, label: d.REGION_NAME[r.region], icon: MapPin, color: REGION_COLOR[r.region], value: fmt(r.sold), unit: `${unit} sold`, share: pct(r.sold, all), facts: [['Bought', fmt(r.bought), unit], [r.bought > r.sold ? 'Net buyer' : 'Net seller', fmt(Math.abs(r.bought - r.sold)), unit], date && blocks ? [`Net, ${day(date)}`, fmtSigned(f.netDays[+date.slice(8) - 1][r.region]), 'MU'] : ['Exchange', fmt(r.exchange), unit]] }))} />}
      panes={[
        { id: 'map', label: 'Net position', node: <Panel title={`Net position by region${on}`}><RegionMap unit={unit} onOpen={(r) => open('region', r)} regionOf={(s) => MAP_REGIONS.find((r) => r.states.includes(s))?.id} regions={flow.trade.map((r) => ({ id: r.region, label: d.REGION_NAME[r.region], buy: r.bought, sell: r.sold, net: r.sold - r.bought, at: LABEL_AT[r.region] }))} /></Panel> },
        { id: 'table', label: 'Routes', node: by === 'matrix' ? <Panel title={`Seller region to buyer region, ${unit}${on}`} actions={toggle}><Matrix pick={region} matrix={flow.matrix} /></Panel> : by === 'regions' ? (
          <TablePanel key={`r${region}`} title={`Routes between regions${on}`} actions={toggle} search={false} onOpen={(r) => open('route', `${r.from}|${r.to}`)} direct openLabel="Open route" source={ACCESS_SOURCE} rows={flow.regions.filter((r) => of(r.from, r.to))} initialSort={{ key: 'value', dir: -1 }} columns={[
            { key: 'seller', label: 'Seller region' }, { key: 'buyer', label: 'Buyer region' }, { key: 'value', label: blocks ? 'Power' : 'Energy', unit, kind: 'num', digits: 1, bar: { max: top(flow.regions), color: (r) => REGION_COLOR[r.from as d.Region] } }, { key: 'share', label: 'Share', unit: '% between regions', kind: 'num', digits: 1 },
          ]} />
        ) : (
          <TablePanel key={`states${on}`} filters={ROUTE_FILTERS} title={`Routes between states${on}`} actions={toggle} onOpen={(r) => open('route', `${r.from}|${r.to}`)} direct openLabel="Open route" source={ACCESS_SOURCE} rows={flow.states.filter((r) => of(r.fromRegion, r.toRegion))} initialSort={{ key: 'value', dir: -1 }} columns={[
            { key: 'from', label: 'Seller state' }, { key: 'to', label: 'Buyer state' }, { key: 'value', label: blocks ? 'Power' : 'Energy', unit, kind: 'num', digits: 1, bar: { max: top(flow.states), color: (r) => (r.fromRegion ? REGION_COLOR[r.fromRegion] : C[4]) } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'seller', label: 'Largest seller' }, { key: 'buyer', label: 'Largest buyer' },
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
  const { date, fits, on } = useWhen(), ok = (s: (typeof f.schedules)[number]) => (!date || s.date === date) && fits(s.hours)
  const listed = f.schedules.filter(ok), linked = listed.filter((s) => s.linked), energy = (rows: typeof listed) => sum(rows.map((s) => s.energy))
  return <PageBody
    kpis={on ? [
      { label: 'Listed schedules', value: fmt(listed.length), sub: `of the ${f.schedules.length} listed` }, { label: 'Their energy', value: fmt(energy(listed), 1), unit: 'MU' }, ...(date ? [{ label: 'All energy sold that day', value: fmt(f.accessDays[+date.slice(8) - 1].energy), unit: 'MU' }] : []),
      { label: 'Sellers', value: fmt(new Set(listed.map((s) => s.seller)).size) }, { label: 'Buyers', value: fmt(new Set(listed.map((s) => s.buyer)).size) }, { label: 'From reverse auctions', value: fmt(linked.length), sub: `${fmt(energy(linked), 1)} MU` },
    ] : [
      { label: 'Schedules', value: fmt(f.access.schedules), sub: m.PERIOD }, { label: 'Energy sold', value: fmt(f.access.energy), unit: 'MU' }, { label: 'Sellers', value: fmt(f.sellers.length) }, { label: 'Buyers', value: fmt(f.buyers.length) },
      { label: 'From reverse auctions', value: fmt(f.access.linkedSchedules), sub: `${fmt(f.access.linkedEnergy, 1)} MU` },
    ]}
    top={<SourceTiles slim items={on ? f.shapes.map((s): Tile => {
      const rows = listed.filter((x) => (SHAPE_NAME[x.shape] ?? x.shape) === s.name)
      return { id: s.name, label: s.name, icon: SHAPE_LOOK[s.name][0], color: SHAPE_LOOK[s.name][1], value: fmt(energy(rows), 1), unit: 'MU listed', share: pct(energy(rows), energy(listed)), facts: [['Schedules', fmt(rows.length), ''], ['Sellers', fmt(new Set(rows.map((x) => x.seller)).size), '']] }
    }) : f.shapes.map((s): Tile => ({ id: s.name, label: s.name, icon: SHAPE_LOOK[s.name][0], color: SHAPE_LOOK[s.name][1], value: fmt(s.energy, s.energy < 100 ? 1 : 0), share: pct(s.energy, f.access.energy), facts: [['Sellers', fmt(s.sellers), ''], ['Per seller', fmt(s.energy / s.sellers, 1), 'MU']] }))} />}
    columns="4fr 8fr"
    panes={[
      { id: 'days', label: 'Days', node: <Panel title={on ? 'Energy of the matching schedules' : 'Energy sold each day'}><Chart label="Energy sold each day" data={on ? TEN_DAYS.filter((x) => !date || x === date).map((x) => ({ day: day(x), energy: energy(listed.filter((s) => s.date === x)) })) : f.accessDays} x="day" unit="MU" digits={on ? 1 : 0} series={[{ key: 'energy', name: 'Energy sold', color: C[0], type: 'bar' }]} /></Panel> },
      { id: 'table', label: 'Schedules', node: (
        <TablePanel filters={SCHEDULE_FILTERS} key={show + on} title={on && show !== 'linked' ? `Of the ${SCHEDULE_TITLES[show]}${on}` : SCHEDULE_TITLES[show] + on} actions={<Segmented label="Schedules" value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'bilateral', label: 'Bilateral' }, { value: 'exchange', label: 'Exchange' }, { value: 'linked', label: 'From auctions' }]} />} onOpen={(s) => open('schedule', String(f.schedules.indexOf(s)))} direct openLabel="Open schedule" source={ACCESS_SOURCE} rows={on ? SCHEDULE_LISTS[show].filter(ok) : SCHEDULE_LISTS[show]} initialSort={{ key: 'energy', dir: -1 }} columns={[
          { key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, { key: 'trader', label: 'Trader' }, { key: 'date', label: 'Date', kind: 'mono', render: (s) => day(s.date) }, { key: 'market', label: 'Market', kind: 'mono', render: (s) => <MarketTag id={s.market} /> }, { key: 'hours', label: 'Hours', kind: 'mono' },
          { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 1, bar: { max: SCHEDULE_LISTS[show][0].energy, color: (s) => ACCESS_COLOR[s.market] } }, { key: 'peak', label: 'Highest block', unit: 'MW', kind: 'num' },
        ]} />
      ) },
    ]}
  />
}

/* ---------- Markets ---------- */
const CLEARED = sum(Object.values(m.clearing).map((c) => c.volume))
/** Averages of the cheapest and of the dearest 16 blocks in a row. */
const fourHoursOf = (row: number[]) => { const runs = Array.from({ length: 81 }, (_, i) => avg(row.slice(i, i + 16))); return { low: Math.min(...runs), high: Math.max(...runs) } }
const PRODUCT_TILES = [['DAM', 'Day-ahead (DAM)', Zap], ['RTM', 'Real-time (RTM)', Clock3], ['GDAM', 'Green day-ahead (GDAM)', Leaf]] as const
function Exchange() {
  const wide = useMedia('(min-width: 1280px)')
  const [product, setProduct] = useState<f.Product>('DAM')
  const [chart, setChart] = useState<'prices' | 'volume'>('prices')
  const [by, setBy] = useState<'blocks' | 'days' | 'peaks'>('blocks')
  const phone = usePhone(), [view, setView] = useState<TableOrChart>('table'), views = !phone && <ViewToggle value={view} onChange={setView} /> // phones show both
  const toggle = <><Segmented label="Table of" value={by} onChange={setBy} options={[{ value: 'blocks', label: 'Blocks' }, { value: 'days', label: 'Days' }, { value: 'peaks', label: 'Peaks' }]} />{views}</>
  const prices = (['DAM', 'RTM', 'GDAM'] as const).map((key) => ({ key, label: key, color: CURVE_COLOR[key], unit: '₹/MWh', kind: 'num' as const }))
  const { date, blocks: only, name, on } = useWhen(), at = +date.slice(8) - 1
  /** IEX price of each block picked, on each date shown. */
  const inBlocks = (p: f.Product) => (only ? TEN_DAYS.flatMap((x, i) => (date && x !== date ? [] : only.map((b) => ({ when: date ? blockTime(b) : `${day(x)}, ${blockTime(b)}`, price: f.heat[p][i][b] })))) : [])
  const picked = inBlocks(product), byPrice = picked.toSorted((a, b) => a.price - b.price)
  const blocks = date ? m.exchangeBlocks.map((r, b) => ({ ...r, DAM: f.heat.DAM[at][b], RTM: f.heat.RTM[at][b], GDAM: f.heat.GDAM[at][b] })) : m.exchangeBlocks
  const every = f.exchangeDays.filter((r) => r.product === product), market = every.filter((r) => !date || r.date === date), allDays = every.filter((r) => r.exchange === 'IEX'), days = market.filter((r) => r.exchange === 'IEX'), of = (key: 'cleared' | 'buy' | 'sell' | 'cap') => sum(days.map((r) => r[key]))
  const low = Math.min(...days.map((r) => r.low!)), peakAt = f.windows.map((w) => w.name).reduce((a, b) => (f.demand[b as 'Night'] > f.demand[a as 'Night'] ? b : a))
  return (
    <PageBody
      kpis={only ? [
        { label: `IEX ${product} price`, value: fmt(avg(picked.map((x) => x.price))), unit: '₹/MWh', sub: `average, ${name}` },
        ...(date ? [{ label: 'Whole-day average', value: fmt(avg(f.heat[product][at])), unit: '₹/MWh' }] : []),
        ...(picked.length > 1 ? [{ label: 'Lowest price', value: fmt(byPrice[0].price), unit: '₹/MWh', sub: byPrice[0].when }, { label: 'Highest price', value: fmt(byPrice.at(-1)!.price), unit: '₹/MWh', sub: byPrice.at(-1)!.when }] : []),
        { label: 'Blocks at the ceiling', value: fmt(picked.filter((x) => x.price >= CEILING).length), sub: `of ${picked.length}` },
        ...(!date && product === 'DAM' ? [{ label: 'Average cleared', value: fmt(meanOf(m.exchangeBlocks, only).cleared), unit: 'MW' }] : []),
      ] : [
        { label: `IEX ${product} price`, value: fmt(sum(days.map((r) => r.price! * r.cleared)) / of('cleared')), unit: '₹/MWh' }, { label: 'Lowest price', value: fmt(low), unit: '₹/MWh', sub: day(days.find((r) => r.low === low)!.date) }, { label: 'Blocks at the ceiling', value: fmt(of('cap')), sub: `of ${days.length * 96}` },
        { label: 'Cleared', value: fmt(of('cleared')), unit: 'MU' }, { label: 'Buy bids', value: fmt(of('buy') / of('sell'), 2), unit: '× sell bids' }, ...(date ? [] : [{ label: 'Peak demand', value: fmt(f.demand[peakAt as 'Night'] / 1000, 1), unit: 'GW', sub: f.demand.at[peakAt] }]),
      ]}
      top={<SourceTiles slim pick={product} onPick={(id) => id && setProduct(id as f.Product)} items={PRODUCT_TILES.map(([k, label, icon]): Tile => {
        const look = { id: k, label, icon, color: CURVE_COLOR[k] }
        if (only) {
          const of = inBlocks(k).map((x) => x.price)
          return { ...look, value: fmt(avg(of)), unit: '₹/MWh on IEX', share: 0, whole: true, facts: [['Lowest', fmt(Math.min(...of)), '₹/MWh'], ['Highest', fmt(Math.max(...of)), '₹/MWh'], ['At the ceiling', fmt(of.filter((v) => v >= CEILING).length), `of ${of.length}`]] }
        }
        if (date) {
          const that = f.exchangeDays.filter((r) => r.date === date), rows = that.filter((r) => r.product === k), volume = sum(rows.map((r) => r.cleared)), four = fourHoursOf(f.heat[k][at])
          return { ...look, value: fmt(volume), unit: 'MU cleared', share: pct(volume, sum(that.map((r) => r.cleared))), facts: [['Price (MCP)', fmt(sum(rows.map((r) => (r.price ?? 0) * r.cleared)) / volume), '₹/MWh'], ['Cheapest 4 hours', fmt(four.low), '₹/MWh'], ['Dearest 4 hours', fmt(four.high), '₹/MWh']] }
        }
        return { id: k, label, icon, color: CURVE_COLOR[k], value: fmt(m.clearing[k].volume), unit: 'MU cleared', share: pct(m.clearing[k].volume, CLEARED), facts: [['Price (MCP)', fmt(m.clearing[k].price), '₹/MWh'], ['Cheapest 4 hours', fmt(f.fourHours[k].low), '₹/MWh'], ['Dearest 4 hours', fmt(f.fourHours[k].high), '₹/MWh']],
      } })} />}
      panes={[
        { id: 'chart', label: 'Prices', node: (
          <Panel title={{ prices: only && !date ? `IEX price each day${on}` : date ? `IEX price by time of day, ${day(date)}` : 'Price by time of day', volume: only && product === 'DAM' ? `IEX DAM volume through the average day` : `IEX ${product} volume each day${only ? ', all blocks' : ''}` }[chart]} actions={<><Segmented label="Chart of" value={chart} onChange={setChart} options={[{ value: 'prices', label: 'Prices' }, { value: 'volume', label: 'Volume' }]} />{views}</>}>
            {chart === 'prices' ? (!only || date ? <PriceCurves key={date} data={blocks} marks={only} markName={name} />
              : <Chart key="block" label={`IEX price each day${on}`} data={TEN_DAYS.map((x, i) => ({ day: day(x), ...Object.fromEntries((['DAM', 'RTM', 'GDAM'] as const).map((p) => [p, avg(only.map((b) => f.heat[p][i][b]))])) }))} x="day" unit="₹/MWh" domain={[0, 12000]} ticks={[0, 4000, 8000, 12000]} refY={{ y: CEILING, label: `Ceiling ₹${fmt(CEILING)}` }} series={(['DAM', 'RTM', 'GDAM'] as const).map((p) => ({ key: p, name: p, color: CURVE_COLOR[p] }))} />)
              : only && product === 'DAM' ? <Chart key="mw" label="IEX DAM volume in each block of the average day" data={m.exchangeBlocks} marks={only} markName={name} x="block" unit="MW" series={[{ key: 'cleared', name: 'Cleared', color: CURVE_COLOR.DAM, type: 'soft' }, { key: 'buy', name: 'Buy bids', color: C[2] }, { key: 'sell', name: 'Sell bids', color: C[3] }]} />
              : <Chart label={`IEX ${product} volume each day`} data={allDays.map((r) => ({ ...r, day: day(r.date) }))} x="day" unit="MU" digits={1} series={[{ key: 'cleared', name: 'Cleared', color: CURVE_COLOR[product], type: 'bar' }, { key: 'buy', name: 'Buy bids', color: C[1] }, { key: 'sell', name: 'Sell bids', color: C[3] }]} />}
          </Panel>
        ) },
        { id: 'table', label: 'Table', node: by === 'blocks' ? (
          <TablePanel key={`blocks${on}`} filters={date ? BLOCK_FILTERS.slice(0, 1) : BLOCK_FILTERS} title={date ? `IEX price of each block${on}` : `Average of each block${on}`} actions={toggle} search={false} source={ACCESS_SOURCE} rows={only ? blocks.filter((_, b) => only.includes(b)) : blocks} initialSort={{ key: 'title', dir: 1 }} columns={[
            { key: 'title', label: 'Time block', kind: 'mono' }, ...prices, ...(date ? [] : [{ key: 'cleared', label: 'DAM cleared', unit: 'MW', kind: 'num' }] as const), ...(wide && !date ? [{ key: 'buy', label: 'Buy bids', unit: 'MW', kind: 'num' }, { key: 'sell', label: 'Sell bids', unit: 'MW', kind: 'num' }] as const : []),
          ]} />
        ) : by === 'days' && only ? (
          <TablePanel key={`iex${product}${on}`} title={`IEX ${product} each day${on}`} actions={toggle} search={false} source={ACCESS_SOURCE} initialSort={{ key: 'date', dir: 1 }} rows={TEN_DAYS.flatMap((x, i) => { const v = only.map((b) => f.heat[product][i][b]); return date && x !== date ? [] : [{ date: x, price: avg(v), low: Math.min(...v), high: Math.max(...v), cap: v.filter((p) => p >= CEILING).length }] })} columns={[
            { key: 'date', label: 'Date', kind: 'mono', render: (r) => day(r.date) }, { key: 'price', label: 'Average price', unit: '₹/MWh', kind: 'num' }, { key: 'low', label: 'Lowest', unit: '₹/MWh', kind: 'num' }, { key: 'high', label: 'Highest', unit: '₹/MWh', kind: 'num' }, { key: 'cap', label: 'Ceiling', unit: 'blocks', kind: 'num' },
          ]} />
        ) : by === 'days' ? (
          <TablePanel key={product + date} filters={DAY_FILTERS} title={`${product} on every exchange${date && `, ${day(date)}`}`} actions={toggle} search={false} source={ACCESS_SOURCE} rows={market} initialSort={{ key: 'cleared', dir: -1 }} columns={[
            { key: 'date', label: 'Date', kind: 'mono', render: (r) => day(r.date) }, { key: 'exchange', label: 'Exchange', kind: 'mono', render: (r) => <PlatformTag name={r.exchange} /> }, { key: 'price', label: 'Price', unit: '₹/MWh', kind: 'num' }, ...(wide ? [{ key: 'high', label: 'Highest', unit: '₹/MWh', kind: 'num' }, { key: 'low', label: 'Lowest', unit: '₹/MWh', kind: 'num' }] as const : []),
            { key: 'cap', label: 'Ceiling', unit: 'blocks', kind: 'num' }, { key: 'cleared', label: 'Cleared', unit: 'MU', kind: 'num', digits: 1 }, { key: 'ratio', label: 'Buy bids', unit: '× sell bids', kind: 'num', digits: 2 }, { key: 'unmet', label: 'Not met', unit: 'MU', kind: 'num', digits: 1 },
          ]} />
        ) : (
          <TablePanel key="peaks" roomy title={`IEX ${product} and demand, highest blocks${on && `, ${m.PERIOD}`}`} actions={toggle} search={false} source={ACCESS_SOURCE} rows={f.positions(product)} columns={[
            { key: 'name', label: 'Load' }, { key: 'average', label: 'Average', unit: 'MW', kind: 'num' }, ...f.windows.filter((w) => !only || only.some((b) => blocksOf(w.hours).has(b))).map((w) => ({ key: w.name as 'Night', label: w.name, unit: w.hours, kind: 'num' as const, render: (r: (typeof f)['demand']) => <span className="peak-cell">{fmt(r[w.name as 'Night'])}<small>{r.at[w.name]}</small></span> })),
          ]} />
        ) },
      ].filter((p) => phone || p.id === view)}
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
const buyersOf = (auctions: m.Auction[]) => [...Map.groupBy(auctions, (a) => a.buyer)].map(([buyer, rows]) => {
  const done = rows.filter((a) => a.allocated !== null), won = rows.flatMap((a) => PARTS.get(a.no) ?? []).filter((p) => p.allocated && p.price), mw = sum(won.map((p) => p.allocated!)), allocated = sum(done.map((a) => a.allocated!)), of = sum(done.map((a) => a.required))
  return { buyer, auctions: rows.length, required: sum(rows.map((a) => a.required)), allocated, fill: of ? pct(allocated, of) : null, price: mw ? sum(won.map((p) => p.allocated! * p.price!)) / mw : null }
}).sort((a, b) => b.required - a.required)
export const AUCTION_BUYERS = buyersOf(m.auctions)
/** Average price weighted by the MW allocated, ₹/kWh. */
const wonAt = (rows: m.Auction[]) => { const won = rows.flatMap((a) => PARTS.get(a.no) ?? []).filter((p) => p.allocated && p.price), mw = sum(won.map((p) => p.allocated!)); return mw ? sum(won.map((p) => p.allocated! * p.price!)) / mw : null }
const auctionDays = (rows: m.Auction[]) => [...Map.groupBy(rows, (a) => a.date.slice(0, 10))].sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => ({ day: day(date), allocated: sum(rows.map((a) => a.allocated!)), missing: sum(rows.map((a) => a.required - a.allocated!)) }))
function Auctions() {
  const open = useOpen(), roomy = useMedia('(min-width: 1400px)')
  const [show, setShow] = useState<'results' | 'notices' | 'buyers' | 'days'>('results')
  const [platform, setPlatform] = useState<string | null>(null)
  const { date, fits, on } = useWhen(), ok = (a: m.Auction) => (!date || a.date.startsWith(date)) && fits((PARTS.get(a.no) ?? []).map((p) => p.hours ?? '').join(', ')) // the hours of all its parts
  const all = m.auctions.filter(ok), done = RESULTS.filter(ok), waiting = NOTICES.filter(ok), buyers = on ? buyersOf(all) : AUCTION_BUYERS
  const gotOf = (list: m.Auction[]) => sum(list.map((a) => a.allocated ?? 0)), askedOf = (list: m.Auction[]) => sum(list.map((a) => a.required)), got = on ? gotOf(done) : ALLOCATED, wanted = on ? askedOf(done) : REQUIRED
  const covers = on ? done.map((a) => a.cover).filter((v) => v !== null).sort((a, b) => a - b) : COVERS
  const platforms = on ? BY_PLATFORM.map(({ name }) => { const mine = done.filter((a) => a.platform === name); return { name, allocated: gotOf(mine), auctions: all.filter((a) => a.platform === name).length, fill: mine.length ? pct(gotOf(mine), askedOf(mine)) : null, price: wonAt(mine) } }) : BY_PLATFORM
  const results = show === 'results', rows = (results ? done : waiting).filter((a) => !platform || a.platform === platform)
  const toggle = <Segmented label="Auctions" value={show} onChange={setShow} options={[{ value: 'results', label: `Results (${done.length})` }, { value: 'notices', label: `Upcoming (${waiting.length})` }, { value: 'buyers', label: `Buyers (${buyers.length})` }, { value: 'days', label: 'Trend' }]} />
  return (
    <PageBody
      kpis={[
        { label: 'Auctions', value: fmt(all.length), sub: on ? on.slice(2) : m.AUCTION_PERIOD }, { label: 'Allocated', value: fmt(got), unit: 'MW' }, { label: 'Fill rate', value: fmt(wanted ? pct(got, wanted) : null, 1), unit: '%' },
        { label: 'Average price', value: fmt(on ? wonAt(done) : m.auctionPrice.All, 2), unit: '₹/kWh' }, { label: 'Accepted', value: fmt(done.filter((a) => a.status === 'Accepted').length), sub: `of ${done.length} results` }, { label: 'Offered', value: fmt(covers[covers.length >> 1], 2), unit: '× asked for', sub: `median of ${covers.length}` },
      ]}
      top={<SourceTiles slim pick={platform} onPick={setPlatform} items={platforms.map((p): Tile => ({ id: p.name, label: p.name, icon: Gavel, color: PLATFORM_COLOR[p.name], value: fmt(p.allocated), unit: 'MW allocated', share: pct(p.allocated, got), facts: [['Fill rate', fmt(p.fill, 1), '%'], ['Average price', fmt(p.price, 2), '₹/kWh'], ['Auctions', fmt(p.auctions), '']] }))} />}
      panes={[{ id: 'table', label: 'Auctions', node: show === 'days' ? (
        <Panel title="MW asked for, by day of the result" actions={toggle}><Chart label="MW allocated and not filled, by day of the result" data={auctionDays(done)} x="day" unit="MW" series={[{ key: 'allocated', name: 'Allocated', color: C[0], type: 'bar', stack: true }, { key: 'missing', name: 'Not filled', color: '#A6C6CA', type: 'bar', stack: true }]} /></Panel>
      ) : show === 'buyers' ? (
        <TablePanel key={`buyers${on}`} title={`Buyers, all platforms${on}`} onOpen={(b) => open('auctionBuyer', b.buyer)} direct openLabel="Open buyer" actions={toggle} source={`${SOURCE}, ${m.AUCTION_PERIOD}`} rows={buyers} initialSort={{ key: 'required', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer' }, { key: 'auctions', label: 'Auctions', kind: 'num' }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num', bar: { max: buyers[0]?.required ?? 1 } }, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num' }, { key: 'fill', label: 'Fill rate', unit: '%', kind: 'num' }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2 },
        ]} />
      ) : (
        <TablePanel key={show + on} filters={results ? RESULT_FILTERS : AUCTION_FILTERS} title={`${results ? 'Latest results' : 'Upcoming notices'}${on}`} onOpen={(a) => open('auction', a.no)} direct openLabel="Open auction" actions={toggle} source={`${SOURCE}, ${m.AUCTION_PERIOD}`} rows={rows} initialSort={{ key: 'date', dir: -1 }} columns={[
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
  realtime: RealTimePrices, forecast: () => (usePhone() ? <PriceScreen /> : <PriceForecast />), dam: () => <Forecast market="DAM" />, rtm: () => <Forecast market="RTM" />,
  summary: AccessSummary, sellers: () => <AccessParties side="seller" />, buyers: () => <AccessParties side="buyer" />, flow: Flow, schedules: Schedules, exchange: Exchange, auctions: Auctions,
  ...Object.fromEntries(['traders', 'parties', 'trader', 'utilities'].map((id) => [id, () => <Traders view={id} />])), ...Object.fromEntries(['deals', 'patterns', 'prices'].map((id) => [id, () => <Tracker view={id} />])),
}
const datesOf = (dates: string[]) => [...new Set(dates.map((x) => x.slice(0, 10)))].sort()
const TEN_DAYS = datesOf(f.exchangeDays.map((r) => r.date)), DEAL_DATES = datesOf(f.deals.map((x) => x.date))
const FILED = monthsBetween('2025-09', '2026-08'), NO_HOURS = 'Traders file monthly totals without time blocks, so these figures are for all hours.'
const AVERAGE = `Figures in MW are the average of these blocks over ${m.PERIOD}.`
/** The date and the time blocks of each page, and what they cannot change there. Summary, Sellers and Buyers have filters of their own. */
const PAGES: Record<string, Omit<Choices, 'period'>> = {
  flow: { what: 'Delivery date', dates: TEN_DAYS, blocks: 'figures', bothNote: AVERAGE },
  schedules: { what: 'Delivery date', dates: TEN_DAYS, blocks: 'rows' }, exchange: { what: 'Delivery date', dates: TEN_DAYS, blocks: 'figures' }, auctions: { what: 'Auction date', dates: datesOf(m.auctions.map((a) => a.date)), blocks: 'rows' },
  traders: { what: 'Month', dates: FILED, blocks: 'figures', blockNote: NO_HOURS, dateNote: `The list of states is for ${m.TRADER_PERIOD}.` },
  parties: { what: 'Month', dates: FILED, blocks: 'figures', blockNote: NO_HOURS, dateNote: `Buyers and sellers are only totalled for ${m.TRADER_PERIOD}, so these figures stay the same.` },
  trader: { what: 'Month', dates: FILED, blocks: 'figures', blockNote: NO_HOURS, dateNote: `Volume, shares and margin are for the month. Buyers, sellers and pairs are for ${m.TRADER_PERIOD}.` },
  utilities: { what: 'Month', dates: FILED, blocks: 'rows', blockNote: 'Delivery hours follow the time blocks. The rest is for all hours.', dateNote: `Volume is for the month. The lists are for ${m.TRADER_PERIOD}.` },
  deals: { what: 'Result date', dates: DEAL_DATES, blocks: 'rows' }, prices: { what: 'Result date', dates: DEAL_DATES, blocks: 'rows' },
  patterns: { what: 'Result date', dates: datesOf(f.events.flatMap((e) => e.date ?? [])), blocks: 'rows', blockNote: 'Hours are only known for auctions with an award, so the others are left out.' },
}
const choicesOf = (id: string): Choices => ({ period: periodOf(id)!, ...PAGES[id] })
/** One full view of Market Monitoring, by link id. Loaded when it is first opened, because of its long lists. */
export default function MarketView({ id }: { id: string }): JSX.Element {
  const View = VIEWS[id]
  const [stack, setStack] = useState<{ kind: Kind; id: string }[]>([])
  useTarget(`#/market/${id}`, (t) => setStack([{ kind: t.kind as Kind, id: t.id }]))
  return (
    <Opener value={(kind, id) => setStack((s) => [...s, { kind, id }])}>
      {PAGES[id] ? <Narrow {...choicesOf(id)}><View /></Narrow> : <View />}
      {stack.map((s, i) => <Suspense key={i} fallback={null}><MarketDetail {...s} onClose={() => setStack((all) => all.slice(0, i))} /></Suspense>)}
    </Opener>
  )
}
