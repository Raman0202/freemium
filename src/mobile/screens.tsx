import { useMemo, useState, type JSX } from 'react'
import { ArrowLeft, ArrowRight, Play } from 'lucide-react'
import { C, Button, DataTable, FlowChart, IndiaMap, NumberField, Segmented } from '../components/index.ts'
import * as d from '../data/index.ts'
import { optimiseDispatch } from '../lib/bess.ts'
import { avg, blockTime, fmt, fmtSigned, sum } from '../lib/format.ts'
import { useBlock, useLinkedView } from '../lib/hooks.ts'
import { SECTIONS } from '../nav.ts'
import { CoalStock, POWER, Power, RE_BY_SOURCE, RE_SHARE, Renewable, ReservoirLevels, Stocks } from '../pages/AllIndia.tsx'
import { DAY, INSTALLED, LAYERS, LayerDetail, MAP_REGIONS, MARKETS, Move, SOURCES, StateDialog, rowOf, valuesOf, type Layer } from '../pages/Atlas.tsx'
import { BessProjects, FIGURES, GOALS, SizeMatrix } from '../pages/Bess.tsx'
import { Catalog, Grants, IES_GOALS, Requests, Transactions } from '../pages/Ies.tsx'
import { Entities, EX_COLOR, Products, RANKED, REGION_NET, RegionMarket, Traders, weighted } from '../pages/Market.tsx'
import { CapabilityFlow, Forecast } from '../pages/Price.tsx'
import { BarRows, BlockLine, Card, DayChart, Hero, Split, StatGrid, useDetails, useScrub } from './kit.tsx'

const maxAt = (v: number[]) => { const m = Math.max(...v); return { value: m, at: v.indexOf(m) } }
const whole = (v: number) => fmt(v)
const two = (v: number) => fmt(v, 2)
const minAt = (v: number[]) => { const m = Math.min(...v); return { value: m, at: v.indexOf(m) } }

/* ---------- Power Atlas ---------- */
const LAYER_IDS = Object.keys(LAYERS) as Layer[]
const ATLAS_DETAILS = LAYER_IDS.map((l) => ({ id: l, title: `${LAYERS[l].name} (${LAYERS[l].unit})`, View: () => <LayerDetail layer={l} /> }))

