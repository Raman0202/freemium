import { useEffect, lazy, Suspense, useState } from 'react'
import { ArrowLeftRight, ArrowUpToLine, CalendarClock, ChartPie, Clock3, Coins, Gavel, IndianRupee, Link2, Lock, Route, Scale, ShoppingCart, Trophy, Users, Zap } from 'lucide-react'
import { Badge, C, Chart, Facts, FlowChart, FlowMap, InDialogHeader, Legend, LevelTwo, MetricStrip, Overview, PageMenu, PLATFORM_COLOR, PlatformTag, RouteList, Segmented, Select, SubToggles, type Metric } from '../components/index.ts'
import * as d from '../data/index.ts'
import * as m from '../data/market.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { useAccount, useFullPage, usePhone } from '../lib/hooks.ts'
import { SECTIONS } from '../nav.ts'
import { MAP_REGIONS } from './Atlas.tsx'
import { MARKET_COLOR } from './Price.tsx'

/** Energy sold from region to region, on the home page. */
export const RegionFlows = () => <FlowChart unit="MU" left="Seller region" right="Buyer region" nodes={[...d.REGIONS, 'Exchange']} neutral="Exchange" flows={d.regionFlows} />

export const SOURCE = 'GNAi Power Markets'
const rupee = (v: number, digits = 0) => `₹${fmt(v, digits)}`
export const mw = (v: number) => fmt(v, Number.isInteger(v) ? 0 : 1)
export const priceOf = (a: m.Auction) => (a.price === null ? null : a.price === a.priceTo ? fmt(a.price, 2) : `${fmt(a.price, 2)}–${fmt(a.priceTo, 2)}`)
export const when = (date: string) => `${+date.slice(8, 10)} ${new Date(date.slice(0, 10)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}, ${date.slice(11)}`

/* ---------- Key figures ---------- */
export const CURVE_COLOR = { ...MARKET_COLOR, GDAM: C[3] }
const auctionRow = (a: m.Auction) => ({ tag: a.platform, label: a.buyer, note: a.no, value: mw(a.allocated!), unit: 'MW', sub: a.price === null ? a.status : `₹${priceOf(a)}/kWh` })
const allocated = (rows: m.Auction[]) => sum(rows.map((a) => a.allocated ?? 0))
export const METRICS: Omit<Metric, 'onMore'>[] = [
  ...(['DAM', 'RTM', 'GDAM'] as const).map((k) => ({
    tag: k as string, color: CURVE_COLOR[k], figures: [{ label: 'Price (MCP)', value: rupee(m.clearing[k].price), unit: '/MWh' }, { label: 'Volume', value: fmt(m.clearing[k].volume), unit: 'MU' }], title: `${k} clearing price`, period: m.PERIOD, head: ['Exchange', 'MCP and cleared volume'] as [string, string],
    rows: m.clearing[k].exchanges.map((e) => ({ tag: e.exchange, label: '', value: e.price === null ? 'No clearing' : rupee(e.price), unit: e.price === null ? undefined : '/MWh', sub: e.price === null ? undefined : `${fmt(e.volume, e.volume < 10 ? 2 : 0)} MU` })), more: 'View Power Exchange',
  })),
  ...([['ra', 'RA', C[0]], ['deep', 'DEEP', C[4]]] as const).map(([k, tag, color]) => {
    const { rows, period } = m.newResults[k]
    return { tag, color, figures: [{ label: 'New results', value: fmt(rows.length) }, { label: 'Allocated', value: fmt(allocated(rows)), unit: 'MW' }], title: `New ${tag} results`, period, head: ['Auction', 'Allocated'] as [string, string], rows: rows.slice(0, 8).map(auctionRow), more: 'View all auction results' }
  }),
]
const VIEW_OF = ['exchange', 'exchange', 'exchange', 'auctions', 'auctions']

