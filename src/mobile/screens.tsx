import { useMemo, useState, type CSSProperties, type JSX } from 'react'
import { ChevronRight } from 'lucide-react'
import { Badge, C, IndiaMap, Segmented } from '../components/index.ts'
import * as d from '../data/index.ts'
import { auctionResults, clearing, licensees, PERIOD } from '../data/market.ts'
import { avg, blockTime, fmt, fmtSigned } from '../lib/format.ts'
import { MAP_LAYERS, SECTIONS } from '../nav.ts'
import { CoalStock, RE_BY_SOURCE, RE_SHARE, ReservoirLevels } from '../pages/Supply.tsx'
import { useTarget } from '../lib/target.ts'
import { DAY, INSTALLED, LAYERS, LayerDetail, MAP_REGIONS, MARKETS, Move, SOURCES, StateDialog, VIEWS, rowOf, valuesOf, type Layer } from '../pages/Atlas.tsx'
import { Bess } from '../pages/Bess.tsx'
import { Billing } from '../pages/Billing.tsx'
import { Epm } from '../pages/Epm.tsx'
import { HomeLoader } from '../pages/HomeLoader.tsx'
import { Ies } from '../pages/Ies.tsx'
import { AUCTION_FACTS, AuctionPlatforms, EXCHANGE_FACTS, MarketFull, METRICS, mw, PartiesPanel, priceOf, PriceCurves, TRADER_FACTS, when } from '../pages/Market.tsx'
import { CapabilityFlow, Forecast } from '../pages/Price.tsx'
import { BarRows, BlockLine, Brief, Card, DayChart, Hero, Split, StatGrid, useDetails, useScrub } from './kit.tsx'
import { useGlide } from './motion.ts'
import { DayRing, RingKey } from './ring.tsx'

const maxAt = (v: number[]) => { const m = Math.max(...v); return { value: m, at: v.indexOf(m) } }
const whole = (v: number) => fmt(v)
const two = (v: number) => fmt(v, 2)
const minAt = (v: number[]) => { const m = Math.min(...v); return { value: m, at: v.indexOf(m) } }

/* ---------- All India Demand Supply ---------- */
const LAYER_IDS = (Object.keys(LAYERS) as Layer[]).filter((l) => l !== 'demand')
const ATLAS_DETAILS = [
  ...LAYER_IDS.map((l) => ({ id: l as string, title: `${LAYERS[l].name} (${LAYERS[l].unit})`, View: () => <LayerDetail layer={l} /> })),
  ...Object.entries(VIEWS).map(([id, v]) => ({ id, ...v })),
]

