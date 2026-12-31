import { useState, type CSSProperties } from 'react'
import { ChevronRight, MapPinned } from 'lucide-react'
import { C, Chart, PageBody, Panel, Segmented, TablePanel, useFilter, useWhen, type Column } from '../components/index.ts'
import { boundsOf } from '../components/IndiaMap.tsx'
import * as d from '../data/index.ts'
import { STATE_PATHS } from '../data/india-map.ts'
import { meanOf } from '../lib/blocks.ts'
import { blockTime, fmt, fmtSigned, sum } from '../lib/format.ts'
import { useMedia, usePhone } from '../lib/hooks.ts'
import { blockFigures, demandIn, fuelsIn, isRe, REGION_COLOR, RegionToggle, RegionWise, SOURCES, type RegionFilter } from './Supply.tsx'

const tint = (r: d.Region) => ({ '--c': REGION_COLOR[r] }) as CSSProperties

/** Everything the page says about one region, over the whole day. Load factor is the average load against the peak. */
const REGION_DAY = d.REGIONS.map((id) => {
  const curve = d.demandCurve(id), fuels = d.fuelsOf(id).toSorted((a, b) => b.gen - a.gen)
  const top = curve.reduce((a, b) => (b.actual > a.actual ? b : a)), listed = d.demandStates.filter((s) => s.region === id), peaks = sum(listed.map((s) => s.peak))
  const gen = sum(fuels.map((f) => f.gen)), short = listed.filter((s) => s.shortage)
  return {
    id, name: d.REGION_NAME[id], curve, fuels, gen, gw: sum(fuels.map((f) => f.gw)), re: (sum(fuels.filter((f) => isRe(f.fuel)).map((f) => f.gen)) / gen) * 100,
    peak: top.actual, at: top.time, energy: sum(curve.map((c) => c.actual)) / 4000, shortage: sum(short.map((s) => s.shortage)), short: short.length,
    states: listed.map((s) => ({ ...s, share: (s.peak / peaks) * 100, load: ((s.energy * 1000) / 24 / s.peak) * 100 })),
  }
})
type RegionDay = (typeof REGION_DAY)[number]
type StateRow = RegionDay['states'][number]

const RANKED = REGION_DAY.toSorted((a, b) => b.peak - a.peak)
const ALL = d.demandCurve('All'), ALL_TOP = ALL.reduce((a, b) => (b.actual > a.actual ? b : a)), ALL_ENERGY = sum(ALL.map((c) => c.actual)) / 4000
const ALL_GEN = sum(REGION_DAY.map((r) => r.gen)), ALL_PEAKS = sum(d.demandStates.map((s) => s.peak)), ALL_SHORT = d.demandStates.filter((s) => s.shortage)
const ALL_STATES: StateRow[] = REGION_DAY.flatMap((r) => r.states.map((s) => ({ ...s, share: (s.peak / ALL_PEAKS) * 100 })))
/** The same figures for some blocks: demand in place of the peak, and MW in place of MU for `gen` and `energy`. */
function regionIn(r: RegionDay, blocks: number[] | null): RegionDay {
  if (!blocks) return r
  const demand = meanOf(r.curve, blocks).actual, fuels = fuelsIn(r.id, blocks).toSorted((a, b) => b.gen - a.gen), states = demandIn(r.states, blocks), short = states.filter((s) => s.shortage)
  return { ...r, fuels, states, peak: demand, energy: demand, gen: sum(fuels.map((f) => f.gen)), re: sum(fuels.filter((f) => isRe(f.fuel)).map((f) => f.share)), shortage: sum(short.map((s) => s.shortage)), short: short.length }
}
/** Every region, most demand first. */
const regionsIn = (blocks: number[] | null) => (blocks ? REGION_DAY.map((r) => regionIn(r, blocks)).sort((a, b) => b.peak - a.peak) : RANKED)
const statesIn = (blocks: number[] | null) => { if (!blocks) return ALL_STATES; const all = demandIn(ALL_STATES, blocks), total = sum(all.map((s) => s.peak)); return all.map((s) => ({ ...s, share: (s.peak / total) * 100 })) }
const STACK = ALL.map((_, b) => ({ block: b + 1, title: `Block ${b + 1}, ${blockTime(b)}–${blockTime(b + 1)}`, ...Object.fromEntries(REGION_DAY.map((r) => [r.id, r.curve[b].actual])) }))

