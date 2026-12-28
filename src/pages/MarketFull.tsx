import { createContext, lazy, Suspense, useContext, useState, type CSSProperties, type JSX, type ReactNode } from 'react'
import { ArrowLeftRight, Briefcase, Building2, CalendarCheck, CircleCheck, CircleHelp, Clock3, FileQuestion, FileText, Gavel, Leaf, Link2, MapPin, Moon, Scale, Shuffle, Sun, Sunrise, Sunset, TrendingDown, TriangleAlert, Trophy, Zap, type LucideIcon } from 'lucide-react'
import { BarList, C, Chart, Legend, PageBody, Panel, PLATFORM_COLOR, PlatformTag, RegionMap, Segmented, ShareMap, TablePanel, type Column } from '../components/index.ts'
import * as d from '../data/index.ts'
import * as f from '../data/market-full.ts'
import * as m from '../data/market.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { useMedia } from '../lib/hooks.ts'
import { MAP_REGIONS } from './Atlas.tsx'
import { ALLOCATED, BY_PLATFORM, CURVE_COLOR, PRODUCT_COLOR, PriceCurves, REQUIRED, SOURCE, ZONES } from './Market.tsx'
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
const count = <R,>(rows: R[], key: (r: R) => string | null) => {
  const all = new Map<string, number>()
  for (const r of rows) { const k = key(r); if (k) all.set(k, (all.get(k) ?? 0) + 1) }
  return [...all].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
}
export const day = (iso: string, year?: boolean) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' })
export const RegionTag = ({ id }: { id: d.Region | null }) => (id ? <span className="region-tag" title={d.REGION_NAME[id]} style={{ '--c': REGION_COLOR[id] } as CSSProperties}>{id}</span> : <span className="missing">—</span>)
export const MarketTag = ({ id }: { id: f.AccessMarket }) => <span className="venue" style={{ '--c': ACCESS_COLOR[id] } as CSSProperties}>{id}</span>