function AtlasScreen() {
  const scrub = useScrub(), block = scrub.at, now = DAY[block], before = DAY[Math.max(0, block - 1)]
  const peak = maxAt(DAY.slice(0, scrub.now + 1).map((x) => x.demand))
  const [demand] = useGlide([now.demand], scrub.pinned)
  /** The whole page follows the block picked on the ring. */
  const when = scrub.pinned ? `at ${blockTime(block)}` : 'now'
  const [layer, setLayer] = useState<Layer>('demand')
  const [state, setState] = useState<d.AtlasRow | null>(null)
  useTarget('#/atlas', (t) => setState(rowOf(t.id)))
  const { to, view } = useDetails(ATLAS_DETAILS)
  const values = useMemo(() => (layer === 'demand' ? now.states : valuesOf(layer)), [layer, now])
  const { name, unit, digits } = LAYERS[layer]
  const mapName = layer === 'demand' ? `Demand ${when}` : name
  return (
    <>
      <section className="m-hero" aria-label="All India demand">
        <DayRing scrub={scrub}><h2>All India demand</h2><p className="m-figure"><b>{whole(demand)}</b></p><p>MW {when}</p></DayRing>
        <RingKey />
        <BlockLine scrub={scrub} />
        <dl className="m-trio">
          <div><dt>Generation</dt><dd>{fmt(now.totalGeneration)} <small>MW</small></dd></div>
          <div><dt>Peak today</dt><dd>{fmt(peak.value)} <small>MW</small></dd></div>
          <div><dt>Frequency</dt><dd>{fmt(d.frequencyCurve[block], 2)} <small>Hz</small></dd></div>
        </dl>
        <Brief section="atlas" />
      </section>
      <Card title={mapName} unit={unit} {...(layer === 'demand' ? {} : to(layer))}>
        <div className="m-chips" role="group" aria-label="Map layer">{MAP_LAYERS.map((v) => <button key={v.id} type="button" aria-pressed={v.id === layer} onClick={() => setLayer(v.id as Layer)}><v.icon size={16} aria-hidden />{v.label}</button>)}</div>
        <div className="m-map"><IndiaMap values={values} name={mapName} unit={unit} digits={digits} regions={layer === 'demand' ? MAP_REGIONS : undefined} onSelect={(s) => setState(rowOf(s))} /></div>
        <p className="m-hint">Tap a state for its demand, capacity and weather.</p>
      </Card>
      <Card title={`Generation ${when}`} {...to('power')}><Split unit="MW" parts={SOURCES.map(([k, label, , color]) => ({ label, color, value: now.generation[k] }))} /></Card>
      <Card title={`Market prices ${when}`} flush>
        <ul className="m-rows">{MARKETS.map(([m, label]) => (
          <li key={m}><span><b>{label}</b><small>{m}, {fmt(now.volumes[m])} MW cleared</small></span><span className="end"><b>{fmt(now.prices[m], 2)} <small>₹/kWh</small></b><Move by={now.prices[m] - before.prices[m]} /></span></li>
        ))}</ul>
      </Card>
      <Card title="Renewable generation" unit={`${fmt(RE_SHARE, 1)}% of total`} {...to('sources')}><Split unit="MU" digits={1} parts={RE_BY_SOURCE} /></Card>
      <Card title="Reservoir storage" unit="% of capacity" {...to('reservoir')}><ReservoirLevels /></Card>
      <Card title="Coal stock" unit="% of normative" {...to('plants')}><CoalStock /></Card>
      <Card title="Installed capacity"><Split unit="MW" parts={INSTALLED.map((i) => ({ label: i.label, color: i.color, value: i.mw }))} /></Card>
      {state && <StateDialog row={state} onClose={() => setState(null)} />}
      {view}
    </>
  )
}

/* ---------- Price ---------- */
const PRICE_DETAILS = [
  { id: 'dam', alias: ['rtm'], title: 'Price Forecast', View: Forecast },
  { id: 'other', title: 'What prices feed into', View: () => <CapabilityFlow />, free: true },
]
const SPREAD = d.spread.map((s) => s.spread), SPREAD_MAX = Math.ceil(Math.max(...SPREAD.map(Math.abs)) * 2) / 2

function PriceScreen() {
  const scrub = useScrub()
  const [market, setMarket] = useState<d.Market>('DAM')
  const { to, view } = useDetails(PRICE_DETAILS)
  const rows = d.prices[market], f = rows.map((r) => r.forecast)
  const max = maxAt(f), min = minAt(f)
  const color = market === 'DAM' ? C[1] : C[0]
  return (
    <>
      <Hero label={market === 'DAM' ? 'Day-ahead price forecast' : 'Real-time price forecast'} value={f[scrub.at]} show={two} snap={scrub.pinned} unit="₹/kWh" line={<BlockLine scrub={scrub} />}
        tools={<Segmented label="Market" value={market} onChange={setMarket} options={[{ value: 'DAM', label: 'DAM' }, { value: 'RTM', label: 'RTM' }]} />}>
        <DayChart label={`${market} price`} unit="₹/kWh" digits={2} ticks={[0, 2.5, 5, 7.5, d.PRICE_CAP]} scrub={scrub} extremes height={240}
          traces={[{ name: 'Previous day', color: C[4], values: rows.map((r) => r.previous), dashed: true }, { name: 'Forecast', color, values: f, band: rows.map((r) => [r.low, r.high]) }]} />
        <Brief section="price" />
      </Hero>
      <Card title="Block-wise forecast" {...to(market.toLowerCase())}>
        <StatGrid items={[
          { label: 'Average', value: fmt(avg(f), 2), unit: '₹/kWh', sub: `${fmtSigned(avg(f) - avg(rows.map((r) => r.previous)), 2)} vs previous day` },
          { label: 'Evening peak', value: fmt(avg(f.slice(72, 88)), 2), unit: '₹/kWh', sub: '18:00–22:00' },
          { label: 'Maximum', value: fmt(max.value, 2), unit: '₹/kWh', sub: `at ${blockTime(max.at)}` },
          { label: 'Minimum', value: fmt(min.value, 2), unit: '₹/kWh', sub: `at ${blockTime(min.at)}` },
        ]} />
      </Card>
      <Card title="DAM–RTM spread" unit="₹/kWh">
        <DayChart label="RTM minus DAM price" unit="₹/kWh" digits={2} ticks={[-SPREAD_MAX, 0, SPREAD_MAX]} scrub={scrub} height={170} traces={[{ name: 'RTM minus DAM', color: C[0], below: C[1], values: SPREAD, bars: true }]} />
        <p className="m-hint">Day average {fmtSigned(avg(SPREAD), 2)}. Above zero, RTM costs more than DAM.</p>
      </Card>
      <Card title="What prices feed into" {...to('other')}><p className="m-hint">Spread, bid guidance, area clearing price and market splitting.</p></Card>
      {view}
    </>
  )
}