const stateColumns = (rows: StateRow[], blocks: number[] | null): Column<StateRow>[] => [
  { key: 'state', label: 'State' }, { key: 'region', label: 'Region', kind: 'mono', render: (s) => <span className="region-tag" title={d.REGION_NAME[s.region]} style={tint(s.region)}>{s.region}</span> },
  { key: 'peak', label: blocks ? 'Demand' : 'Peak demand', unit: 'MW', kind: 'num', bar: { max: Math.max(...rows.map((s) => s.peak)), color: (s) => REGION_COLOR[s.region] } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 },
  { key: 'shortage', label: 'Shortage', unit: 'MW', kind: 'num', render: (s) => <span className={s.shortage ? 'tag' : 'tag none'}>{s.shortage ? fmt(s.shortage) : 'Nil'}</span> },
  { key: 'energy', label: 'Energy met', unit: 'MU', kind: 'num', digits: 1 }, ...(blocks ? [] : [{ key: 'load' as const, label: 'Load factor', unit: '%', kind: 'num' as const, digits: 1 }]),
]

/** One card for each region, which opens that region. */
const RegionCards = ({ onOpen, blocks, name }: { onOpen: (r: d.Region) => void; /** Average demand in these blocks, in place of the peak. */ blocks: number[] | null; name: string }) => (
  <div className="region-cards">{regionsIn(blocks).map((r) => (
    <button key={r.id} type="button" style={tint(r.id)} onClick={() => onOpen(r.id)}>
      <span className="rc-head"><i>{r.id}</i>{r.name}<ChevronRight size={15} aria-hidden /></span>
      <span className="rc-peak"><b>{fmt(r.peak)}</b> MW<small>{blocks ? name : `peak at ${r.at}`}</small></span>
      <span className="rc-facts">{[['Generation', fmt(r.gen), blocks ? 'MW' : 'MU'], ['Renewable', fmt(r.re, 1), '%'], ['Demand share', fmt((r.energy / (blocks ? meanOf(ALL, blocks).actual : ALL_ENERGY)) * 100, 1), '%']].map(([k, v, unit]) => <span key={k}>{k}<b>{v} <small>{unit}</small></b></span>)}</span>
    </button>
  ))}</div>
)

/** Each region's energy generated against its energy met. */
const Balance = ({ blocks }: { blocks: number[] | null }) => { const [rows, filter] = useFilter('Demand and generation', regionsIn(blocks), [{ id: 'name', label: 'Region', of: (r) => r.name }]), top = Math.max(...rows.flatMap((r) => [r.energy, r.gen])); return <>{filter}
  <ul className="balance">{rows.map((r) => (
    <li key={r.id} style={tint(r.id)}>
      <h3>{r.name}<span title="Generation minus demand">{fmtSigned(r.gen - r.energy)} {blocks ? 'MW' : 'MU'}</span></h3>
      {([['Demand', r.energy], ['Generation', r.gen]] as const).map(([k, v]) => <p key={k} className={k === 'Demand' ? 'light' : undefined}><span>{k}</span><i aria-hidden><i style={{ width: `${(v / top) * 100}%` }} /></i><b>{fmt(v)}</b></p>)}
    </li>
  ))}</ul>
</> }