/* ---------- Open access ---------- */
const PARTY_LISTS = { sellers: f.sellers, buyers: f.buyers }
function Summary() {
  const open = useOpen()
  const [market, setMarket] = useState<string | null>(null)
  const [who, setWho] = useState<'sellers' | 'buyers' | 'applicants'>('sellers')
  const shown = f.MARKETS.filter((k) => !market || k === market)
  return (
    <PageBody
      kpis={[
        { label: 'Energy scheduled', value: fmt(f.access.energy), unit: 'MU', sub: m.PERIOD }, { label: 'Average day', value: fmt(f.access.perDay), unit: 'MU' },
        { label: 'Sellers', value: fmt(f.sellers.length) }, { label: 'Buyers', value: fmt(f.buyers.length) }, { label: 'Applicants', value: fmt(f.access.applicants) },
        { label: 'From reverse auctions', value: fmt(f.access.linkedEnergy, 1), unit: 'MU', sub: `${f.access.linkedSchedules} schedules` },
      ]}
      top={<SourceTiles pick={market} onPick={setMarket} items={f.MARKETS.map((k): Tile => {
        const load = f.accessBlocks.map((b) => b[k])
        return { id: k, label: k, icon: k === 'REMC' ? Sun : k === 'GDAM' ? Leaf : k === 'DAM' || k === 'RTM' ? Zap : ArrowLeftRight, color: ACCESS_COLOR[k], value: fmt(f.access.sold[k]), share: pct(f.access.sold[k], f.access.energy), facts: [['Highest', fmt(Math.max(...load) / 1000, 1), 'GW'], ['Lowest', fmt(Math.min(...load) / 1000, 1), 'GW']] }
      })} />}
      columns="11fr 9fr"
      panes={[
        { id: 'day', label: 'Average day', node: <Panel title={market ? `${market} through the average day` : 'Open access through the average day'}><Chart key={market} label="Energy sold in each block, by market" data={f.accessBlocks} x="block" continuous unit="MW" series={shown.map((k) => ({ key: k, name: k, color: ACCESS_COLOR[k], type: market ? 'soft' as const : 'area' as const }))} /></Panel> },
        { id: 'top', label: 'Largest', node: (
          <Panel title={`Largest ${who}`} actions={<Segmented label="Largest" value={who} onChange={setWho} options={[{ value: 'sellers', label: 'Sellers' }, { value: 'buyers', label: 'Buyers' }, { value: 'applicants', label: 'Applicants' }]} />}>
            <BarList unit="MU" items={who === 'applicants' ? f.applicants.map((a) => ({ ...a, onOpen: () => open('applicant', a.label) })) : PARTY_LISTS[who].slice(0, 10).map((p) => ({ label: p.name, value: p.energy, onOpen: () => open(who === 'sellers' ? 'seller' : 'buyer', p.name) }))} />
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
        { label: one + 's', value: fmt(all.length), sub: `${verb} ${fmt(total)} MU` }, { label: `Large ${side}`, value: fmt(all.filter((p) => p.energy >= 100).length), sub: '10 MU a day or more' }, { label: `Median ${one.toLowerCase()}`, value: fmt(all[all.length >> 1].energy, 1), unit: 'MU' },
        { label: 'Share of top 5', value: topShare(all, 5), unit: '%' }, { label: 'Share of top 10', value: topShare(all, 10), unit: '%' }, { label: 'In reverse auctions', value: fmt(all.filter((p) => p.linked).length), unit: side },
      ]}
      top={<SourceTiles pick={region} onPick={setRegion} items={d.REGIONS.map((r): Tile => {
        const rows = all.filter((p) => p.region === r), energy = sum(rows.map((p) => p.energy))
        return { id: r, label: d.REGION_NAME[r], icon: MapPin, color: REGION_COLOR[r], value: fmt(energy), share: pct(energy, total), facts: [[one + 's', fmt(rows.length), ''], ['Largest', fmt(rows[0].energy), 'MU']] }
      }).sort((a, b) => b.share - a.share)} />}
      panes={[{ id: 'table', label: one + 's', node: <TablePanel key={region} title={region ? `${d.REGION_NAME[region as d.Region]} ${side}` : `All ${side}`} source={ACCESS_SOURCE} rows={region ? all.filter((p) => p.region === region) : all} initialSort={{ key: 'energy', dir: -1 }} columns={columns} onOpen={(p) => open(side === 'sellers' ? 'seller' : 'buyer', p.name)} direct openLabel={`Open ${one.toLowerCase()}`} /> }]}
    />
  )
}

const LABEL_AT: Record<d.Region, [number, number]> = { NR: [290, 330], WR: [290, 640], SR: [370, 860], ER: [620, 560], NER: [850, 420] }
const REGION_ROUTES = m.corridors.map((c) => ({ ...c, seller: d.REGION_NAME[c.from], buyer: d.REGION_NAME[c.to], share: pct(c.value, m.flow.interRegional) }))
const STATE_TOTAL = sum(f.stateRoutes.map((r) => r.value))
const STATE_ROUTES = f.stateRoutes.map((r) => ({ ...r, share: pct(r.value, STATE_TOTAL) }))
const SOLD = sum(m.regionTrade.map((r) => r.sold))
function Flow() {
  const open = useOpen()
  const [region, setRegion] = useState<string | null>(null)
  const [by, setBy] = useState<'regions' | 'states'>('regions')
  const toggle = <Segmented label="Routes between" value={by} onChange={setBy} options={[{ value: 'regions', label: 'Regions' }, { value: 'states', label: 'States' }]} />
  const of = (from: string | null, to: string | null) => !region || from === region || to === region
  return (
    <PageBody
      kpis={[
        { label: 'Bilateral flow', value: fmt(m.flow.bilateral), unit: 'MU', sub: m.PERIOD }, { label: 'Between regions', value: fmt(m.flow.interRegional), unit: 'MU', sub: `${fmt(pct(m.flow.interRegional, m.flow.bilateral), 1)}% of bilateral` },
        { label: 'Within a region', value: fmt(m.flow.bilateral - m.flow.interRegional), unit: 'MU' }, { label: 'Exchange trades', value: fmt(m.flow.exchangeLegs), unit: 'MU' }, { label: 'State routes', value: fmt(m.flow.stateRoutes) },
      ]}
      top={<SourceTiles pick={region} onPick={setRegion} items={m.regionTrade.map((r): Tile => ({ id: r.region, label: d.REGION_NAME[r.region], icon: MapPin, color: REGION_COLOR[r.region], value: fmt(r.sold), unit: 'MU sold', share: pct(r.sold, SOLD), facts: [['Bought', fmt(r.bought), 'MU'], [r.bought > r.sold ? 'Net buyer' : 'Net seller', fmt(Math.abs(r.bought - r.sold)), 'MU'], ['Exchange', fmt(r.exchange), 'MU']] }))} />}
      panes={[
        { id: 'map', label: 'Net position', node: <Panel title="Net position by region"><RegionMap unit="MU" onOpen={(r) => open('region', r)} regionOf={(s) => MAP_REGIONS.find((r) => r.states.includes(s))?.id} regions={m.regionTrade.map((r) => ({ id: r.region, label: d.REGION_NAME[r.region], buy: r.bought, sell: r.sold, net: r.sold - r.bought, at: LABEL_AT[r.region] }))} /></Panel> },
        { id: 'table', label: 'Routes', node: by === 'regions' ? (
          <TablePanel key={`r${region}`} title="Routes between regions" actions={toggle} search={false} onOpen={(r) => open('route', `${r.from}|${r.to}`)} direct openLabel="Open route" source={ACCESS_SOURCE} rows={REGION_ROUTES.filter((r) => of(r.from, r.to))} initialSort={{ key: 'value', dir: -1 }} columns={[
            { key: 'seller', label: 'Seller region' }, { key: 'buyer', label: 'Buyer region' }, { key: 'value', label: 'Energy', unit: 'MU', kind: 'num', digits: 1, bar: { max: REGION_ROUTES[0].value, color: (r) => REGION_COLOR[r.from as d.Region] } }, { key: 'share', label: 'Share', unit: '% between regions', kind: 'num', digits: 1 },
          ]} />
        ) : (
          <TablePanel key={`s${region}`} title="Routes between states" actions={toggle} onOpen={(r) => open('route', `${r.from}|${r.to}`)} direct openLabel="Open route" source={ACCESS_SOURCE} rows={STATE_ROUTES.filter((r) => of(r.fromRegion, r.toRegion))} initialSort={{ key: 'value', dir: -1 }} columns={[
            { key: 'from', label: 'Seller state' }, { key: 'to', label: 'Buyer state' }, { key: 'value', label: 'Energy', unit: 'MU', kind: 'num', digits: 1, bar: { max: STATE_ROUTES[0].value, color: (r) => (r.fromRegion ? REGION_COLOR[r.fromRegion] : C[4]) } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'seller', label: 'Largest seller' }, { key: 'buyer', label: 'Largest buyer' },
          ]} />
        ) },
      ]}
    />
  )
}

const LOADS = f.accessBlocks.map((b) => b.sold), TOP_BLOCK = f.accessBlocks[LOADS.indexOf(Math.max(...LOADS))], LOW_BLOCK = f.accessBlocks[LOADS.indexOf(Math.min(...LOADS))]
export const WINDOW_LOOK: Record<string, [LucideIcon, string]> = { Night: [Moon, '#64748B'], Morning: [Sunrise, '#D64545'], Solar: [Sun, '#B7791F'], Evening: [Sunset, '#C8642B'] }
function Blocks() {
  const [show, setShow] = useState<'load' | 'price'>('load')
  const wide = useMedia('(min-width: 1280px)')
  return (
    <PageBody
      kpis={[
        { label: 'Highest block', value: fmt(TOP_BLOCK.sold), unit: 'MW', sub: TOP_BLOCK.title }, { label: 'Lowest block', value: fmt(LOW_BLOCK.sold), unit: 'MW', sub: LOW_BLOCK.title },
        { label: 'IEX DAM average', value: fmt(m.clearing.DAM.exchanges[0].price!), unit: '₹/MWh' }, { label: 'DAM price at open access load', value: fmt(f.access.priceAtLoad), unit: '₹/MWh', sub: `${fmtSigned(pct(f.access.priceAtLoad, m.clearing.DAM.exchanges[0].price!) - 100)}%` },
      ]}
      top={<SourceTiles items={f.windows.map((w): Tile => ({ id: w.name, label: `${w.name}, ${w.hours}`, icon: WINDOW_LOOK[w.name][0], color: WINDOW_LOOK[w.name][1], value: fmt(w.energy), share: pct(w.energy, f.access.energy), facts: [['IEX DAM', fmt(w.price), '₹/MWh'], ['Sellers', fmt(w.sellers), '']] }))} />}
      columns="1fr 1fr"
      panes={[
        { id: 'chart', label: 'Average day', node: (
          <Panel title="Average day" actions={<Segmented label="Figure" value={show} onChange={setShow} options={[{ value: 'load', label: 'Load' }, { value: 'price', label: 'Price' }]} />}>
            {show === 'price' ? <PriceCurves /> : <Chart label="Open access sold and bought in each block" data={f.accessBlocks} x="time" unit="MW" zones={ZONES} series={[{ key: 'sold', name: 'Sold', color: C[0] }, { key: 'bought', name: 'Bought', color: C[1] }]} />}
          </Panel>
        ) },
        { id: 'table', label: 'Blocks', node: (
          <TablePanel title="Average of each block" search={wide} source={ACCESS_SOURCE} rows={f.accessBlocks} initialSort={{ key: 'title', dir: 1 }} columns={[
            { key: 'title', label: 'Time block', kind: 'mono' }, ...(wide ? ['sold', 'bought'] as const : ['sold'] as const).map((key) => ({ key, label: key === 'sold' ? 'Sold' : 'Bought', unit: 'MW', kind: 'num' as const })),
            ...f.MARKETS.filter((k) => wide || k === 'GNA' || k === 'REMC').map((key) => ({ key, label: key, color: ACCESS_COLOR[key], unit: 'MW', kind: 'num' as const })), { key: 'priceDAM', label: 'IEX DAM', unit: '₹/MWh', kind: 'num' },
          ]} />
        ) },
      ]}
    />
  )
}

export const SHAPE_LOOK: Record<string, [LucideIcon, string]> = { 'Round the clock': [Clock3, C[0]], 'Solar hours': WINDOW_LOOK.Solar, 'Mixed hours': [Shuffle, C[4]], Morning: WINDOW_LOOK.Morning, Evening: WINDOW_LOOK.Evening }
const Schedules = () => {
  const open = useOpen()
  return <PageBody
    kpis={[
      { label: 'Schedules', value: fmt(f.access.schedules), sub: m.PERIOD }, { label: 'Energy sold', value: fmt(f.access.energy), unit: 'MU' }, { label: 'Sellers', value: fmt(f.sellers.length) }, { label: 'Buyers', value: fmt(f.buyers.length) },
      { label: 'From reverse auctions', value: fmt(f.access.linkedSchedules), sub: `${fmt(f.access.linkedEnergy, 1)} MU` },
    ]}
    top={<SourceTiles items={f.shapes.map((s): Tile => ({ id: s.name, label: s.name, icon: SHAPE_LOOK[s.name][0], color: SHAPE_LOOK[s.name][1], value: fmt(s.energy, s.energy < 100 ? 1 : 0), share: pct(s.energy, f.access.energy), facts: [['Sellers', fmt(s.sellers), ''], ['Per seller', fmt(s.energy / s.sellers, 1), 'MU']] }))} />}
    columns="4fr 8fr"
    panes={[
      { id: 'days', label: 'Days', node: <Panel title="Energy sold each day"><Chart label="Energy sold each day" data={f.accessDays} x="day" unit="MU" series={[{ key: 'energy', name: 'Energy sold', color: C[0], type: 'bar' }]} /></Panel> },
      { id: 'table', label: 'Schedules', node: (
        <TablePanel title="100 largest schedules" onOpen={(s) => open('schedule', String(f.schedules.indexOf(s)))} direct openLabel="Open schedule" source={ACCESS_SOURCE} rows={f.schedules} initialSort={{ key: 'energy', dir: -1 }} columns={[
          { key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, { key: 'trader', label: 'Trader' }, { key: 'date', label: 'Date', kind: 'mono', render: (s) => day(s.date) }, { key: 'market', label: 'Market', kind: 'mono', render: (s) => <MarketTag id={s.market} /> }, { key: 'hours', label: 'Hours', kind: 'mono' },
          { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 1, bar: { max: f.schedules[0].energy, color: (s) => ACCESS_COLOR[s.market] } }, { key: 'peak', label: 'Highest block', unit: 'MW', kind: 'num' },
        ]} />
      ) },
    ]}
  />
}

/* ---------- Markets ---------- */
const CLEARED = sum(Object.values(m.clearing).map((c) => c.volume))
function Exchange() {
  const wide = useMedia('(min-width: 1280px)')
  const [by, setBy] = useState<'blocks' | 'days'>('blocks')
  const toggle = <Segmented label="Prices by" value={by} onChange={setBy} options={[{ value: 'blocks', label: 'Blocks' }, { value: 'days', label: 'Days' }]} />
  const prices = (['DAM', 'RTM', 'GDAM'] as const).map((key) => ({ key, label: key, color: CURVE_COLOR[key], unit: '₹/MWh', kind: 'num' as const }))
  return (
    <PageBody
      kpis={[
        { label: 'Cleared volume', value: fmt(CLEARED), unit: 'MU', sub: m.PERIOD }, { label: 'DAM buy bids', value: fmt(m.exchange.buyBids), unit: 'MU' }, { label: 'DAM sell bids', value: fmt(m.exchange.sellBids), unit: 'MU' },
        { label: 'DAM ceiling blocks', value: fmt(m.exchange.ceilingBlocks), sub: `of ${m.exchange.blocks}` }, { label: 'Cheapest 4 hours', value: m.exchange.cheapest },
      ]}
      top={<SourceTiles items={([['DAM', 'Day-ahead (DAM)', Zap], ['RTM', 'Real-time (RTM)', Clock3], ['GDAM', 'Green day-ahead (GDAM)', Leaf]] as const).map(([k, label, icon]): Tile => ({
        id: k, label, icon, color: CURVE_COLOR[k], value: fmt(m.clearing[k].volume), unit: 'MU cleared', share: pct(m.clearing[k].volume, CLEARED), facts: [['Price (MCP)', fmt(m.clearing[k].price), '₹/MWh'], ['Cheapest 4 hours', fmt(f.fourHours[k].low), '₹/MWh'], ['Dearest 4 hours', fmt(f.fourHours[k].high), '₹/MWh']],
      }))} />}
      columns="1fr 1fr"
      panes={[
        { id: 'chart', label: 'Prices', node: <Panel title="Price by time of day"><PriceCurves /></Panel> },
        { id: 'table', label: 'Table', node: by === 'blocks' ? (
          <TablePanel key="blocks" title="Average of each block" actions={toggle} search={false} source={ACCESS_SOURCE} rows={m.exchangeBlocks} initialSort={{ key: 'title', dir: 1 }} columns={[
            { key: 'title', label: 'Time block', kind: 'mono' }, ...prices, { key: 'cleared', label: 'DAM cleared', unit: 'MW', kind: 'num' }, ...(wide ? [{ key: 'buy', label: 'Buy bids', unit: 'MW', kind: 'num' }, { key: 'sell', label: 'Sell bids', unit: 'MW', kind: 'num' }] as const : []),
          ]} />
        ) : (
          <TablePanel key="days" title="IEX average of each day" actions={toggle} search={false} source={ACCESS_SOURCE} rows={f.exchangeDays} initialSort={{ key: 'date', dir: 1 }} columns={[
            { key: 'date', label: 'Date', kind: 'mono', render: (r) => day(r.date) }, ...prices, { key: 'ceiling', label: 'Ceiling blocks', unit: 'of 96, DAM', kind: 'num', bar: { max: 96, color: () => CURVE_COLOR.DAM } }, { key: 'bids', label: 'DAM buy bids', unit: '× sell bids', kind: 'num', digits: 2 },
          ]} />
        ) },
      ]}
    />
  )
}

function Auctions() {
  const open = useOpen()
  const [show, setShow] = useState<'results' | 'notices' | 'buyers'>('results')
  const [platform, setPlatform] = useState<string | null>(null)
  const results = show === 'results', rows = (results ? m.auctionResults : m.auctionNotices).filter((a) => !platform || a.platform === platform)
  const toggle = <Segmented label="Auctions" value={show} onChange={setShow} options={[{ value: 'results', label: `Results (${m.auctionResults.length})` }, { value: 'notices', label: `Upcoming (${m.auctionNotices.length})` }, { value: 'buyers', label: 'Buyers' }]} />
  return (
    <PageBody
      kpis={[
        { label: 'Auctions', value: fmt(m.auctions.length), sub: m.AUCTION_PERIOD }, { label: 'Allocated', value: fmt(ALLOCATED), unit: 'MW' }, { label: 'Fill rate', value: fmt(pct(ALLOCATED, REQUIRED), 1), unit: '%' },
        { label: 'Average price', value: fmt(m.auctionPrice.All, 2), unit: '₹/kWh' }, { label: 'Accepted', value: fmt(m.auctionResults.filter((a) => a.status === 'Accepted').length), sub: `of ${m.auctionResults.length} results` },
      ]}
      top={<SourceTiles pick={platform} onPick={setPlatform} items={BY_PLATFORM.map((p): Tile => ({ id: p.name, label: p.name, icon: Gavel, color: PLATFORM_COLOR[p.name], value: fmt(p.allocated), unit: 'MW allocated', share: pct(p.allocated, ALLOCATED), facts: [['Fill rate', fmt(p.fill, 1), '%'], ['Average price', fmt(p.price, 2), '₹/kWh'], ['Auctions', fmt(p.auctions), '']] }))} />}
      panes={[{ id: 'table', label: 'Auctions', node: show === 'buyers' ? (
        <TablePanel key="buyers" title="Largest buyers, all platforms" onOpen={(b) => open('auctionBuyer', b.buyer)} direct openLabel="Open buyer" actions={toggle} source={`${SOURCE}, ${m.AUCTION_PERIOD}`} rows={f.auctionBuyers} initialSort={{ key: 'required', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer' }, { key: 'auctions', label: 'Auctions', kind: 'num' }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num', bar: { max: f.auctionBuyers[0].required } }, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num' }, { key: 'fill', label: 'Fill rate', unit: '%', kind: 'num' }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2 },
        ]} />
      ) : (
        <TablePanel key={show + platform} title={results ? 'Latest results' : 'Upcoming notices'} onOpen={(a) => open('auction', a.no)} direct openLabel="Open auction" actions={toggle} source={`${SOURCE}, ${m.AUCTION_PERIOD}`} rows={rows} initialSort={{ key: 'date', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer' }, { key: 'date', label: 'Auction date', kind: 'mono' }, { key: 'no', label: 'Auction number' }, { key: 'platform', label: 'Platform', kind: 'mono', render: (a) => <PlatformTag name={a.platform} /> }, { key: 'product', label: 'Product' }, { key: 'delivery', label: 'Delivery' }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num' },
          ...(results ? [{ key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'price', label: 'Lowest price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'priceTo', label: 'Highest price', unit: '₹/kWh', kind: 'num', digits: 2 }] as const : []),
          { key: 'status', label: 'Status', kind: 'badge' },
        ]} />
      ) }]}
    />
  )
}

const Traders = () => {
  const open = useOpen()
  return <PageBody
    kpis={[
      { label: 'Traded volume', value: fmt(m.traderTotals.volume), unit: 'MU', sub: `${fmtSigned(m.traderTotals.change)}% vs previous 12 months` }, { label: 'Share of top 3', value: topShare(m.licensees, 3), unit: '%' },
      { label: 'Average sale price', value: fmt(m.traderTotals.price, 2), unit: '₹/kWh' }, { label: 'Average margin', value: fmt(m.traderTotals.margin, 3), unit: '₹/kWh' }, { label: 'Margin earned', value: fmt(m.traderTotals.marginEarned), unit: '₹ crore' },
    ]}
    top={<SourceTiles items={f.traderProducts.map((p): Tile => ({ id: p.name, label: p.name, icon: p.name === 'DAM' || p.name === 'RTM' ? Zap : Briefcase, color: PRODUCT_COLOR[p.name], value: fmt(p.volume), share: pct(p.volume, m.traderTotals.volume), facts: [['Change in a year', fmtSigned(p.change), '%'], ['Margin', p.margin === null ? '—' : fmt(p.margin, 1), p.margin === null ? '' : '₹ cr']] }))} />}
    panes={[
      { id: 'share', label: 'Market share', node: <Panel title="Market share"><ShareMap name="% of traded volume" top={3} items={m.licensees.map((t) => ({ label: t.trader, value: t.share }))} /></Panel> },
      { id: 'table', label: 'Traders', node: (
        <TablePanel title="Trading licensees" onOpen={(t) => open('trader', t.trader)} direct openLabel="Open trader" source={`${SOURCE}, ${m.TRADER_PERIOD}`} rows={m.licensees} initialSort={{ key: 'volume', dir: -1 }} columns={[
          { key: 'trader', label: 'Trader' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', bar: { max: m.licensees[0].volume } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'change', label: 'Change', unit: '% vs previous 12 months', kind: 'signed' }, { key: 'price', label: 'Sale price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'margin', label: 'Margin', unit: '₹/kWh', kind: 'num', digits: 3 },
        ]} />
      ) },
    ]}
  />
}

const UTILITIES = f.utilities.map((u) => ({ ...u, share: pct(u.volume, f.utilityTotals.volume) }))
const BUYER_STATES = [...new Set(UTILITIES.map((u) => u.state))].map((state) => { const rows = UTILITIES.filter((u) => u.state === state); return { state, rows, volume: sum(rows.map((u) => u.volume)) } }).sort((a, b) => b.volume - a.volume).slice(0, 6)
function Utilities() {
  const open = useOpen()
  const [state, setState] = useState<string | null>(null)
  return (
    <PageBody
      kpis={[
        { label: 'Utilities buying', value: fmt(UTILITIES.length), sub: m.TRADER_PERIOD }, { label: 'Volume bought', value: fmt(f.utilityTotals.volume), unit: 'MU', sub: `${fmtSigned(f.utilityTotals.change)}% vs previous 12 months` },
        { label: 'Average price', value: fmt(f.utilityTotals.price, 2), unit: '₹/kWh' }, { label: 'Share of top 5', value: fmt(f.utilityTotals.top5, 1), unit: '%' },
      ]}
      top={<SourceTiles pick={state} onPick={setState} items={BUYER_STATES.map((s, i): Tile => ({ id: s.state, label: s.state, icon: Building2, color: [C[0], C[1], C[2], C[3], '#8B6FC0', '#C2557A'][i], value: fmt(s.volume), share: pct(s.volume, f.utilityTotals.volume), facts: [['Utilities', fmt(s.rows.length), ''], ['Largest', fmt(s.rows[0].volume), 'MU']] }))} />}
      panes={[{ id: 'table', label: 'Utilities', node: (
        <TablePanel key={state} title={state ? `Utilities in ${state}` : 'All utilities'} onOpen={(u) => open('utility', u.utility)} direct openLabel="Open utility" source={`${SOURCE}, ${m.TRADER_PERIOD}`} rows={state ? UTILITIES.filter((u) => u.state === state) : UTILITIES} initialSort={{ key: 'volume', dir: -1 }} columns={[
          { key: 'utility', label: 'Utility' }, { key: 'state', label: 'State' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', bar: { max: UTILITIES[0].volume } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'change', label: 'Change', unit: '% in a year', kind: 'signed' }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2 },
          { key: 'traders', label: 'Traders', kind: 'num' }, { key: 'top', label: 'Largest trader' }, { key: 'topShare', label: 'Its share', unit: '%', kind: 'num' },
        ]} />
      ) }]}
    />
  )
}

/* ---------- Deal tracker ---------- */
const mwOf = (test: (x: f.Deal) => boolean) => sum(f.deals.filter(test).map((x) => x.mw))
const AWARDED = mwOf(() => true), NAMED = mwOf((x) => x.steps[2] !== 'none'), FOUND = mwOf((x) => x.steps[2] === 'done'), FILED = mwOf((x) => !!x.trader), DUE = mwOf((x) => x.due !== 'notdue')
const STAGES: [label: string, icon: LucideIcon, color: string, mw: number, facts: Tile['facts']][] = [
  ['Asked for', Gavel, C[4], f.dealTotals.required, [['Auctions', fmt(f.dealTotals.auctions), '']]],
  ['Allocated', CircleCheck, C[1], AWARDED, [['Not filled', fmt(f.dealTotals.required - AWARDED), 'MW']]],
  ['In WBES', Building2, C[0], FOUND, [['Not in WBES', fmt(NAMED - FOUND), 'MW']]],
  ['Trader filing', FileText, C[2], FILED, [['Not filed', fmt(NAMED - FILED), 'MW']]],
  ['Due by 10 Dec', CalendarCheck, '#8B6FC0', DUE, [['Not due yet', fmt(AWARDED - DUE), 'MW']]],
  ['In schedules', Link2, C[3], mwOf((x) => x.due === 'seen'), [['Not seen', fmt(mwOf((x) => x.due === 'notseen')), 'MW']]],
]
const MONTHS = [...new Set(f.deals.map((x) => x.from.slice(0, 7)))].sort().map((month) => ({
  month: new Date(month).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }), ...Object.fromEntries(m.PLATFORMS.map((p) => [p, mwOf((x) => x.platform === p && x.from.startsWith(month))])),
}))
const DEAL_BUYERS = [...new Set(f.deals.map((x) => x.buyer))].map((label) => ({ label, value: mwOf((x) => x.buyer === label) })).sort((a, b) => b.value - a.value)
function Journey() {
  const wide = useMedia('(min-width: 1280px)')
  const [show, setShow] = useState<'products' | 'buyers'>('products')
  const toggle = <Segmented label="Deals by" value={show} onChange={setShow} options={[{ value: 'products', label: 'Products' }, { value: 'buyers', label: 'Buyers' }]} />
  return (
    <PageBody
      kpis={[
        { label: 'Deals', value: fmt(f.deals.length), sub: `results ${f.DEAL_PERIOD}` }, { label: 'Average price', value: fmt(f.dealTotals.price, 2), unit: '₹/kWh' }, { label: 'Buyers', value: fmt(DEAL_BUYERS.length) }, { label: 'Sellers', value: fmt(f.dealTotals.sellers), sub: 'named' }, { label: 'Linked schedules', value: fmt(f.dealTotals.linkedSchedules) },
      ]}
      top={<SourceTiles items={STAGES.map(([label, icon, color, mw, facts]) => ({ id: label, label, icon, color, value: fmt(mw), unit: 'MW', share: pct(mw, f.dealTotals.required), facts }))} />}
      columns="1fr 1fr"
      panes={[
        { id: 'months', label: 'Months', node: <Panel title="Allocated, by first month of delivery"><Chart label="Allocated MW by first month of delivery" data={MONTHS} x="month" unit="MW" series={m.PLATFORMS.map((p) => ({ key: p, name: p, color: PLATFORM_COLOR[p], type: 'bar' as const, stack: true }))} /></Panel> },
        { id: 'by', label: 'Products', node: show === 'buyers' ? <Panel title="Largest buyers" actions={toggle}><BarList unit="MW allocated" digits={0} items={DEAL_BUYERS.slice(0, 10)} /></Panel> : (
          <TablePanel title="By platform and product" actions={toggle} search={false} source={DEAL_SOURCE} rows={f.dealProducts} initialSort={{ key: 'allocated', dir: -1 }} columns={[
            { key: 'product', label: 'Product' }, { key: 'platform', label: 'Platform', kind: 'mono', render: (p) => <PlatformTag name={p.platform} /> }, ...(wide ? [{ key: 'auctions', label: 'Auctions', kind: 'num' }] as const : []), { key: 'required', label: 'Asked for', unit: 'MW', kind: 'num' }, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num' }, { key: 'fill', label: 'Fill rate', unit: '%', kind: 'num' }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'found', label: 'In WBES', unit: '% of MW', kind: 'num' },
          ]} />
        ) },
      ]}
    />
  )
}

export const STEP_LOOK: Record<f.Step, [name: string, color: string]> = { done: ['Done', C[0]], part: ['Partly', '#E0A030'], missing: ['Not found', '#E58A8A'], none: ['Not applicable', '#DDE2E8'] }
export const Steps = ({ of }: { of: f.Step[] }) => {
  const text = of.map((s, i) => `${f.STEPS[i]}: ${STEP_LOOK[s][0].toLowerCase()}`).join(', ')
  return <span className="deal-steps" role="img" aria-label={text} title={text}>{of.map((s, i) => <i key={i} style={{ background: STEP_LOOK[s][1] }} />)}</span>
}
const StepLegend = () => <Legend series={Object.values(STEP_LOOK).map(([name, color]) => ({ name, color, type: 'bar' }))} />
export const DEAL_COLUMNS: Column<f.Deal>[] = [
  { key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, { key: 'platform', label: 'Platform', kind: 'mono', render: (x) => <PlatformTag name={x.platform} /> }, { key: 'product', label: 'Product' },
  { key: 'from', label: 'Delivery', kind: 'mono', render: (x) => `${day(x.from)} – ${day(x.to, true)}` }, { key: 'mw', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'progress', label: 'Journey', unit: '5 steps', kind: 'num', render: (x) => <Steps of={x.steps} /> },
]
const without = (...keys: (keyof f.Deal)[]) => DEAL_COLUMNS.filter((c) => !keys.includes(c.key as keyof f.Deal))
const openDeal = (open: Open) => ({ onOpen: (x: f.Deal) => open('deal', String(f.deals.indexOf(x))), direct: true, openLabel: 'Open deal' })
function Deals() {
  const open = useOpen()
  const [platform, setPlatform] = useState<string | null>(null)
  const roomy = useMedia('(min-width: 1400px)')
  return (
    <PageBody
      kpis={[{ label: 'Deals', value: fmt(f.deals.length), sub: `results ${f.DEAL_PERIOD}` }, { label: 'Auctions', value: fmt(f.dealTotals.auctions) }, { label: 'Buyers', value: fmt(DEAL_BUYERS.length) }, { label: 'Sellers', value: fmt(f.dealTotals.sellers), sub: `${fmt(f.deals.filter((x) => x.seller === f.UNNAMED).length)} deals name none` }, { label: 'Filed by a trader', value: fmt(f.deals.filter((x) => x.trader).length), unit: 'deals' }]}
      top={<SourceTiles pick={platform} onPick={setPlatform} items={m.PLATFORMS.map((p): Tile => {
        const rows = f.deals.filter((x) => x.platform === p), mw = sum(rows.map((x) => x.mw))
        return { id: p, label: p, icon: Gavel, color: PLATFORM_COLOR[p], value: fmt(mw), unit: 'MW', share: pct(mw, AWARDED), facts: [['Deals', fmt(rows.length), ''], ['Average price', fmt(sum(rows.map((x) => x.mw * (x.price ?? 0))) / mw, 2), '₹/kWh']] }
      })} />}
      panes={[{ id: 'table', label: 'Deals', node: (
        <TablePanel key={platform} title={platform ? `${platform} deals` : 'All deals'} {...openDeal(open)} actions={roomy && <StepLegend />} source={DEAL_SOURCE} rows={platform ? f.deals.filter((x) => x.platform === platform) : f.deals} initialSort={{ key: 'date', dir: -1 }} columns={[
          ...(roomy ? DEAL_COLUMNS : without('product')), { key: 'date', label: 'Result', kind: 'mono', render: (x) => day(x.date, true) }, { key: 'mapping', label: 'Mapping', kind: 'badge' }, ...(roomy ? [{ key: 'trader' as const, label: 'Trader' }] : []), { key: 'delivery', label: 'Delivery status', kind: 'badge' },
        ]} />
      ) }]}
    />
  )
}

const OPEN_DEALS = f.deals.filter((x) => x.gaps)
const GAP_LOOK: Record<f.Gap, [LucideIcon, string]> = { nofile: [FileText, C[2]], unid: [CircleHelp, C[4]], lowdel: [TrendingDown, C[1]], amb: [FileQuestion, '#D9A21B'], mwgap: [Scale, '#8B6FC0'], pend: [Clock3, C[0]], notseen: [TriangleAlert, '#D64545'] }
function Exceptions() {
  const open = useOpen()
  const [gap, setGap] = useState<string | null>(null)
  const rows = gap ? OPEN_DEALS.filter((x) => x.gapList.includes(gap as f.Gap)) : OPEN_DEALS
  return (
    <PageBody
      kpis={[{ label: 'Deals with a gap', value: fmt(OPEN_DEALS.length), sub: `of ${fmt(f.deals.length)}` }, { label: 'Allocated in them', value: fmt(sum(OPEN_DEALS.map((x) => x.mw))), unit: 'MW' }, { label: 'Buyers', value: fmt(new Set(OPEN_DEALS.map((x) => x.buyer)).size) }, { label: 'Largest gap', value: f.GAPS.nofile[0] }]}
      top={<SourceTiles pick={gap} onPick={setGap} items={(Object.keys(f.GAPS) as f.Gap[]).map((g): Tile => {
        const of = OPEN_DEALS.filter((x) => x.gapList.includes(g))
        return { id: g, label: f.GAPS[g][0], help: f.GAPS[g][1], icon: GAP_LOOK[g][0], color: GAP_LOOK[g][1], value: fmt(of.length), unit: 'deals', share: pct(of.length, OPEN_DEALS.length), facts: [['Allocated', fmt(sum(of.map((x) => x.mw))), 'MW']] }
      })} />}
      columns="4fr 9fr"
      panes={[
        { id: 'buyers', label: 'Buyers', node: <Panel title="Gaps by buyer"><BarList unit="Deals" digits={0} items={count(rows, (x) => x.buyer).slice(0, 10)} /></Panel> },
        { id: 'table', label: 'Deals', node: <TablePanel key={gap} title={gap ? f.GAPS[gap as f.Gap][0] : 'Deals with a gap'} {...openDeal(open)} source={DEAL_SOURCE} rows={rows} initialSort={{ key: 'mw', dir: -1 }} columns={[...without('product', 'from'), { key: 'gaps', label: 'Gaps' }]} /> },
      ]}
    />
  )
}

const TRADERS = [...new Set(f.dealRoutes.map((r) => r.trader))].map((trader) => { const rows = f.dealRoutes.filter((r) => r.trader === trader), mw = sum(rows.map((r) => r.mw)); return { trader, rows, mw, price: sum(rows.map((r) => r.mw * r.price)) / mw } }).sort((a, b) => b.mw - a.mw)
const PAIRS = [...new Set(f.deals.filter((x) => x.seller !== f.UNNAMED).map((x) => `${x.seller} → ${x.buyer}`))].map((label) => ({ label, value: mwOf((x) => `${x.seller} → ${x.buyer}` === label) })).sort((a, b) => b.value - a.value)
function Routes() {
  const open = useOpen()
  const [trader, setTrader] = useState<string | null>(null)
  const rows = f.dealRoutes.filter((r) => !trader || r.trader === trader)
  return (
    <PageBody
      kpis={[{ label: 'Routes', value: fmt(f.dealRoutes.length), sub: 'filed by a trader' }, { label: 'Traders', value: fmt(TRADERS.length) }, { label: 'Allocated on them', value: fmt(FILED), unit: 'MW' }, { label: 'Average price', value: fmt(sum(TRADERS.map((t) => t.price * t.mw)) / FILED, 2), unit: '₹/kWh' }]}
      top={<SourceTiles pick={trader} onPick={setTrader} items={TRADERS.map((t, i): Tile => ({ id: t.trader, label: t.trader, icon: i ? Briefcase : Trophy, color: [C[0], C[1], C[2], C[3], '#8B6FC0', '#C2557A', C[4]][i], value: fmt(t.mw), unit: 'MW', share: pct(t.mw, FILED), facts: [['Routes', fmt(t.rows.length), ''], ['Price', fmt(t.price, 2), '₹/kWh']] }))} />}
      columns="5fr 8fr"
      panes={[
        { id: 'pairs', label: 'Pairs', node: <Panel title="Largest seller and buyer pairs, all deals"><BarList unit="MW allocated" digits={0} items={PAIRS.slice(0, 10)} /></Panel> },
        { id: 'table', label: 'Routes', node: (
          <TablePanel key={trader} title={trader ? `Routes through ${trader}` : 'Seller to trader to buyer'} onOpen={(r) => open('trader', r.trader)} direct openLabel="Open trader" source={DEAL_SOURCE} rows={rows} initialSort={{ key: 'mw', dir: -1 }} columns={[
            { key: 'seller', label: 'Seller' }, { key: 'trader', label: 'Trader' }, { key: 'buyer', label: 'Buyer' }, { key: 'deals', label: 'Deals', kind: 'num' }, { key: 'mw', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1, bar: { max: Math.max(...f.dealRoutes.map((r) => r.mw)) } }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 },
          ]} />
        ) },
      ]}
    />
  )
}

const VIEWS: Record<string, () => ReactNode> = {
  summary: Summary, sellers: () => <Parties side="sellers" />, buyers: () => <Parties side="buyers" />, flow: Flow, blocks: Blocks, schedules: Schedules,
  exchange: Exchange, auctions: Auctions, traders: Traders, utilities: Utilities, journey: Journey, deals: Deals, exceptions: Exceptions, routes: Routes,
}
/** One full view of Market Monitoring, by link id. Loaded when it is first opened, because of its long lists. */
export default function MarketView({ id }: { id: string }): JSX.Element {
  const View = VIEWS[id]
  const [stack, setStack] = useState<{ kind: Kind; id: string }[]>([])
  return (
    <Opener value={(kind, id) => setStack((s) => [...s, { kind, id }])}>
      <View />
      {stack.map((s, i) => <Suspense key={i} fallback={null}><MarketDetail {...s} onClose={() => setStack((all) => all.slice(0, i))} /></Suspense>)}
    </Opener>
  )
}