/* ---------- Market ---------- */
const MARKET_DETAILS = SECTIONS.find((s) => s.id === 'market')!.views.map((v) => ({ id: v.id, title: 'Market Monitoring', View: MarketFull }))

function MarketScreen() {
  const { to, view } = useDetails(MARKET_DETAILS)
  return (
    <>
      <Hero label="DAM clearing price" value={clearing.DAM.price} show={whole} unit="₹/MWh" line={<p className="m-block"><span>{PERIOD}, {fmt(clearing.DAM.volume)} MU cleared</span></p>}>
        <div className="m-tiles">{METRICS.slice(1).map(({ tag, color, figures: [a, b] }) => {
          const auction = tag === 'RA' || tag === 'DEEP', [main, note] = auction ? [b, `${a.value} new results`] : [a, `${b.value} ${b.unit} cleared`]
          return <button key={tag} type="button" style={{ '--c': auction ? C[4] : color } as CSSProperties} onClick={to(auction ? 'auctions' : 'exchange').onOpen}><span>{tag} <small>{auction ? 'allocated' : 'price'}</small><ChevronRight size={16} aria-hidden /></span><b>{main.value} <small>{main.unit}</small></b><small>{note}</small></button>
        })}</div>
        <Brief section="market" />
      </Hero>
      <Card title="Power Exchange" {...to('exchange')}><div className="m-flow"><PriceCurves /></div><StatGrid items={EXCHANGE_FACTS} /></Card>
      <Card title="Top Buyers and Sellers" unit="MU" {...to('buyers')}><PartiesPanel /></Card>
      <Card title="Reverse Auctions" {...to('auctions')}>
        <div className="auctions"><AuctionPlatforms /></div>
        <h3 className="m-sub">Latest results</h3>
        <ul className="m-rows">{auctionResults.slice(0, 5).map((a) => (
          <li key={a.platform + a.no}><span><b>{a.buyer}</b><small>{a.platform}, {when(a.date)}</small></span><span className="end"><b>{mw(a.allocated!)} <small>of {fmt(a.required)} MW{a.price !== null && `, ₹${priceOf(a)}`}</small></b><Badge>{a.status}</Badge></span></li>
        ))}</ul>
        <StatGrid items={AUCTION_FACTS} />
      </Card>
      <Card title="Top traders" {...to('traders')}><BarRows rows={licensees.slice(0, 5).map((t) => ({ label: t.trader, value: t.share, text: `${fmt(t.share, 1)}%`, note: `${fmt(t.volume)} MU` }))} /><StatGrid items={TRADER_FACTS} /></Card>
      {view}
    </>
  )
}

/** Phone screen of each section, by section id. */
export const SCREENS: Record<string, () => JSX.Element> = { home: HomeLoader, atlas: AtlasScreen, price: PriceScreen, market: MarketScreen, bess: Bess, ies: Ies, billing: Billing, epm: Epm }