/** All India: the five regions side by side. */
function AllRegions({ onOpen }: { onOpen: (r: RegionFilter) => void }) {
  const wide = useMedia('(min-width: 1280px)'), { blocks, name } = useWhen(), on = name && `, ${name}`, states = statesIn(blocks), columns = stateColumns(states, blocks)
  const [show, setShow] = useState<'regions' | 'states'>('regions')
  const toggle = <Segmented label="Compare" value={show} onChange={setShow} options={[{ value: 'regions', label: 'Regions' }, { value: 'states', label: 'States' }]} />
  return (
    <PageBody
      filtersInHeader
      filters={<RegionToggle value="All" onChange={onOpen} />}
      kpis={blocks ? blockFigures(blocks, name) : [
        { label: 'Peak demand met', value: fmt(ALL_TOP.actual), unit: 'MW', sub: `at ${ALL_TOP.time}` },
        { label: 'Energy met', value: fmt(ALL_ENERGY), unit: 'MU' },
        { label: 'Peak shortage', value: fmt(sum(ALL_SHORT.map((s) => s.shortage))), unit: 'MW', tone: ALL_SHORT.length ? 'bad' : 'good', sub: `${ALL_SHORT.length} ${ALL_SHORT.length === 1 ? 'state' : 'states'}` },
        { label: 'Generation', value: fmt(ALL_GEN), unit: 'MU' },
        { label: 'RE share', value: fmt(sum(REGION_DAY.map((r) => (r.re * r.gen) / ALL_GEN)), 1), unit: '%' },
      ]}
      top={<RegionCards onOpen={onOpen} blocks={blocks} name={name} />}
      columns="1fr 1fr"
      panes={[
        { id: 'curve', label: 'Demand', node: <Panel title="Demand of each region through the day"><Chart label="Demand of each region in each block" data={STACK} x="block" unit="MW" marks={blocks} markName={name} series={RANKED.map((r) => ({ key: r.id, name: r.name, color: REGION_COLOR[r.id], type: 'area' }))} /></Panel> },
        { id: 'compare', label: 'Compare', node: show === 'regions' ? <Panel title={`Demand and generation${on}`} unit={blocks ? 'MW' : 'MU'} actions={toggle}><Balance blocks={blocks} /></Panel> : (
          <TablePanel title={`State-wise demand${on}`} actions={toggle} search={wide} rows={states} initialSort={{ key: 'peak', dir: -1 }} roomy columns={wide ? columns : columns.slice(0, 5)} />
        ) },
      ]}
    />
  )
}

/** The region's states, darker with more demand, among their neighbours. The same values are in the list of states. */
function RegionMap({ r, on, setOn }: { r: RegionDay; /** The state pointed at, here or in the list. */ on: string | null; setOn: (state: string | null) => void }) {
  const peaks = Object.fromEntries(r.states.map((s) => [s.state, s.peak])), most = Math.max(...r.states.map((s) => s.peak))
  const mine = r.states.map((s) => s.state).filter((s) => s in STATE_PATHS), boxes = mine.map(boundsOf)
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y)), w = Math.max(...boxes.map((b) => b.x + b.w)) - x, h = Math.max(...boxes.map((b) => b.y + b.h)) - y, pad = Math.max(w, h) * 0.06
  const shown = on ?? r.states.reduce((a, b) => (b.peak > a.peak ? b : a)).state
  return (
    <div className="rg-map">
      <svg viewBox={`${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}`} role="img" aria-label={`Map of the ${r.name} region: peak demand by state`} onPointerLeave={() => setOn(null)}>
        {Object.keys(STATE_PATHS).filter((s) => !mine.includes(s)).map((s) => <path key={s} d={STATE_PATHS[s]} />)}
        {mine.map((s) => <path key={s} d={STATE_PATHS[s]} style={{ fill: `color-mix(in srgb, var(--c) ${Math.round(28 + 72 * (peaks[s] / most))}%, #fff)` }} onPointerEnter={() => setOn(s)} />)}
        <path d={STATE_PATHS[shown]} className="on" />
      </svg>
      <p><span>{!on ? 'Highest demand' : r.peak === r.energy ? 'Demand' : 'Peak demand'}</span><b>{shown}</b>{fmt(peaks[shown])} MW</p>
    </div>
  )
}

/** The region's states, most demand first. */
const StateList = ({ r, on, setOn }: { r: RegionDay; on: string | null; setOn: (state: string | null) => void }) => {
  const states = r.states.toSorted((a, b) => b.peak - a.peak)
  return (
    <ol className="rg-states" style={tint(r.id)} onPointerLeave={() => setOn(null)}>{states.map((s, i) => (
      <li key={s.state} data-on={s.state === on || undefined} onPointerEnter={() => setOn(s.state)}>
        <i aria-hidden>{i + 1}</i>
        <h3>{s.state}{s.shortage > 0 && <span className="tag">Short by {fmt(s.shortage)} MW</span>}<b>{fmt(s.peak)} <small>MW</small></b></h3>
        <span className="st-bar" aria-hidden><i style={{ width: `${(s.peak / states[0].peak) * 100}%` }} /></span>
        <p><span>{fmt(s.share, 1)}% of region</span><span>{fmt(s.energy, 1)} MU met</span>{r.peak !== r.energy && <span>Load factor {fmt(s.load, 1)}%</span>}</p>
      </li>
    ))}</ol>
  )
}

