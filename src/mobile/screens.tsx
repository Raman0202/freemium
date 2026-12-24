import { useMemo, useState, type JSX } from 'react'
import { C, FlowChart, IndiaMap, Segmented } from '../components/index.ts'
import * as d from '../data/index.ts'
import { avg, blockTime, fmt, fmtSigned, sum } from '../lib/format.ts'
import { SECTIONS } from '../nav.ts'
import { CoalStock, POWER, Power, RE_BY_SOURCE, RE_SHARE, Renewable, ReservoirLevels, Stocks } from '../pages/AllIndia.tsx'
import { DAY, INSTALLED, LAYERS, LayerDetail, MAP_REGIONS, MARKETS, Move, SOURCES, StateDialog, rowOf, valuesOf, type Layer } from '../pages/Atlas.tsx'
import { Bess } from '../pages/Bess.tsx'
import { Billing } from '../pages/Billing.tsx'
import { Epm } from '../pages/Epm.tsx'
import { Ies } from '../pages/Ies.tsx'
import { Entities, EX_COLOR, Products, RANKED, REGION_NET, RegionMarket, Traders, weighted } from '../pages/Market.tsx'
import { CapabilityFlow, Forecast } from '../pages/Price.tsx'
import { BarRows, BlockLine, Brief, Card, DayChart, Hero, Split, StatGrid, useDetails, useScrub } from './kit.tsx'
import { useGlide } from './motion.ts'
import { DayRing, RingKey } from './ring.tsx'

const maxAt = (v: number[]) => { const m = Math.max(...v); return { value: m, at: v.indexOf(m) } }
const whole = (v: number) => fmt(v)
const two = (v: number) => fmt(v, 2)
const minAt = (v: number[]) => { const m = Math.min(...v); return { value: m, at: v.indexOf(m) } }

/* ---------- Power Atlas ---------- */
const LAYER_IDS = Object.keys(LAYERS) as Layer[]
const ATLAS_DETAILS = LAYER_IDS.map((l) => ({ id: l, title: `${LAYERS[l].name} (${LAYERS[l].unit})`, View: () => <LayerDetail layer={l} /> }))

function AtlasScreen() {
  const scrub = useScrub(), block = scrub.at, now = DAY[block], before = DAY[Math.max(0, block - 1)]
  const peak = maxAt(DAY.slice(0, scrub.now + 1).map((x) => x.demand))
  const [demand] = useGlide([now.demand], scrub.pinned)
  /** The whole page follows the block picked on the ring. */
  const when = scrub.pinned ? `at ${blockTime(block)}` : 'now'
  const [layer, setLayer] = useState<Layer>('demand')
  const [state, setState] = useState<d.AtlasRow | null>(null)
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
      <Card title={mapName} unit={unit} {...to(layer)}>
        <div className="m-chips" role="group" aria-label="Map layer">{SECTIONS[0].views.map((v) => <button key={v.id} type="button" aria-pressed={v.id === layer} onClick={() => setLayer(v.id as Layer)}><v.icon size={16} aria-hidden />{v.label}</button>)}</div>
        <div className="m-map"><IndiaMap values={values} name={mapName} unit={unit} digits={digits} regions={layer === 'demand' ? MAP_REGIONS : undefined} onSelect={(s) => setState(rowOf(s))} /></div>
        <p className="m-hint">Tap a state for its demand, capacity and weather.</p>
      </Card>
      <Card title={`Generation ${when}`}><Split unit="MW" parts={SOURCES.map(([k, label, , color]) => ({ label, color, value: now.generation[k] }))} /></Card>
      <Card title={`Market prices ${when}`} flush>
        <ul className="m-rows">{MARKETS.map(([m, label]) => (
          <li key={m}><span><b>{label}</b><small>{m}, {fmt(now.volumes[m])} MW cleared</small></span><span className="end"><b>{fmt(now.prices[m], 2)} <small>₹/kWh</small></b><Move by={now.prices[m] - before.prices[m]} /></span></li>
        ))}</ul>
      </Card>
      <Card title="Installed capacity"><Split unit="MW" parts={INSTALLED.map((i) => ({ label: i.label, color: i.color, value: i.mw }))} /></Card>
      {state && <StateDialog viewAll row={state} onClose={() => setState(null)} />}
      {view}
    </>
  )
}