function AtlasScreen() {
  const block = useBlock(), now = DAY[block], before = DAY[Math.max(0, block - 1)]
  const peak = maxAt(DAY.slice(0, block + 1).map((x) => x.demand))
  const [layer, setLayer] = useState<Layer>('demand')
  const [state, setState] = useState<d.AtlasRow | null>(null)
  const { open, view } = useDetails(ATLAS_DETAILS)
  const values = useMemo(() => (layer === 'demand' ? now.states : valuesOf(layer)), [layer, now])
  const { name, unit, digits } = LAYERS[layer]
  const mapName = layer === 'demand' ? 'Demand now' : name
  return (
    <>
      <Hero label="All India demand" value={now.demand} show={whole} unit="MW" line={<p className="m-block"><span>Block {block + 1}, {blockTime(block)}–{blockTime(block + 1)}</span></p>}>
        <dl className="m-trio">
          <div><dt>Generation</dt><dd>{fmt(now.totalGeneration)} <small>MW</small></dd></div>
          <div><dt>Peak today</dt><dd>{fmt(peak.value)} <small>MW</small></dd></div>
          <div><dt>Frequency</dt><dd>{fmt(d.frequencyCurve[block], 2)} <small>Hz</small></dd></div>
        </dl>
      </Hero>
      <Card title={mapName} unit={unit} onOpen={() => open(layer)}>
        <div className="m-chips" role="group" aria-label="Map layer">{SECTIONS[0].views.map((v) => <button key={v.id} type="button" aria-pressed={v.id === layer} onClick={() => setLayer(v.id as Layer)}><v.icon size={16} aria-hidden />{v.label}</button>)}</div>
        <div className="m-map"><IndiaMap values={values} name={mapName} unit={unit} digits={digits} regions={layer === 'demand' ? MAP_REGIONS : undefined} onSelect={(s) => setState(rowOf(s))} /></div>
        <p className="m-hint">Tap a state for its demand, capacity and weather.</p>
      </Card>
      <Card title="Generation now"><Split unit="MW" parts={SOURCES.map(([k, label, , color]) => ({ label, color, value: now.generation[k] }))} /></Card>
      <Card title="Market prices now" flush>
        <ul className="m-rows">{MARKETS.map(([m, label]) => (
          <li key={m}><span><b>{label}</b><small>{m}, {fmt(now.volumes[m])} MW cleared</small></span><span className="end"><b>{fmt(now.prices[m], 2)} <small>₹/kWh</small></b><Move by={now.prices[m] - before.prices[m]} /></span></li>
        ))}</ul>
      </Card>
      <Card title="Installed capacity"><Split unit="MW" parts={INSTALLED.map((i) => ({ label: i.label, color: i.color, value: i.mw }))} /></Card>
      {state && <StateDialog row={state} onClose={() => setState(null)} />}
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
  const { open, view } = useDetails(INDIA_DETAILS)
  const peak = maxAt(DEMAND)
  return (
    <>
      <Hero label="Demand" value={DEMAND[scrub.at]} show={whole} snap={scrub.pinned} unit="MW" line={<BlockLine scrub={scrub} />}>
        <DayChart label="Demand and generation" unit="MW" ticks={DEMAND_TICKS} scrub={scrub} extremes height={230}
          traces={[{ name: 'Demand', color: C[0], values: DEMAND }, { name: 'Generation', color: C[1], values: GENERATION, quiet: true }]} />
      </Hero>
      <Card title="Supply balance" unit="MW">
        <DayChart label="Generation minus demand" unit="MW" ticks={[-GAP_MAX, 0, GAP_MAX]} scrub={scrub} height={160} traces={[{ name: GAP[scrub.at] < 0 ? 'Shortfall' : 'Surplus', color: C[0], below: C[1], values: GAP, bars: true }]} />
        <p className="m-hint">Generation minus demand. Frequency rises with a surplus and falls with a shortfall.</p>
      </Card>
      <Card title="Grid frequency" unit="Hz">
        <DayChart label="Grid frequency" unit="Hz" digits={2} ticks={[49.9, 50, 50.05]} domain={[49.88, 50.09]} target={[49.9, 50.05]} scrub={scrub} height={190} traces={[{ name: 'Frequency', color: C[0], values: d.frequencyCurve }]} />
        <p className="m-hint">Green: CERC band, 49.90 to 50.05 Hz. Outside it for {OFF_BAND} of 96 blocks, in red.</p>
      </Card>
      <Card title="Demand and supply" onOpen={() => open('demand')}>
        <StatGrid items={[
          { label: 'Energy demand', value: fmt(sum(DEMAND) / 4000), unit: 'MU' }, { label: 'Generation', value: fmt(sum(d.fuels.map((f) => f.gen))), unit: 'MU' },
          { label: 'Peak demand', value: fmt(peak.value), unit: 'MW', sub: `Block ${peak.at + 1}, ${blockTime(peak.at)}` }, { label: 'Average frequency', value: fmt(avg(d.frequencyCurve), 2), unit: 'Hz' },
        ]} />
      </Card>
      <Card title="Renewable generation" unit={`${fmt(RE_SHARE, 1)}% of total`} onOpen={() => open('re')}><Split unit="MU" digits={1} parts={RE_BY_SOURCE} /></Card>
      <Card title="Reservoir storage" unit="% of capacity" onOpen={() => open('reservoir')}>
        <ReservoirLevels />
      </Card>
      <Card title="Coal stock" unit="% of normative" onOpen={() => open('coal')}>
        <CoalStock />
      </Card>
      {view}
    </>
  )
}

/* ---------- Price ---------- */
const PRICE_DETAILS = [
  { id: 'dam', alias: ['rtm'], title: 'Price Forecast', View: Forecast, paid: true },
  { id: 'other', title: 'What prices feed into', View: () => <CapabilityFlow /> },
]
const SPREAD = d.spread.map((s) => s.spread), SPREAD_MAX = Math.ceil(Math.max(...SPREAD.map(Math.abs)) * 2) / 2

function PriceScreen() {
  const scrub = useScrub()
  const [market, setMarket] = useState<d.Market>('DAM')
  const { open, locked, view } = useDetails(PRICE_DETAILS)
  const rows = d.prices[market], f = rows.map((r) => r.forecast)
  const max = maxAt(f), min = minAt(f)
  const color = market === 'DAM' ? C[1] : C[2]
  return (
    <>
      <Hero label={market === 'DAM' ? 'Day-ahead price forecast' : 'Real-time price forecast'} value={f[scrub.at]} show={two} snap={scrub.pinned} unit="₹/kWh" line={<BlockLine scrub={scrub} />}
        tools={<Segmented label="Market" value={market} onChange={setMarket} options={[{ value: 'DAM', label: 'DAM' }, { value: 'RTM', label: 'RTM' }]} />}>
        <DayChart label={`${market} price`} unit="₹/kWh" digits={2} ticks={[0, 2.5, 5, 7.5, d.PRICE_CAP]} scrub={scrub} extremes height={240}
          traces={[{ name: 'Previous day', color: C[4], values: rows.map((r) => r.previous), dashed: true }, { name: 'Forecast', color, values: f, band: rows.map((r) => [r.low, r.high]) }]} />
      </Hero>
      <Card title="Block-wise forecast" onOpen={() => open(market.toLowerCase())} locked={locked('dam')}>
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
      <Card title="What prices feed into" onOpen={() => open('other')}><p className="m-hint">Spread, bid guidance, area clearing price and market splitting.</p></Card>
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
  const { open, view } = useDetails(MARKET_DETAILS)
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  const sign = side === 'buy' ? -1 : 1
  const top = d.entities.filter((e) => e.net * sign > 0).sort((a, b) => (b.net - a.net) * sign).slice(0, 5)
  return (
    <>
      <Hero label="Cleared volume" value={CLEARED} show={(v) => fmt(v, 1)} unit="MU" line={<p className="m-block"><span>At {fmt(weighted(d.products), 2)} ₹/kWh, weighted average</span></p>}>
        <Split unit="MU" digits={1} parts={d.EXCHANGES.map((e) => ({ label: e, color: EX_COLOR[e], value: sum(d.products.filter((p) => p.exchange === e).map((p) => p.cleared)) }))} />
      </Hero>
      <Card title="Markets" unit="MU" onOpen={() => open('products')}><BarRows rows={BY_MARKET.map((m) => ({ label: m.label, value: m.value, text: fmt(m.value, 1), note: `${fmt(m.price, 2)} ₹/kWh average` }))} /></Card>
      <Card title="Top traders" unit={`of ${RANKED.length}`} onOpen={() => open('traders')}><BarRows rows={RANKED.slice(0, 5).map((t) => ({ label: t.trader, value: t.share, text: `${fmt(t.share, 1)}%`, note: `${fmt(t.volume, 1)} MU` }))} /></Card>
      <Card title="Largest positions" unit="MU" onOpen={() => open('entities')}>
        <Segmented label="Position" value={side} onChange={setSide} options={[{ value: 'buy', label: 'Net buyers' }, { value: 'sell', label: 'Net sellers' }]} />
        <BarRows rows={top.map((e) => ({ label: e.entity, note: `${e.type}, ${e.state}`, value: Math.abs(e.net), text: fmt(Math.abs(e.net), 1), color: side === 'buy' ? EX_COLOR.PXIL : undefined }))} />
      </Card>
      <Card title="Region to region" unit="MU" onOpen={() => open('region')}>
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

/* ---------- BESS ---------- */
const BESS_DETAILS = [{ id: 'projects', title: 'BESS projects', View: BessProjects }]

function BessScreen() {
  const [started, setStarted] = useState(false)
  const { open, view } = useDetails(BESS_DETAILS)
  // A link opens a view of the workspace, so skip the start page for it.
  const [linked] = useLinkedView()
  return <>{started || linked ? <Battery onBack={() => setStarted(false)} onProjects={() => open('projects')} /> : <Goals onOpen={() => setStarted(true)} />}{view}</>
}

function Goals({ onOpen }: { onOpen: () => void }) {
  const [id, setId] = useState('memo')
  const s = d.bessSample
  return (
    <>
      <Hero label="Sample project, LFP 100 MW: net present value" value={s.npv} show={(v) => `₹${fmt(v, 1)}`} unit="Cr" line={<p className="m-block"><span>Day-ahead 2024 prices over 15 years</span></p>}>
        <dl className="m-trio">
          <div><dt>Optimal size</dt><dd>{fmt(s.mwh)} <small>MWh</small></dd></div>
          <div><dt>IRR</dt><dd>{fmt(s.irr, 1)}%</dd></div>
          <div><dt>LCOS</dt><dd>₹{fmt(s.lcos)} <small>/MWh</small></dd></div>
        </dl>
      </Hero>
      <Card title="What are you looking to achieve?" flush>
        <ul className="m-goals">{GOALS.map((g) => {
          const on = g.id === id
          return (
            <li key={g.id} data-on={on || undefined}>
              <button type="button" aria-expanded={on} onClick={() => setId(g.id)}><i aria-hidden><g.icon size={20} /></i><span><b>{g.title}</b><small>{g.text}</small></span></button>
              <div inert={!on}><div><ul>{g.get.map((t) => <li key={t}>{t}</li>)}</ul><dl>{g.figures.map((f) => <div key={f}><dt>{f}</dt><dd>{FIGURES[f].text}</dd></div>)}</dl><Button variant="primary" className="wide" icon={Play} onClick={onOpen}>Run project</Button></div></div>
            </li>
          )
        })}</ul>
      </Card>
      <Card title="NPV by size"><SizeMatrix /></Card>
      <Button className="wide m-plain" onClick={onOpen}>Configure from scratch</Button>
    </>
  )
}

function Battery({ onBack, onProjects }: { onBack: () => void; onProjects: () => void }) {
  const scrub = useScrub()
  const [market, setMarket] = useState<d.Market>('DAM')
  const [mw, setMw] = useState(100)
  const [hours, setHours] = useState(2)
  const [rte, setRte] = useState(85)
  const price = d.prices[market].map((p) => p.forecast)
  const plan = useMemo(() => optimiseDispatch(d.prices[market].map((p) => p.forecast), mw, hours, rte / 100), [market, mw, hours, rte])
  const step = plan.steps[scrub.at]
  return (
    <>
      <Hero label="Arbitrage margin per day" value={plan.revenue / 1e5} show={(v) => `₹${two(v)}`} unit="lakh" line={<BlockLine scrub={scrub} />}
        tools={<div className="m-tools"><button type="button" onClick={onBack}><ArrowLeft size={18} aria-hidden />Goals</button><Segmented label="Market" value={market} onChange={setMarket} options={[{ value: 'DAM', label: 'DAM' }, { value: 'RTM', label: 'RTM' }]} /></div>}>
        <DayChart label="Battery dispatch" unit="MW" ticks={[-mw, 0, mw]} scrub={scrub} height={190} traces={[{ name: step.mw < 0 ? 'Charging' : step.mw > 0 ? 'Discharging' : 'Idle', color: C[1], below: C[0], values: plan.steps.map((s) => s.mw), bars: true }]} />
      </Hero>
      <Card title="Battery"><div className="fields">
        <NumberField label="Power" unit="MW" value={mw} min={1} max={2000} onChange={setMw} />
        <NumberField label="Duration" unit="hours" value={hours} min={0.5} max={8} step={0.25} onChange={setHours} />
        <NumberField label="Efficiency" unit="%" value={rte} min={50} max={100} onChange={setRte} />
      </div></Card>
      <Card title="Result" unit="before charges and degradation"><StatGrid items={[
        { label: 'Margin per MW', value: fmt(plan.revenue / mw), unit: '₹/MW/day' }, { label: 'Cycles', value: fmt(plan.chargedMWh / (mw * hours), 2), unit: 'per day' },
        { label: 'Energy charged', value: fmt(plan.chargedMWh), unit: 'MWh' }, { label: 'Energy discharged', value: fmt(plan.dischargedMWh), unit: 'MWh' },
      ]} /></Card>
      <Card title="State of charge" unit="%"><DayChart label="State of charge" unit="%" ticks={[0, 50, 100]} scrub={scrub} height={170} traces={[{ name: 'State of charge', color: C[2], values: plan.steps.map((s) => s.soc) }]} /></Card>
      <Card title={`${market} price forecast`} unit="₹/kWh"><DayChart label={`${market} price`} unit="₹/kWh" digits={2} ticks={[0, 5, 10]} scrub={scrub} extremes height={180} traces={[{ name: 'Forecast', color: C[1], values: price }]} /></Card>
      <Card title="Projects" onOpen={onProjects} flush><DataTable rows={d.bessProjects.toSorted((a, b) => b.mw - a.mw).slice(0, 5)} columns={[{ key: 'project', label: 'Project' }, { key: 'mw', label: 'Power', unit: 'MW', kind: 'num' }]} /></Card>
    </>
  )
}

/* ---------- IES ---------- */
const IES_VIEWS: Record<string, () => JSX.Element> = { catalog: Catalog, requests: Requests, grants: Grants, transactions: Transactions }
const IES_TABS = [{ value: 'catalog', label: 'Datasets' }, { value: 'requests', label: 'Requests' }, { value: 'grants', label: 'Grants' }, { value: 'transactions', label: 'Transactions' }]

function IesScreen() {
  const [linked, setTab] = useLinkedView()
  return linked && linked in IES_VIEWS ? <IesPlatform tab={linked} onTab={setTab} onBack={() => setTab(null)} /> : <IesGoals onOpen={setTab} />
}

function IesGoals({ onOpen }: { onOpen: (tab: string) => void }) {
  const [id, setId] = useState('catalog')
  return (
    <>
      <Hero label="Datasets in the catalog" value={d.datasets.length} show={whole} unit={`${d.datasets.filter((x) => x.status === 'Published').length} published`}>
        <dl className="m-trio">
          <div><dt>Pending requests</dt><dd>{d.accessRequests.filter((r) => r.status === 'Pending').length}</dd></div>
          <div><dt>Active grants</dt><dd>{d.grants.filter((g) => g.status === 'Active').length}</dd></div>
          <div><dt>Transactions</dt><dd>{d.transactions.length}</dd></div>
        </dl>
      </Hero>
      <Card title="What do you want to do with energy data?" flush>
        <ul className="m-goals">{IES_GOALS.map((g) => {
          const on = g.id === id
          return (
            <li key={g.id} data-on={on || undefined}>
              <button type="button" aria-expanded={on} onClick={() => setId(g.id)}><i aria-hidden><g.icon size={20} /></i><span><b>{g.title}</b><small>{g.text}</small></span></button>
              <div inert={!on}><div><ul>{g.get.map((t) => <li key={t}>{t}</li>)}</ul><dl>{g.figures.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.text}</dd></div>)}</dl><Button variant="primary" className="wide" icon={ArrowRight} onClick={() => onOpen(g.id)}>Go to IES platform</Button></div></div>
            </li>
          )
        })}</ul>
      </Card>
    </>
  )
}

function IesPlatform({ tab, onTab, onBack }: { tab: string; onTab: (tab: string) => void; onBack: () => void }) {
  const View = IES_VIEWS[tab]
  const count = (s: string) => d.accessRequests.filter((r) => r.status === s).length
  return (
    <>
      <Hero label="Requests waiting for a decision" value={count('Pending')} show={whole} unit={`of ${d.accessRequests.length}`}
        tools={<div className="m-tools"><button type="button" onClick={onBack}><ArrowLeft size={18} aria-hidden />Goals</button></div>}>
        <Split unit="" parts={[{ label: 'Pending', color: C[1], value: count('Pending') }, { label: 'Approved', color: C[0], value: count('Approved') }, { label: 'Denied', color: '#C9D3D8', value: count('Denied') }]} />
        <Segmented label="Records" value={tab} onChange={onTab} options={IES_TABS} />
      </Hero>
      <View key={tab} />
    </>
  )
}

/** Phone screen of each section, by section id. */
export const SCREENS: Record<string, () => JSX.Element> = { atlas: AtlasScreen, 'all-india': IndiaScreen, price: PriceScreen, market: MarketScreen, bess: BessScreen, ies: IesScreen }