/** One region, in its colour on the map: where it is and its main figures, its day and sources, and its states. */
function OneRegion({ r: day, onOpen }: { r: RegionDay; onOpen: (r: RegionFilter) => void }) {
  const wide = useMedia('(min-width: 1280px)')
  const [on, setOn] = useState<string | null>(null)
  const { blocks, name } = useWhen(), r = regionIn(day, blocks), unit = blocks ? 'MW' : 'MU'
  const facts: [label: string, value: string, unit: string, note: string, color: string, tone?: string][] = [
    ['Energy met', fmt(blocks ? (r.energy * blocks.length) / 4000 : r.energy), 'MU', `${fmt((r.energy / (blocks ? meanOf(ALL, blocks).actual : ALL_ENERGY)) * 100, 1)}% of All India`, REGION_COLOR[r.id]],
    ['Generation', fmt(r.gen), unit, `${fmtSigned(r.gen - r.energy)} vs demand`, C[1]],
    ['Renewable', fmt(r.re, 1), '%', '', '#2E8B57'],
    [blocks ? 'Shortage' : 'Peak shortage', fmt(r.shortage), 'MW', r.short ? `${r.short} ${r.short === 1 ? 'state' : 'states'}` : 'none', r.shortage ? '#D64545' : '#2E8B57', r.shortage ? 'bad' : 'good'],
  ]
  return (
    <PageBody
      filtersInHeader
      filters={<RegionToggle value={r.id} onChange={onOpen} />}
      kpis={[]}
      columns={wide ? 'clamp(290px,21vw,400px) 11fr 9fr' : '250px 1fr 1fr'}
      panes={[
        { id: 'region', label: 'Region', node: (
          <section className="region-hero" style={tint(r.id)} aria-label={`${r.name} region`}>
            <header><i aria-hidden><MapPinned size={18} /></i><div><h2>{r.name} Region</h2><p>{r.states.length} states and union territories</p></div></header>
            <p className="region-peak"><span>{blocks ? 'Demand met' : 'Peak demand met'}</span><b>{fmt(r.peak)}</b> MW <small>{blocks ? name : `at ${r.at}`}</small></p>
            <RegionMap r={r} on={on} setOn={setOn} />
            <dl>{facts.map(([k, v, unit, note, color, tone]) => <div key={k} style={{ '--t': color } as CSSProperties}><dt>{k}</dt><dd className={tone}>{v} <small>{unit}</small></dd>{note && <dd className="note">{note}</dd>}</div>)}</dl>
          </section>
        ) },
        { id: 'day', label: 'Day and sources', node: (
          <div className="region-day">
            <Panel title="Demand through the day"><Chart label="Demand and its forecast" data={r.curve} marks={blocks} markName={name} x="time" unit="MW" domain={['auto', 'auto']} series={[{ key: 'actual', name: 'Demand', color: REGION_COLOR[r.id] }, { key: 'forecast', name: 'Forecast', color: C[4], dashed: true }]} /></Panel>
            <Panel title={`Generation by source${name && `, ${name}`}`} note={`${fmt(r.gw, 1)} GW installed`}>
              <ul className="source-tiles">{r.fuels.map((f) => {
                const [, , Icon, color] = SOURCES.find(([, label]) => label === f.fuel)!
                return (
                  <li key={f.fuel} style={{ '--c': color } as CSSProperties}>
                    <h3><i aria-hidden><Icon size={14} /></i>{f.fuel.replace(' and lignite', '')}<b>{fmt(f.share, 1)}%</b></h3>
                    <span className="st-bar" aria-hidden><i style={{ width: `${f.share}%` }} /></span>
                    <p><b>{fmt(f.gen, blocks ? 0 : 1)}</b> {unit}</p>
                    <small>{fmt(f.gw, 1)} GW, {isRe(f.fuel) ? 'CUF' : 'PLF'} {fmt(f.plf, 1)}%</small>
                  </li>
                )
              })}</ul>
            </Panel>
          </div>
        ) },
        { id: 'states', label: 'States', node: <Panel title={blocks ? `States by demand, ${name}` : 'States by peak demand'}><StateList r={r} on={on} setOn={setOn} /></Panel> },
      ]}
    />
  )
}

/** Region wise Position in full: All India compares the regions, and each region has a page of its own. */
export function Regions() {
  const [region, setRegion] = useState<RegionFilter>('All')
  if (usePhone()) return <RegionWise />
  return region === 'All' ? <AllRegions onOpen={setRegion} /> : <OneRegion key={region} r={REGION_DAY.find((r) => r.id === region)!} onOpen={setRegion} />
}