/* ---------- All India ---------- */
const INDIA_DETAILS = [
  { id: 'demand', title: 'Demand Supply Position', View: Power },
  { id: 're', title: 'Renewable Generation', View: Renewable },
  { id: 'reservoir', alias: ['coal'], title: 'Reservoir and Coal', View: Stocks },
]
const DEMAND = POWER.map((p) => p.actual), GENERATION = POWER.map((p) => p.generation), GAP = POWER.map((p) => p.generation - p.actual)
/** Round MW values around the day's demand, so its shape fills the chart. */
const DEMAND_TICKS = (() => {
  const step = 20000, low = Math.floor(Math.min(...DEMAND) / step) * step
  return Array.from({ length: Math.ceil((Math.max(...DEMAND) - low) / step) + 1 }, (_, i) => low + i * step)
})()
const GAP_MAX = Math.ceil(Math.max(...GAP.map(Math.abs)) / 1000) * 1000
const OFF_BAND = d.frequencyCurve.filter((f) => f < 49.9 || f > 50.05).length

function IndiaScreen() {
  const scrub = useScrub()
  const { to, view } = useDetails(INDIA_DETAILS)
  const peak = maxAt(DEMAND)
  return (
    <>
      <Hero label="Demand" value={DEMAND[scrub.at]} show={whole} snap={scrub.pinned} unit="MW" line={<BlockLine scrub={scrub} />}>
        <DayChart label="Demand and generation" unit="MW" ticks={DEMAND_TICKS} scrub={scrub} extremes height={230}
          traces={[{ name: 'Demand', color: C[1], values: DEMAND }, { name: 'Generation', color: C[0], values: GENERATION, quiet: true }]} />
        <Brief section="all-india" />
      </Hero>
      <Card title="Supply balance" unit="MW">
        <DayChart label="Generation minus demand" unit="MW" ticks={[-GAP_MAX, 0, GAP_MAX]} scrub={scrub} height={160} traces={[{ name: GAP[scrub.at] < 0 ? 'Shortfall' : 'Surplus', color: C[0], below: C[1], values: GAP, bars: true }]} />
        <p className="m-hint">Generation minus demand. Frequency rises with a surplus and falls with a shortfall.</p>
      </Card>
      <Card title="Grid frequency" unit="Hz">
        <DayChart label="Grid frequency" unit="Hz" digits={2} ticks={[49.9, 50, 50.05]} domain={[49.88, 50.09]} target={[49.9, 50.05]} scrub={scrub} height={190} traces={[{ name: 'Frequency', color: C[0], values: d.frequencyCurve }]} />
        <p className="m-hint">Green: CERC band, 49.90 to 50.05 Hz. Outside it for {OFF_BAND} of 96 blocks, in red.</p>
      </Card>
      <Card title="Demand and supply" {...to('demand')}>
        <StatGrid items={[
          { label: 'Energy demand', value: fmt(sum(DEMAND) / 4000), unit: 'MU' }, { label: 'Generation', value: fmt(sum(d.fuels.map((f) => f.gen))), unit: 'MU' },
          { label: 'Peak demand', value: fmt(peak.value), unit: 'MW', sub: `Block ${peak.at + 1}, ${blockTime(peak.at)}` }, { label: 'Average frequency', value: fmt(avg(d.frequencyCurve), 2), unit: 'Hz' },
        ]} />
      </Card>
      <Card title="Renewable generation" unit={`${fmt(RE_SHARE, 1)}% of total`} {...to('re')}><Split unit="MU" digits={1} parts={RE_BY_SOURCE} /></Card>
      <Card title="Reservoir storage" unit="% of capacity" {...to('reservoir')}>
        <ReservoirLevels />
      </Card>
      <Card title="Coal stock" unit="% of normative" {...to('coal')}>
        <CoalStock />
      </Card>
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
const MARKET_DETAILS = [
  { id: 'products', title: 'All Products and Markets', View: Products }, { id: 'traders', title: 'Traders', View: Traders },
  { id: 'entities', title: 'Entities', View: Entities }, { id: 'region', title: 'Region to Region', View: RegionMarket },
]
const CLEARED = sum(d.products.map((p) => p.cleared))
const BY_MARKET = [...Map.groupBy(d.products, (p) => p.market)].map(([label, rs]) => ({ label, value: sum(rs.map((r) => r.cleared)), price: weighted(rs) })).sort((a, b) => b.value - a.value)
const PRICES = d.bidAreas.toSorted((a, b) => b.price - a.price)

function MarketScreen() {
  const { to, view } = useDetails(MARKET_DETAILS)
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const sign = side === 'buy' ? -1 : 1
  const top = d.entities.filter((e) => e.net * sign > 0).sort((a, b) => (b.net - a.net) * sign).slice(0, 5)
  return (
    <>
      <Hero label="Cleared volume" value={CLEARED} show={(v) => fmt(v, 1)} unit="MU" line={<p className="m-block"><span>At {fmt(weighted(d.products), 2)} ₹/kWh, weighted average</span></p>}>
        <Split unit="MU" digits={1} parts={d.EXCHANGES.map((e) => ({ label: e, color: EX_COLOR[e], value: sum(d.products.filter((p) => p.exchange === e).map((p) => p.cleared)) }))} />
        <Brief section="market" />
      </Hero>
      <Card title="Markets" unit="MU" {...to('products')}><BarRows rows={BY_MARKET.map((m) => ({ label: m.label, value: m.value, text: fmt(m.value, 1), note: `${fmt(m.price, 2)} ₹/kWh average` }))} /></Card>
      <Card title="Top traders" unit={`of ${RANKED.length}`} {...to('traders')}><BarRows rows={RANKED.slice(0, 5).map((t) => ({ label: t.trader, value: t.share, text: `${fmt(t.share, 1)}%`, note: `${fmt(t.volume, 1)} MU` }))} /></Card>
      <Card title="Largest positions" unit="MU" {...to('entities')}>
        <Segmented label="Position" value={side} onChange={setSide} options={[{ value: 'buy', label: 'Net buyers' }, { value: 'sell', label: 'Net sellers' }]} />
        <BarRows rows={top.map((e) => ({ label: e.entity, note: `${e.type}, ${e.state}`, value: Math.abs(e.net), text: fmt(Math.abs(e.net), 1), color: side === 'buy' ? EX_COLOR.PXIL : undefined }))} />
      </Card>
      <Card title="Region to region" unit="MU" {...to('region')}>
        <div className="m-flow"><FlowChart unit="MU" left="Seller region" right="Buyer region" nodes={[...d.REGIONS, 'Exchange']} neutral="Exchange" flows={d.regionFlows} /></div>
        <StatGrid items={[
          { label: 'Highest net sale', value: fmtSigned(REGION_NET[0].net), unit: 'MU', sub: REGION_NET[0].label }, { label: 'Highest net purchase', value: fmt(Math.abs(REGION_NET.at(-1)!.net), 1), unit: 'MU', sub: REGION_NET.at(-1)!.label },
          { label: 'Highest ACP', value: fmt(PRICES[0].price, 2), unit: '₹/kWh', sub: `Bid area ${PRICES[0].area}` }, { label: 'Lowest ACP', value: fmt(PRICES.at(-1)!.price, 2), unit: '₹/kWh', sub: `Bid area ${PRICES.at(-1)!.area}` },
        ]} />
      </Card>
      {view}
    </>
  )
}

/** Phone screen of each section, by section id. */
export const SCREENS: Record<string, () => JSX.Element> = { atlas: AtlasScreen, 'all-india': IndiaScreen, price: PriceScreen, market: MarketScreen, bess: Bess, ies: Ies, billing: Billing, epm: Epm }