/* ---------- Power exchange ---------- */
export const ZONES = [{ from: '06:00', to: '09:45', name: 'Morning', color: '#D64545' }, { from: '10:00', to: '17:45', name: 'Solar', color: '#B7791F' }, { from: '18:00', to: '21:45', name: 'Evening', color: '#F18E52' }]
export const PriceCurves = ({ data = m.exchangeBlocks, marks, markName }: { /** One day in place of the average day. */ data?: { time: string; DAM: number; RTM: number; GDAM: number }[]; /** Blocks to tint. */ marks?: number[] | null; markName?: string }) => (
  <Chart marks={marks} markName={markName} label={`${data === m.exchangeBlocks ? 'Average ' : ''}DAM, RTM and GDAM price by time of day`} data={data} x="time" unit="₹/MWh" domain={[0, 12000]} ticks={[0, 4000, 8000, 12000]} zones={ZONES} refY={{ y: m.exchange.ceiling, label: `Ceiling ${rupee(m.exchange.ceiling)}` }}
    series={[{ key: 'DAM', name: 'DAM', color: MARKET_COLOR.DAM }, { key: 'RTM', name: 'RTM', color: MARKET_COLOR.RTM }, { key: 'GDAM', name: 'GDAM', color: CURVE_COLOR.GDAM }]} />
)
export const EXCHANGE_FACTS = [
  { icon: ArrowUpToLine, label: 'DAM ceiling blocks', value: fmt(m.exchange.ceilingBlocks), unit: `of ${m.exchange.blocks}` },
  { icon: Clock3, label: 'Cheapest 4 hours', value: m.exchange.cheapest },
  { icon: ShoppingCart, label: 'DAM buy bids', value: `${fmt(m.exchange.buyBids / m.exchange.sellBids, 2)}×`, unit: 'sell bids' },
]
/* ---------- Power flow ---------- */
const HUBS = m.regionTrade.map((r) => ({ id: r.region, gross: r.sold + r.bought, net: r.bought - r.sold, exchange: r.exchange }))
export const TOP_BUYER = HUBS.reduce((a, b) => (b.net > a.net ? b : a))
export const crossing = `${fmt((m.flow.interRegional / m.flow.bilateral) * 100, 1)}%`
export const FlowPanel = ({ top = 5 }: { /** How many routes to list. */ top?: number }) => (
  <div className="flow-panel">
    <FlowMap hubs={HUBS} routes={m.corridors} regions={MAP_REGIONS} />
    <div>
      <p><span>Bilateral flow</span><b>{fmt(m.flow.bilateral)}</b> MU<small>{crossing} inter-regional</small></p>
      <h3>Largest routes<small>MU</small></h3>
      <RouteList routes={m.corridors.slice(0, top)} regions={MAP_REGIONS} />
    </div>
  </div>
)
export const FLOW_FACTS = [
  { icon: ArrowLeftRight, label: 'Between regions', value: fmt(m.flow.interRegional), unit: 'MU' },
  { icon: Scale, label: 'Exchange trades', value: fmt(m.flow.exchangeLegs), unit: 'MU' },
  { icon: Trophy, label: 'Largest net buyer', value: TOP_BUYER.id, unit: `${fmtSigned(TOP_BUYER.net, 0)} MU` },
  { icon: Route, label: 'State routes', value: fmt(m.flow.stateRoutes) },
]
/* ---------- Top buyers and sellers ---------- */
const TopParties = lazy(() => import('./TopParties.tsx'))
export const PartiesPanel = () => <Suspense fallback={<p className="empty">Loading…</p>}><TopParties /></Suspense>
/* ---------- Reverse auctions ---------- */
export const ALLOCATED = allocated(m.auctionResults), REQUIRED = sum(m.auctionResults.map((a) => a.required))
export const BY_PLATFORM = m.PLATFORMS.map((name) => { const rows = m.auctionResults.filter((a) => a.platform === name); return { name, allocated: allocated(rows), auctions: m.auctions.filter((a) => a.platform === name).length, fill: (allocated(rows) / sum(rows.map((a) => a.required))) * 100, price: m.auctionPrice[name] as number | null } })
/** How much of the MW asked for each platform allocated, and at what price. */
export const AuctionPlatforms = () => (
  <ul>{BY_PLATFORM.map((p) => (
    <li key={p.name} title={`${p.name}: ${fmt(p.fill, 1)}% of the MW asked for was allocated`}><PlatformTag name={p.name} /><b>{fmt(p.fill)}%</b><div aria-hidden><i style={{ width: `${p.fill}%`, background: PLATFORM_COLOR[p.name] }} /></div><small>₹{fmt(p.price, 2)}/kWh</small></li>
  ))}</ul>
)
export const AuctionPanel = () => (
  <div className="auctions">
    <AuctionPlatforms />
    <div className="chart">
      <table className="market-table">
        <thead><tr><th>Latest results</th><th>Allocated, MW</th><th>₹/kWh</th><th>Status</th></tr></thead>
        <tbody>{m.auctionResults.slice(0, 5).map((a) => (
          <tr key={a.platform + a.no}><th scope="row"><PlatformTag name={a.platform} />{a.buyer}<em>{when(a.date)}</em></th><td><b>{mw(a.allocated!)}</b> of {fmt(a.required)}</td><td>{priceOf(a) ?? '—'}</td><td><Badge>{a.status}</Badge></td></tr>
        ))}</tbody>
      </table>
    </div>
  </div>
)
export const AUCTION_FACTS = [
  { icon: Gavel, label: 'Since 23 Nov', value: fmt(m.auctions.length), unit: 'auctions' },
  { icon: Zap, label: 'Allocated', value: fmt(ALLOCATED), unit: 'MW' },
  { icon: ChartPie, label: 'Fill rate', value: `${fmt((ALLOCATED / REQUIRED) * 100, 1)}%` },
  { icon: IndianRupee, label: 'Average price', value: rupee(m.auctionPrice.All, 2), unit: '/kWh' },
  { icon: CalendarClock, label: 'Upcoming', value: fmt(m.auctionNotices.length), unit: 'notices' },
]
/* ---------- Traders ---------- */
export const PRODUCT_COLOR: Record<string, string> = { 'Long Term': C[0], DAM: MARKET_COLOR.DAM, RTM: MARKET_COLOR.RTM, 'Short Term': '#73A1A8', 'Intra State': '#C2557A', TAM: '#8B6FC0', OTC: '#8A6A4F', Other: '#CBD5E1' }
const TOP8 = m.licensees.slice(0, 8)
export const TraderPanel = () => (
  <div className="traders">
    <div className="chart">
      <table className="market-table">
        <thead><tr><th>Trader</th><th>Volume by product</th><th>Share</th><th>MU</th><th>Sale, ₹/kWh</th><th>Margin, ₹/kWh</th></tr></thead>
        <tbody>{TOP8.map((t) => (
          <tr key={t.trader}>
            <th scope="row">{t.trader}</th>
            <td><div className="mixbar" role="img" aria-label={t.mix.map(([p, v]) => `${p} ${fmt(v)} MU`).join(', ')}>{t.mix.map(([p, v]) => <i key={p} title={`${p}: ${fmt(v)} MU`} style={{ width: `${(v / TOP8[0].volume) * 100}%`, background: PRODUCT_COLOR[p] }} />)}</div></td>
            <td>{fmt(t.share, 1)}%</td><td><b>{fmt(t.volume)}</b></td><td>{fmt(t.price, 2)}</td><td>{fmt(t.margin, 3)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    <Legend series={Object.entries(PRODUCT_COLOR).filter(([p]) => TOP8.some((t) => t.mix.some((x) => x[0] === p))).map(([name, color]) => ({ name, color, type: 'bar' }))} />
  </div>
)
export const TRADER_FACTS = [
  { icon: Zap, label: 'Volume, 12 months', value: fmt(m.traderTotals.volume), unit: 'MU' },
  { icon: IndianRupee, label: 'Average sale price', value: rupee(m.traderTotals.price, 2), unit: '/kWh' },
  { icon: ChartPie, label: 'Exchange share', value: `${fmt(m.traderTotals.exchangeShare, 1)}%` },
  { icon: Coins, label: 'Margin earned', value: rupee(m.traderTotals.marginEarned), unit: 'crore' },
]
/* ---------- Full view: four tabs, each with its pages ---------- */
const TABS = [
  { value: 'markets', label: 'Markets', icon: Zap, pages: [['exchange', 'Power Exchange'], ['auctions', 'Reverse Auctions']] },
  { value: 'access', label: 'Open Access', icon: ArrowLeftRight, pages: [['summary', 'Summary'], ['sellers', 'Sellers'], ['buyers', 'Buyers'], ['flow', 'Power Flow'], ['schedules', 'Schedules']] },
  { value: 'traders', label: 'Traders', icon: Users, pages: [['traders', 'Traders'], ['parties', 'Buyers & Sellers'], ['trader', 'Trader Analytics'], ['utilities', 'Utility Analytics']] },
  { value: 'tracker', label: 'Deal Tracker', icon: Link2, pages: [['deals', 'Deals'], ['patterns', 'Buyer Patterns'], ['prices', 'Seller Prices']] },
]
/** The pages of Power Exchange, under a toggle of their own, and those of its Forecast. */
const EXCHANGE = [['exchange', 'Summary'], ['realtime', 'Real Time'], ['forecast', 'Forecast']], FORECAST = [['dam', 'DAM Forecast'], ['rtm', 'RTM Forecast']]
const has = (pages: string[][], id: string) => pages.some(([p]) => p === id)
/** The page of a tab that a link id belongs to. */
const pageOf = (id: string) => (has(EXCHANGE, id) || has(FORECAST, id) ? 'exchange' : id)
const optionsOf = (pages: string[][]) => pages.map(([value, label]) => ({ value, label }))
const tabOf = (id: string) => TABS.find((t) => has(t.pages, pageOf(id)))!
/** The dates that a page's figures cover. */
export const periodOf = (id: string) => ({ access: m.PERIOD, traders: m.TRADER_PERIOD, markets: id === 'auctions' ? m.AUCTION_PERIOD : m.PERIOD, tracker: m.DEAL_PERIOD }[tabOf(id).value])
const show = (id: string) => { location.hash = `#/market/${id}` }
const loadView = () => import('./MarketFull.tsx')
const View = lazy(loadView)
/** One page of the full view, under a switch between the pages of its tab. Phones choose from all pages at once. Level 1 gets the one page it asked for, locked. Its Power Exchange starts on the Price Forecast, which is free. */
export function MarketFull({ open }: { open: string }) {
  const phone = usePhone(), linked = useFullPage(), { level } = useAccount() // a dialog keeps its page to itself
  const [picked, setPicked] = useState(level === 1 && open === 'exchange' ? 'forecast' : open)
  const asked = linked ? open : picked, id = level === 2 && asked === 'forecast' ? 'dam' : asked // both markets on one page are for Level 1
  const go = linked ? show : setPicked, page = pageOf(id)
  const view = <Suspense fallback={<p className="empty">Loading…</p>}><View key={id} id={id} /></Suspense>
  const exchange = page === 'exchange' && <>
    <SubToggles open={has(FORECAST, id)}><Segmented label="Price Forecast" value={id} onChange={go} options={optionsOf(FORECAST)} /></SubToggles>
    <Segmented label="Power Exchange" value={has(FORECAST, id) ? 'forecast' : id} onChange={go} options={optionsOf(EXCHANGE)} />
  </>
  const basic = page === 'exchange' && <Segmented label="Power Exchange" value={id === 'forecast' ? id : 'exchange'} onChange={go} options={[{ value: 'forecast', label: 'Price Forecast' }, { value: 'exchange', label: 'Power Exchange', icon: Lock }]} />
  return (
    <>
      {level === 1 ? basic && (phone ? <div className="filters">{basic}</div> : <InDialogHeader>{basic}</InDialogHeader>) : phone ? <div className="filters"><Select label="Page" value={page} onChange={go} options={TABS.flatMap((t) => t.pages.map(([value, label]) => ({ value, label: `${t.label}: ${label}` })))} />{exchange}</div>
        : <InDialogHeader><Segmented variant="pages" label="Pages" value={page} onChange={go} options={optionsOf(tabOf(id).pages)} />{exchange}</InDialogHeader>}
      {id === 'forecast' ? view : <LevelTwo key={id} title={FULL.titleOf(id) ?? 'Market Monitoring'} view={id}>{view}</LevelTwo>}
    </>
  )
}
const FULL = {
  titleOf: (id: string) => SECTIONS.find((s) => s.id === 'market')!.views.find((v) => v.id === id)?.label,
  View: MarketFull,
  locks: true, free: ['exchange'],
}

export function MarketMonitoring() {
  const page = useFullPage()
  useEffect(() => { if (page) void loadView() }, [page]) // fetched ahead, so that a full view opens with its content
  return (
    <Overview
      kpis={<MetricStrip items={METRICS.map((x, i) => ({ ...x, facts: x.tag === 'DAM' ? EXCHANGE_FACTS : undefined, onMore: () => { location.hash = `#/market/${VIEW_OF[i]}` } }))} />}
      full={FULL}
      menu={(open, setOpen) => <PageMenu value={open && tabOf(open).value} onOpen={(t) => setOpen(t && TABS.find((x) => x.value === t)!.pages[0][0])} options={TABS} />}
      columns="1fr 1fr" areas={['exchange buyers', 'auctions traders']}
      panels={[
        { id: 'exchange', title: 'Power Exchange', node: <PriceCurves /> },
        { id: 'buyers', title: 'Top Buyers and Sellers', unit: 'MU', node: <PartiesPanel /> },
        { id: 'auctions', title: 'Reverse Auctions', node: <><AuctionPanel /><Facts items={AUCTION_FACTS} /></> },
        { id: 'traders', title: 'Traders', node: <><TraderPanel /><Facts items={TRADER_FACTS} /></> },
      ]}
    />
  )
}
