import { useState, type CSSProperties, type ReactNode } from 'react'
import { Atom, Droplets, Factory, Flame, Leaf, MapPinned, Sun, Wind, type LucideIcon } from 'lucide-react'
import { C, Chart, Donut, InDialogHeader, Overview, PageBody, Pager, Panel, Segmented, Select, ShareTiles, TablePanel, useWhen, type Column, type Fact } from '../components/index.ts'
import * as d from '../data/index.ts'
import { meanOf } from '../lib/blocks.ts'
import { HZ_BAND } from '../lib/frequency.ts'
import { avg, blockTime, fmt, fmtSigned, sum } from '../lib/format.ts'
import { useBlock, useCompact, useMedia, usePhone } from '../lib/hooks.ts'
import { useTarget } from '../lib/target.ts'
import { Dial, Tanks } from '../mobile/kit.tsx'

const REGION_OPTIONS = [{ value: 'All' as const, label: 'All India' }, ...d.REGIONS.map((r) => ({ value: r, label: r }))]
export type RegionFilter = d.Region | 'All'
/** The third level of navigation: at the left end of the line with the pickers, or in the page on phones. */
function PageTabs<T extends string>(props: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return usePhone() ? <Segmented {...props} /> : <InDialogHeader><Segmented variant="pages" {...props} /></InDialogHeader>
}
/** Each region's colour, on the map and in tables. */
export const REGION_COLOR: Record<d.Region, string> = { NR: '#2F6690', WR: '#C8642B', SR: 'var(--region-sr, #2B7A6B)', ER: '#75559F', NER: '#B23A6B' }
export const SOURCES = [['thermal', 'Coal and lignite', Factory, C[4]], ['solar', 'Solar', Sun, C[1]], ['wind', 'Wind', Wind, C[3]], ['hydro', 'Hydro', Droplets, C[2]], ['nuclear', 'Nuclear', Atom, '#7C6BC4'], ['gas', 'Gas', Flame, C[0]]] as const
export const RegionToggle = ({ value, onChange }: { value: RegionFilter; onChange: (r: RegionFilter) => void }) => <PageTabs label="Region" options={REGION_OPTIONS} value={value} onChange={onChange} />
const inRegion = <R extends { region: string }>(rows: R[], r: RegionFilter) => (r === 'All' ? rows : rows.filter((x) => x.region === r))
const peakOf = <R extends { time: string }>(rows: R[], v: (r: R) => number) => rows.reduce((a, b) => (v(b) > v(a) ? b : a))

export const POWER = d.demandCurve('All').map(({ time, actual }, i) => {
  const { time: _, ...sources } = d.generationCurve[i]
  return { time, block: i + 1, title: `Block ${i + 1}, ${blockTime(i)}–${blockTime(i + 1)}`, actual, generation: sum(Object.values(sources)), frequency: d.frequencyCurve[i] }
})
/** Six equal MW bins, in whole 10,000s, centred on the middle of the day's range. */
const POWER_TICKS = (() => {
  const all = POWER.flatMap((p) => [p.actual, p.generation])
  const low = Math.min(...all), high = Math.max(...all)
  for (let step = 20000; ; step += 10000) {
    const centre = Math.round((low + high) / 2 / step) * step
    if (low >= centre - 3 * step && high <= centre + 3 * step) return [-3, -2, -1, 0, 1, 2, 3].map((i) => centre + i * step)
  }
})()
/**
 * CERC limits. Grid Code 2023, regulation 30(1): reference 50.000 Hz, allowable band 49.900-50.050 Hz.
 * DSM Regulations 2024, regulation 8: deviation charges change again at 50.10 Hz.
 */
const HZ = { unit: 'Hz', digits: 2, domain: [49.85, 50.15] as [number, number], ticks: [49.85, 49.9, 49.95, 50, 50.05, 50.1, 50.15], centre: 50, band: HZ_BAND, bandName: 'CERC band' }
/** MW on the left, Hz on the right. Both have six equal bins, so one set of grid lines serves both and 50 Hz is the centre line. */
export const PowerChart = ({ frequency = true, marks, markName }: { /** Blocks to tint. */ marks?: number[] | null; markName?: string; /** Also draw grid frequency and its band. Without it the axis runs on, block 1 to 96. */ frequency?: boolean }) => (
  <Chart label={frequency ? 'Demand, generation and grid frequency' : 'Demand and generation'} data={POWER} x="block" continuous={!frequency} marks={marks} markName={markName} unit="MW" domain={[POWER_TICKS[0], POWER_TICKS[6]]} ticks={POWER_TICKS} right={frequency ? HZ : undefined} series={[
    { key: 'actual', name: 'Demand', color: C[0] }, { key: 'generation', name: 'Generation', color: C[1] }, ...(frequency ? [{ key: 'frequency', name: 'Grid frequency', color: C[2], right: true }] : []),
  ]} />
)
/** The bins the day reaches into, and no empty ones. */
const DAY_TICKS = (() => {
  const all = POWER.flatMap((p) => [p.actual, p.generation]), step = POWER_TICKS[1] - POWER_TICKS[0]
  return POWER_TICKS.filter((t) => t > Math.min(...all) - step && t < Math.max(...all) + step)
})()
const PEAK = peakOf(POWER, (p) => p.actual), IN_BAND = POWER.filter((p) => p.frequency >= HZ_BAND[0] && p.frequency <= HZ_BAND[1]).length
/** The same day on the landing page: power, and frequency in a plot of its own, so that no line crosses another it has nothing to do with. */
export const PowerDay = () => (
  <div className="power-day">
    <section><h3>Demand and generation<small>Peak at {PEAK.time}</small></h3>
      <Chart label="Demand and generation" data={POWER} x="time" unit="MW" domain={[DAY_TICKS[0], DAY_TICKS.at(-1)!]} ticks={DAY_TICKS} refY={{ y: PEAK.actual, label: `Peak ${fmt(PEAK.actual)} MW` }} series={[{ key: 'actual', name: 'Demand', color: C[0], type: 'soft' }, { key: 'generation', name: 'Generation', color: C[1] }]} />
    </section>
    <section><h3>Grid frequency, Hz<small>In band {IN_BAND} of 96 blocks</small></h3>
      <Chart label="Grid frequency" data={POWER} x="time" unit="Hz" digits={2} domain={[49.85, 50.1]} ticks={[HZ_BAND[0], 50, HZ_BAND[1]]} band={HZ_BAND} series={[{ key: 'frequency', name: 'Grid frequency', color: C[2] }]} />
    </section>
  </div>
)
/** All India in some blocks, as key figures: their averages. */
export function blockFigures(blocks: number[], name: string) {
  const { actual, generation, frequency } = meanOf(POWER, blocks), { solar, wind, hydro } = meanOf(d.generationCurve, blocks), gap = generation - actual
  return [
    { label: 'Demand', value: fmt(actual), unit: 'MW', sub: blocks.length > 1 ? `average, ${name}` : name }, { label: 'Generation', value: fmt(generation), unit: 'MW' },
    { label: gap < 0 ? 'Deficit' : 'Surplus', value: fmt(Math.abs(gap)), unit: 'MW', tone: gap < 0 ? 'bad' as const : 'good' as const, sub: 'generation against demand' },
    { label: 'Frequency', value: fmt(frequency, 2), unit: 'Hz' }, { label: 'RE share', value: fmt(((solar + wind + hydro) / generation) * 100, 1), unit: '%', sub: 'solar, wind, hydro' },
  ]
}
const sourceCurves = new Map<RegionFilter, SourceCurve[]>()
/** Output of each source in each block, MW. A region's curve = the all-India shape scaled to the region's share of each source. */
function curveOf(region: RegionFilter) {
  let curve = sourceCurves.get(region)
  if (!curve) {
    const parts = d.fuelsOf(region).map((f) => [sourceOf(f.fuel)[0], f.gen / d.fuels.find((x) => x.fuel === f.fuel)!.gen] as const)
    curve = POWER.map(({ block, title }, b) => {
      const day = d.blockSnapshot(b).generation as Record<string, number>, each = parts.map(([key, part]) => [key, Math.round(day[key] * part)] as const)
      return { block, title, total: sum(each.map(([, mw]) => mw)), ...Object.fromEntries(each) } as SourceCurve
    })
    sourceCurves.set(region, curve)
  }
  return curve
}
/** Each source of a region. `gen` is MU over the day, or the average MW in some blocks, and `plf` goes with it. */
export function fuelsIn(region: RegionFilter, blocks: number[] | null) {
  if (!blocks) return d.fuelsOf(region)
  const at = meanOf(curveOf(region), blocks)
  return d.fuelsOf(region).map((f) => { const gen = at[sourceOf(f.fuel)[0]] ?? 0; return { ...f, gen, share: (gen / at.total) * 100, plf: gen / (f.gw * 10) } })
}
/** States with the average demand in some blocks in place of the peak: each keeps its part of its region's demand. */
export const demandIn = <S extends (typeof d.demandStates)[number]>(states: S[], blocks: number[] | null): S[] => !blocks ? states : d.REGIONS.flatMap((r) => {
  const part = meanOf(d.demandCurve(r), blocks).actual / sum(d.demandStates.filter((s) => s.region === r).map((s) => s.peak))
  return states.filter((s) => s.region === r).map((s) => ({ ...s, peak: s.peak * part, shortage: Math.round(s.shortage * part), energy: (s.peak * part * blocks.length) / 4000 }))
})
/** A day's MU of solar, wind or hydro as the average MW in some blocks, by the all-India shape. */
const mwIn = (mu: number, key: 'solar' | 'wind' | 'hydro', blocks: number[]) => { const day = d.generationCurve.map((g) => g[key]); return ((mu * 1000) / 24) * (avg(blocks.map((b) => day[b])) / avg(day)) }
export const isRe = (fuel: string) => fuel === 'Solar' || fuel === 'Wind' || fuel === 'Hydro'
/** Solar, wind and hydro as a share of all generation, %. */
export const RE_SHARE = sum(d.fuels.filter((f) => isRe(f.fuel)).map((f) => f.share))
/** The day's solar, wind and hydro energy in one region, MU. */
const reOf = (r: d.Region) => {
  const states = d.reStates.filter((s) => s.region === r)
  return [sum(states.map((s) => s.solarGen)), sum(states.map((s) => s.windGen ?? 0)), sum(d.hydroCurve.map((h) => h[r])) / 4000]
}
/** Dark to light by rank. One hue, because orange, green and blue mean solar, wind and hydro. */
const REGION_SHADES = ['#24494F', '#4B7F87', '#73A1A8', '#A6C6CA', '#D5E4E6']
const reByRegion = (blocks: number[] | null) => d.REGIONS.map((r) => { const [solar, wind, hydro] = reOf(r); return { label: d.REGION_NAME[r], value: blocks ? mwIn(solar, 'solar', blocks) + mwIn(wind, 'wind', blocks) + mwIn(hydro, 'hydro', blocks) : solar + wind + hydro } }).sort((a, b) => b.value - a.value).map((r, i) => ({ ...r, color: REGION_SHADES[i] }))
export const RE_BY_SOURCE = ([['Solar', 'solar', C[1], Sun], ['Wind', 'wind', C[3], Wind], ['Hydro', 'hydro', C[2], Droplets]] as const).map(([label, key, color, icon], i) => {
  const fuel = d.fuels.find((f) => f.fuel === label)!
  const day = d.generationCurve.map((g) => g[key]), peak = Math.max(...day), block = day.indexOf(peak)
  const facts: Fact[] = [['Peak', fmt(peak), 'MW', `Block ${block + 1}, ${blockTime(block)}`], ['Installed', fmt(fuel.gw), 'GW'], ['CUF', fmt(fuel.plf, 1), '%']]
  return { label, color, icon, facts, value: sum(d.REGIONS.map((r) => reOf(r)[i])) }
})
/** The same in some blocks, in MW. */
const reBySource = (blocks: number[] | null) => !blocks ? RE_BY_SOURCE : RE_BY_SOURCE.map((s) => {
  const key = s.label.toLowerCase() as 'solar', value = mwIn(s.value, key, blocks), top = blocks.reduce((a, b) => (d.generationCurve[b][key] > d.generationCurve[a][key] ? b : a))
  return { ...s, value, facts: [['Peak', fmt(d.generationCurve[top][key]), 'MW', `Block ${top + 1}, ${blockTime(top)}`], s.facts[1], ['CUF', fmt(value / (d.fuels.find((f) => f.fuel === s.label)!.gw * 10), 1), '%']] as Fact[] }
})
type ReBlock = { time: string; solar: number; wind: number; hydro: number }
const ReCurve = ({ data, marks, markName }: { data: ReBlock[]; marks: number[] | null; markName: string }) => <Chart label="Solar, wind and hydro generation" data={data} marks={marks} markName={markName} x="time" unit="MW" series={[{ key: 'wind', name: 'Wind', color: C[3], type: 'area' }, { key: 'hydro', name: 'Hydro', color: C[2], type: 'area' }, { key: 'solar', name: 'Solar', color: C[1], type: 'area' }]} />

/** Solar, wind and hydro keep their colours; the rest are grey. */
const sourceOf = (fuel: string) => SOURCES.find(([, label]) => label === fuel)!
function SourceName({ fuel }: { fuel: string }) {
  const [, , Icon, color] = sourceOf(fuel)
  return <span className="src-name" style={{ '--c': color } as CSSProperties}><i aria-hidden><Icon size={15} /></i>{fuel}{isRe(fuel) && <abbr title="Renewable">RE</abbr>}</span>
}

/** Demand Supply Position in full: All India on one page. Phones have that as their section page, so they get the regions. */
export const Power = () => (usePhone() ? <RegionWise /> : <AllIndia />)

/** For phones: demand, sources and states of All India or of one region. Wider screens have Regions.tsx. */
export function RegionWise() {
  const [region, setRegion] = useState<RegionFilter>('All')
  const curve = d.demandCurve(region), { blocks, name } = useWhen(), on = name && `, ${name}`, unit = blocks ? 'MW' : 'MU'
  const listed = demandIn(inRegion(d.demandStates, region), blocks), allPeaks = sum(listed.map((s) => s.peak))
  /** Share is of the states listed. Load factor is the average load against the peak. */
  const states = listed.map((s) => ({ ...s, share: (s.peak / allPeaks) * 100, load: ((s.energy * 1000) / 24 / s.peak) * 100 }))
  const fuels = fuelsIn(region, blocks)
  const short = states.filter((s) => s.shortage).length
  const peak = peakOf(curve, (r) => r.actual)
  const shortage = sum(states.map((s) => s.shortage))
  const curves = (
    <Panel title="Demand through the day" note={`Peak ${fmt(peak.actual)} MW at ${peak.time}`}>
      <Chart label="Demand and its forecast" data={curve} marks={blocks} markName={name} x="time" unit="MW" domain={['auto', 'auto']} series={[{ key: 'actual', name: 'Demand', color: C[0] }, { key: 'forecast', name: 'Forecast', color: C[1], dashed: true }]} />
    </Panel>
  )
  const source = (
    <TablePanel title={`Source-wise generation${on}`} roomy search={false} rows={fuels} initialSort={{ key: 'gen', dir: -1 }} columns={[
      { key: 'fuel', label: 'Source', render: (f) => <SourceName fuel={f.fuel} /> }, { key: 'gw', label: 'Installed', unit: 'GW', kind: 'num', digits: 1 }, { key: 'gen', label: 'Generation', unit, kind: 'num', digits: blocks ? 0 : 1 }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1, bar: { max: 100, color: (f) => sourceOf(f.fuel)[3] } }, { key: 'plf', label: 'PLF/CUF', unit: '%', kind: 'num', digits: 1 },
    ]} />
  )
  const demand = { id: 'states', label: 'Demand', node: (
    <TablePanel title={`State-wise demand${on}`} roomy rows={states} initialSort={{ key: 'peak', dir: -1 }} columns={[
      { key: 'state', label: 'State' }, { key: 'region', label: 'Region', kind: 'mono', render: (s) => <span className="region-tag" title={d.REGION_NAME[s.region]} style={{ '--c': REGION_COLOR[s.region] } as CSSProperties}>{s.region}</span> },
      { key: 'peak', label: blocks ? 'Demand' : 'Peak demand', unit: 'MW', kind: 'num', bar: { max: Math.max(...states.map((s) => s.peak)), color: (s) => REGION_COLOR[s.region] } }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 },
      { key: 'shortage', label: 'Shortage', unit: 'MW', kind: 'num', render: (s) => <span className={s.shortage ? 'tag' : 'tag none'}>{s.shortage ? fmt(s.shortage) : 'Nil'}</span> }, { key: 'energy', label: 'Energy met', unit: 'MU', kind: 'num', digits: 1 }, ...(blocks ? [] : [{ key: 'load' as const, label: 'Load factor', unit: '%', kind: 'num' as const, digits: 1 }]),
    ]} />
  ) }
  return (
    <PageBody
      filters={<RegionToggle value={region} onChange={setRegion} />}
      kpis={[
        blocks ? { label: 'Demand met', value: fmt(allPeaks), unit: 'MW', sub: name } : { label: 'Peak demand met', value: fmt(peak.actual), unit: 'MW', sub: `at ${peak.time}` },
        { label: 'Energy met', value: fmt(sum((blocks ? blocks.map((b) => curve[b]) : curve).map((c) => c.actual)) / 4000), unit: 'MU' },
        { label: blocks ? 'Shortage' : 'Peak shortage', value: fmt(shortage), unit: 'MW', tone: shortage ? 'bad' : 'good', sub: `${short} ${short === 1 ? 'state' : 'states'}` },
        { label: 'Generation', value: fmt(sum(fuels.map((f) => f.gen))), unit },
        { label: 'RE share', value: fmt(sum(fuels.filter((f) => isRe(f.fuel)).map((f) => f.share)), 1), unit: '%', sub: 'solar, wind, hydro' },
      ]}
      panes={[{ id: 'source', label: 'Generation', node: source }, demand, { id: 'curve', label: 'Curve', node: curves }]}
    />
  )
}

type Level = 'region' | 'state' | 'unit'
type Group = { name: string; region: d.Region }
/** Toggle from regions to states to single units (reservoirs or plants), with a region and a state to narrow by. */
function useLevels<U extends { region: d.Region; state: string }, G extends Group>(name: string, unit: string, units: U[], byState: G[], /** Where a search result for one unit leads. */ path: string) {
  const [level, setLevel] = useState<Level>('region')
  const [region, setRegion] = useState<RegionFilter>('All')
  const [state, setState] = useState('All')
  const states = inRegion(byState, region)
  useTarget(path, (t) => { setLevel('unit'); setRegion('All'); setState(t.id) })
  return {
    level, states,
    /** What the figures cover: the state or region picked, or All India. */
    place: state !== 'All' ? state : region !== 'All' ? d.REGION_NAME[region] : 'All India',
    /** The units behind what is shown. Region and state are 'All' at the levels that do not offer them. */
    scope: inRegion(units, region).filter((u) => state === 'All' || u.state === state),
    drill: (g: Group) => {
      setRegion(g.region)
      if (level === 'region') return setLevel('state')
      setState(g.name)
      setLevel('unit')
    },
    filters: <>
      <Segmented label={name} value={level} onChange={(l) => { setLevel(l); setRegion('All'); setState('All') }} options={[{ value: 'region', label: 'Region' }, { value: 'state', label: 'State' }, { value: 'unit', label: unit }]} />
      {level !== 'region' && <Select label="Region" value={region} onChange={(r) => { setRegion(r); setState('All') }} options={[{ value: 'All', label: 'All regions' }, ...d.REGIONS.map((r) => ({ value: r, label: d.REGION_NAME[r] }))]} />}
      {level === 'unit' && <Select label="State" value={state} onChange={setState} options={[{ value: 'All', label: 'All states' }, ...states.map((s) => ({ value: s.name, label: s.name })).sort((a, b) => a.label.localeCompare(b.label))]} />}
    </>,
  }
}

export const reservoirsByRegion = d.reservoirBy('region').map((r) => ({ ...r, name: d.REGION_NAME[r.region] }))
const reservoirsByState = d.reservoirBy('state')

/** Red hatching from the water up to the 10-year normal: the water that is missing. */
const Shortfall = ({ pct, normal }: { pct: number; normal: number }) => (pct < normal ? <i className="shortfall" style={{ bottom: `${pct}%`, height: `${normal - pct}%` }} /> : null)
const WaterLegend = () => <ul className="legend water-legend"><li><i className="wet" />Storage</li><li><i className="normal" />10-year normal</li><li><i className="shortfall" />Shortfall</li></ul>

/** Everything in view as one reservoir behind a dam, filled to its share of capacity. The wall is the scale. */
function Dam({ place, live, cap, normal, below, count }: { place: string; live: number; cap: number; normal: number; below: number; count: number }) {
  const pct = (live / cap) * 100, off = pct - normal
  return (
    <Panel title={place} className="dam-panel">
      <p className="dam-figure"><b>{fmt(live, live < 10 ? 2 : 1)}</b> BCM <span>live storage, of {fmt(cap, cap < 10 ? 2 : 1)} BCM capacity</span></p>
      <div className="dam" role="img" aria-label={`${place}: ${fmt(pct, 1)}% full. 10-year normal ${fmt(normal, 1)}%.`}>
        <div className="dam-basin">
          <div className="dam-water" style={{ height: `${pct}%` }}><svg viewBox="0 0 400 10" preserveAspectRatio="none"><path d="M0 5Q25 0 50 5T100 5T150 5T200 5T250 5T300 5T350 5T400 5V10H0Z" /></svg></div>
          <Shortfall pct={pct} normal={normal} />
        </div>
        <svg className="dam-bank" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 12C7 20 6 36 12 50S20 78 38 88S74 95 100 96V100H0Z" /></svg>
        <div className="dam-basin"><em style={{ bottom: `${normal}%` }}><span>Normal {fmt(normal, 1)}%</span></em><strong style={{ bottom: `${pct}%` }}>{fmt(pct, 1)}% full</strong></div>
        <div className="dam-wall"><div>{[0, 25, 50, 75, 100].map((t) => <span key={t} style={{ bottom: `${t}%` }}>{t}</span>)}</div></div>
      </div>
      <dl className="dam-facts">
        <div style={{ '--t': off < 0 ? '#D64545' : '#2E8B57' } as CSSProperties}><dt>Vs 10-year normal</dt><dd className={off < 0 ? 'bad' : 'good'}>{fmtSigned(off)} <small>points</small></dd></div>
        <div style={{ '--t': below ? '#D98A1F' : '#2E8B57' } as CSSProperties}><dt>Below normal</dt><dd>{below} <small>of {count}<span> {count === 1 ? 'reservoir' : 'reservoirs'}</span></small></dd></div>
      </dl>
    </Panel>
  )
}

type TankRow = { name: string; pct: number; normal: number; departure: number; live: number }
/** One tank each, largest storage first. With `onOpen`, a tank opens what is inside it. */
function WaterTanks<R extends TankRow>({ rows, onOpen }: { rows: R[]; onOpen?: (r: R) => void }) {
  return (
    <ul className="tanks">{rows.toSorted((a, b) => b.live - a.live).map((r) => {
      const tank = <>
        <span className="tank-head"><b>{fmt(r.pct, 1)}%</b><small className={r.departure < 0 ? 'bad' : 'good'}>{fmtSigned(r.departure)}<span className="sr"> points against the 10-year normal</span></small></span>
        <span className="tank" aria-hidden><i className="wet" style={{ height: `${r.pct}%` }} /><Shortfall pct={r.pct} normal={r.normal} /><i className="normal" style={{ bottom: `${r.normal}%` }} /></span>
        <span className="tank-name" title={r.name}>{r.name}</span><small>{fmt(r.live, 2)} BCM</small>
      </>
      return <li key={r.name}>{onOpen ? <button type="button" onClick={() => onOpen(r)}>{tank}</button> : <div>{tank}</div>}</li>
    })}</ul>
  )
}

const STORAGE_COLUMNS = [
  { key: 'pct', label: 'Storage', unit: '% of capacity', kind: 'num', digits: 1, bar: { max: 100, color: () => C[2], mark: (r) => r.normal } }, { key: 'normal', label: '10-year normal', unit: '% of capacity', kind: 'num', digits: 1 }, { key: 'departure', label: 'Vs normal', unit: '% points', kind: 'signed', digits: 1 },
  { key: 'live', label: 'Live storage', unit: 'BCM', kind: 'num', digits: 2 }, { key: 'cap', label: 'Capacity', unit: 'BCM', kind: 'num', digits: 2 },
] satisfies Column<TankRow & { cap: number }>[]

function Reservoir() {
  const { level, place, states, scope, drill, filters } = useLevels('Reservoir level', 'Reservoir', d.reservoirs, reservoirsByState, '#/atlas/reservoir')
  const phone = usePhone(), compact = useCompact()
  const live = sum(scope.map((r) => r.live)), cap = sum(scope.map((r) => r.cap))
  const normal = sum(scope.map((r) => r.normal * r.cap)) / cap
  const below = scope.filter((r) => r.departure < 0).length
  const groups = (level === 'region' ? reservoirsByRegion : states).map((g) => ({ ...g, departure: g.pct - g.normal }))
  const units = scope.map((r) => ({ ...r, name: r.reservoir }))
  const label = { region: 'Region', state: 'State', unit: 'Reservoir' }[level]
  const title = `${label}-wise storage`
  const tanks = level === 'unit' ? <WaterTanks key="unit" rows={units} /> : <WaterTanks key={level} rows={groups} onOpen={drill} />
  const table = level === 'unit' ? (
    <TablePanel key="unit" title="Reservoir details" roomy search={false} rows={units} initialSort={{ key: 'live', dir: -1 }} columns={[
      { key: 'name', label }, { key: 'state', label: 'State' }, ...STORAGE_COLUMNS, { key: 'level', label: 'Level', unit: 'm', kind: 'num', digits: 2 }, { key: 'frl', label: 'FRL', unit: 'm', kind: 'num', digits: 2 },
    ]} />
  ) : (
    <TablePanel key={level} title={`${label} details`} roomy search={false} rows={groups} initialSort={{ key: 'live', dir: -1 }} onOpen={drill} openLabel={level === 'region' ? 'View states' : 'View reservoirs'} columns={[
      { key: 'name', label }, ...STORAGE_COLUMNS, { key: 'reservoirs', label: 'Reservoirs', kind: 'num' }, { key: 'below', label: 'Below normal', kind: 'num' },
    ]} />
  )
  if (!compact && !phone) return (
    <div className="water-page">
      <Dam place={place} live={live} cap={cap} normal={normal} below={below} count={scope.length} />
      <Panel title={title} className="tanks-panel" actions={<><WaterLegend />{filters}</>}>{tanks}</Panel>
      {table}
    </div>
  )
  return (
    <PageBody
      filtersBelow
      filters={filters}
      kpis={[
        { label: 'Live storage', value: fmt(live, 1), unit: 'BCM', sub: `of ${fmt(cap, 1)} BCM` },
        { label: 'Storage', value: fmt((live / cap) * 100, 1), unit: '% of capacity' },
        { label: '10-year normal', value: fmt(normal, 1), unit: '% of capacity' },
        { label: 'Below normal', value: fmt(below), unit: 'reservoirs', sub: `of ${scope.length}` },
      ]}
      panes={[{ id: 'storage', label: 'Storage', node: <Panel title={title} className="tanks-panel" actions={<WaterLegend />}>{tanks}</Panel> }, { id: 'level', label: 'Details', node: table }]}
    />
  )
}

const toneOf = (status: string) => COAL_TONES.find(([s]) => s === status)![1]
/** A power plant's coal bunker, filled to its share of normative stock. Full at 100%. */
const Bunker = ({ pct }: { pct: number }) => (
  <span className="bunker" aria-hidden><span><i style={{ height: `${Math.min(100, pct)}%` }}><svg viewBox="0 0 120 8" preserveAspectRatio="none"><path d="M0 8V5Q5 0 11 4Q17 1 24 5Q31 -1 39 4Q45 2 51 5Q58 0 66 4Q72 1 79 5Q86 0 93 4Q99 2 105 5Q112 0 120 4V8Z" /></svg></i></span></span>
)
const CoalLegend = () => <ul className="legend water-legend">{COAL_TONES.map(([status, color]) => <li key={status}><i style={{ background: color }} />{status}</li>)}</ul>
/** One segment for each plant, critical first. */
const PlantBar = ({ plants }: { plants: d.CoalPlant[] }) => <span className="plant-bar" aria-hidden>{COAL_TONES.flatMap(([status, color]) => plants.filter((p) => p.status === status).map((p) => <i key={p.plant} style={{ background: color }} />))}</span>

/** All the coal in view: its share of normative, how many days it lasts, and how its plants stand. */
function CoalYard({ place, plants }: { place: string; plants: d.CoalPlant[] }) {
  const [stock, norm, req] = (['stock', 'norm', 'req'] as const).map((k) => sum(plants.map((p) => p[k])))
  const pct = (stock / norm) * 100, days = stock / req, target = norm / req
  const mt = (kt: number) => fmt(kt / 1000, kt < 10000 ? 2 : 1)
  return (
    <Panel title={place} className="dam-panel">
      <p className="dam-figure"><b>{mt(stock)}</b> Mt <span>coal stock, of {mt(norm)} Mt normative</span></p>
      <div className="yard" role="img" aria-label={`${place}: coal stock is ${fmt(pct)}% of normative.`}>
        <Bunker pct={pct} />
        <strong style={{ bottom: `${Math.min(100, pct)}%` }}>{fmt(pct)}% of normative</strong>
        <div className="yard-scale">{[0, 25, 50, 75, 100].map((t) => <span key={t} style={{ bottom: `${t}%` }}>{t}</span>)}</div>
      </div>
      <section className="burn">
        <h3><b>{fmt(days, 1)}</b> days of stock <small>norm {fmt(target, 1)}</small></h3>
        <div aria-hidden>{Array.from({ length: Math.ceil(Math.max(days, target)) }, (_, i) => <i key={i} style={{ '--on': `${Math.min(1, Math.max(0, days - i)) * 100}%` } as CSSProperties} />)}</div>
      </section>
      <section className="burn">
        <h3><b>{plants.length}</b> {plants.length === 1 ? 'plant' : 'plants'}</h3>
        <PlantBar plants={plants} />
        <ul className="plant-key">{COAL_TONES.map(([status, color]) => <li key={status}><i style={{ background: color }} />{status} <b>{plants.filter((p) => p.status === status).length}</b></li>)}</ul>
      </section>
    </Panel>
  )
}

type BunkerRow = { name: string; pct: number; days: number; status: string; /** The plants behind a region or state. A single plant shows its status instead. */ of?: d.CoalPlant[] }
/** One bunker each, furthest below normative first. With `onOpen`, a bunker opens what is inside it. */
function CoalBunkers<R extends BunkerRow>({ rows, onOpen }: { rows: R[]; onOpen?: (r: R) => void }) {
  return (
    <ul className="tanks bunkers">{rows.toSorted((a, b) => a.pct - b.pct).map((r) => {
      const critical = r.of?.filter((p) => p.status === 'Critical').length
      const bunker = <>
        <span className="tank-head"><b>{fmt(r.pct)}%</b><small>{fmt(r.days, 1)} days</small></span>
        <Bunker pct={r.pct} />
        <span className="tank-name" title={r.name}>{r.name}</span>
        {r.of ? <><PlantBar plants={r.of} /><small className={critical ? 'bad' : undefined}>{critical} of {r.of.length} critical</small></> : <small className="plant-status"><i style={{ background: toneOf(r.status) }} />{r.status}</small>}
      </>
      return <li key={r.name}>{onOpen ? <button type="button" onClick={() => onOpen(r)}>{bunker}</button> : <div>{bunker}</div>}</li>
    })}</ul>
  )
}

const COAL_COLUMNS = [
  { key: 'pct', label: 'Of normative', unit: '%', kind: 'num', bar: { max: 100, color: (r) => toneOf(r.status) } }, { key: 'days', label: 'Days of stock', unit: 'days', kind: 'num', digits: 1 }, { key: 'stock', label: 'Stock', unit: "'000 t", kind: 'num' },
  { key: 'req', label: 'Requirement', unit: "'000 t/day", kind: 'num', digits: 1 }, { key: 'mw', label: 'Capacity', unit: 'MW', kind: 'num' },
] satisfies Column<Pick<d.CoalPlant, 'pct' | 'days' | 'stock' | 'req' | 'mw' | 'status'>>[]
export const coalByRegion = d.coalBy('region').map((r) => ({ ...r, name: d.REGION_NAME[r.region] }))
const byState = d.coalBy('state')

function Coal() {
  const { level, place, states, scope, drill, filters } = useLevels('Coal availability level', 'Plant', d.coalPlants, byState, '#/atlas/plants')
  const phone = usePhone(), compact = useCompact()
  const [stock, norm, req] = (['stock', 'norm', 'req'] as const).map((k) => sum(scope.map((p) => p[k])))
  const critical = scope.filter((p) => p.status === 'Critical').length
  const groups = level === 'region' ? coalByRegion.map((g) => ({ ...g, of: d.coalPlants.filter((p) => p.region === g.region) })) : states.map((g) => ({ ...g, of: d.coalPlants.filter((p) => p.state === g.name) }))
  const label = { region: 'Region', state: 'State', unit: 'Plant' }[level]
  const title = `${label}-wise coal stock`
  const bunkers = level === 'unit' ? <CoalBunkers key="unit" rows={scope.map((p) => ({ ...p, name: p.plant }))} /> : <CoalBunkers key={level} rows={groups} onOpen={drill} />
  const table = level === 'unit' ? (
    <TablePanel key="plant" title="Plant details" roomy search={false} rows={scope.map((p) => ({ ...p, critical: p.status === 'Critical' ? p.status : null }))} initialSort={{ key: 'pct', dir: 1 }} columns={[{ key: 'plant', label: 'Plant' }, { key: 'state', label: 'State' }, ...COAL_COLUMNS, { key: 'critical', label: 'Status', kind: 'badge' }]} />
  ) : (
    <TablePanel key={level} title={`${label} details`} roomy search={false} rows={groups} initialSort={{ key: 'pct', dir: 1 }} onOpen={drill} openLabel={level === 'region' ? 'View states' : 'View plants'}
      columns={[{ key: 'name', label }, ...COAL_COLUMNS, { key: 'plants', label: 'Plants', kind: 'num' }, { key: 'critical', label: 'Critical plants', kind: 'num' }]} />
  )
  if (!compact && !phone) return (
    <div className="water-page">
      <CoalYard place={place} plants={scope} />
      <Panel title={title} className="tanks-panel" actions={<><CoalLegend />{filters}</>}>{bunkers}</Panel>
      {table}
    </div>
  )
  return (
    <PageBody
      filtersBelow
      filters={filters}
      kpis={[
        { label: 'Coal stock', value: fmt(stock / 1000, 1), unit: 'Mt' },
        { label: 'Of normative stock', value: fmt((stock / norm) * 100), unit: '%' },
        { label: 'Days of stock', value: fmt(stock / req, 1), unit: 'days' },
        { label: 'Critical plants', value: fmt(critical), tone: critical ? 'bad' : 'good', sub: `of ${scope.length} plants` },
      ]}
      panes={[{ id: 'normative', label: 'Stock', node: <Panel title={title} className="tanks-panel" actions={<CoalLegend />}>{bunkers}</Panel> }, { id: 'table', label: 'Details', node: table }]}
    />
  )
}

/** Reservoirs and coal in one full view; a link to either opens on it. */
export function Stocks({ open }: { open: string }) {
  const [tab, setTab] = useState(open === 'coal' ? 'coal' : 'reservoir')
  return (
    <>
      <PageTabs label="View" value={tab} onChange={setTab} options={[{ value: 'reservoir', label: 'Reservoir Level' }, { value: 'coal', label: 'Coal Availability' }]} />
      {tab === 'coal' ? <Coal /> : <Reservoir />}
    </>
  )
}

/** Solar, wind and hydro of each state in one row. Hydro counts the listed stations only, so it is below the regional total. */
const RE_STATES = [...new Set([...d.reStates, ...d.hydroStations].map((r) => r.state))].map((state) => {
  const re = d.reStates.find((r) => r.state === state), stations = d.hydroStations.filter((h) => h.state === state)
  const solar = re?.solarGen ?? null, wind = re?.windGen ?? null, hydro = stations.length ? sum(stations.map((h) => h.gen)) : null
  return { state, region: (re ?? stations[0]).region, mw: (re?.solarMW ?? 0) + (re?.windMW ?? 0) + sum(stations.map((h) => h.mw)), solar, wind, hydro, total: (solar ?? 0) + (wind ?? 0) + (hydro ?? 0) }
})
/** The states with the average MW in some blocks in place of MU. */
const reStatesIn = (region: RegionFilter, blocks: number[] | null) => inRegion(RE_STATES, region).map((s) => {
  if (!blocks) return s
  const [solar, wind, hydro] = (['solar', 'wind', 'hydro'] as const).map((k) => (s[k] === null ? null : mwIn(s[k], k, blocks)))
  return { ...s, solar, wind, hydro, total: (solar ?? 0) + (wind ?? 0) + (hydro ?? 0) }
})
/** One bar in three colours: solar, wind, hydro. */
const reSplit = ({ solar, wind, total }: (typeof RE_STATES)[number]) => {
  const a = pctOf(solar ?? 0, total), b = a + pctOf(wind ?? 0, total)
  return `linear-gradient(90deg, ${C[1]} ${a}%, ${C[3]} ${a}% ${b}%, ${C[2]} ${b}%)`
}
const ReLegend = () => <ul className="legend">{RE_BY_SOURCE.map((s) => <li key={s.label}><i style={{ color: s.color }} />{s.label}</li>)}</ul>

/** Every source, or solar, wind and hydro in more depth, which the link id `sources` opens on. */
export function SourceWise({ open }: { open: string }) {
  const [view, setView] = useState<'all' | 're'>(open === 'sources' ? 're' : 'all')
  const [region, setRegion] = useState<RegionFilter>('All')
  const View = view === 're' ? Renewable : AllSources
  return <View region={region} filters={<><RegionToggle value={region} onChange={setRegion} /><Segmented label="Sources" value={view} onChange={setView} options={[{ value: 'all', label: 'All Sources' }, { value: 're', label: 'Renewable' }]} /></>} />
}
type SourceView = { region: RegionFilter; filters: ReactNode }

/** Largest first, so that it is the base of each stack. */
const STACK = SOURCES.map(([key, name, , color]) => ({ key, name, color, gen: d.fuels.find((f) => f.fuel === name)!.gen })).sort((a, b) => b.gen - a.gen)
const mixByRegion = (blocks: number[] | null) => d.REGIONS.map((r) => ({ region: d.REGION_NAME[r], ...Object.fromEntries(STACK.map((s) => [s.key, fuelsIn(r, blocks).find((f) => f.fuel === s.name)?.gen ?? 0])) }))

/** Four equal steps, in whole 500s. */
const MIX_STEP = 500 * Math.ceil(Math.max(...d.REGIONS.map((r) => sum(d.fuelsOf(r).map((f) => f.gen)))) / 2000)

export type Tile = { id: string; label: string; /** Shown when pointed at. */ help?: string; /** MU without it. */ unit?: string; icon: LucideIcon; color: string; value: string; share: number; /** The value is not a part of a whole. */ whole?: boolean; facts: [label: string, value: string, unit: string][] }
/** One soft tile for each source, or for each part of a market page. With `onPick` they are buttons that narrow the page to one; the same tile again shows all. */
export const SourceTiles = ({ items, pick, onPick, slim }: { items: Tile[]; /** About half as high. */ slim?: boolean; pick?: string | null; onPick?: (id: string | null) => void }) => (
  <div className={slim ? 'sw-tiles slim' : 'sw-tiles'} style={{ '--n': items.length } as CSSProperties}>{items.map(({ id, label, help, unit: of = 'MU', icon: Icon, color, value, share, whole, facts }) => {
    const body = <>
      <span className="sw-head"><i aria-hidden><Icon size={16} /></i><span>{label}</span>{!whole && <b>{fmt(share, 1)}%</b>}</span>
      <span className="sw-value"><b>{value}</b> {of}</span>
      {!whole && <span className="st-bar" aria-hidden><i style={{ width: `${share}%` }} /></span>}
      <span className="rc-facts">{facts.map(([k, v, unit]) => <span key={k}>{k}<b>{v} <small>{unit}</small></b></span>)}</span>
    </>
    const style = { '--c': color } as CSSProperties
    return onPick ? <button key={id} type="button" title={help} style={style} aria-pressed={pick === id} onClick={() => onPick(pick === id ? null : id)}>{body}</button> : <div key={id} style={style}>{body}</div>
  })}</div>
)

/** Each region's generation as one bar of its sources, or its part in the one source picked. */
function SourceRegions({ pick }: { pick: string | null }) {
  const source = STACK.find((s) => s.key === pick), { blocks } = useWhen(), unit = blocks ? 'MW' : 'MU'
  const rows = d.REGIONS.map((r) => {
    const fuels = fuelsIn(r, blocks), parts = STACK.map((s) => ({ ...s, gen: fuels.find((f) => f.fuel === s.name)?.gen ?? 0 })).filter((s) => s.gen > 0), gen = sum(parts.map((x) => x.gen))
    const of = parts.find((x) => x.key === pick)?.gen ?? 0
    return { r, parts, gen, of, value: source ? of : gen, re: (sum(parts.filter((x) => isRe(x.name)).map((x) => x.gen)) / gen) * 100 }
  }).sort((a, b) => b.value - a.value), all = sum(rows.map((x) => x.gen)), allOf = sum(rows.map((x) => x.of))
  return (
    <ul className="sw-regions">{rows.map(({ r, parts, gen, of, value, re }) => (
      <li key={r}>
        <h3 style={{ '--c': REGION_COLOR[r] } as CSSProperties}><i aria-hidden />{d.REGION_NAME[r]}<b>{fmt(value, blocks ? 0 : 1)} <small>{unit}</small></b></h3>
        {source ? <div aria-hidden><i style={{ width: `${(of / (rows[0].of || 1)) * 100}%`, background: source.color }} /></div>
          : <div aria-hidden>{parts.map((x) => <i key={x.key} title={`${x.name}: ${fmt((x.gen / gen) * 100, 1)}%`} style={{ flexGrow: x.gen, background: x.color }}>{x.gen / gen > 0.1 && `${fmt((x.gen / gen) * 100)}%`}</i>)}</div>}
        <p>{source ? <><span>{fmt(pctOf(of, allOf), 1)}% of All India {source.name.toLowerCase()}</span><span>{fmt((of / gen) * 100, 1)}% of the region</span></> : <><span>{fmt((gen / all) * 100, 1)}% of All India</span><span>{fmt(re, 1)}% renewable</span></>}</p>
      </li>
    ))}</ul>
  )
}

/** Each source's share in a region, over its share in All India. */
const pctOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0)
const SourceCompare = ({ region, blocks }: { region: d.Region; blocks: number[] | null }) => (
  <ul className="sw-compare">{fuelsIn(region, blocks).toSorted((a, b) => b.gen - a.gen).map((f) => {
    const [, label, Icon, color] = sourceOf(f.fuel), india = fuelsIn('All', blocks).find((x) => x.fuel === f.fuel)!
    return (
      <li key={label} style={{ '--c': color } as CSSProperties}>
        <h3><i aria-hidden><Icon size={15} /></i>{label}<b>{fmt(f.gen, blocks ? 0 : 1)} <small>{blocks ? 'MW' : 'MU'}</small></b></h3>
        {([[d.REGION_NAME[region], f.share], ['All India', india.share]] as const).map(([k, v], n) => <p key={k} className={n ? 'light' : undefined}><span>{k}</span><i aria-hidden><i style={{ width: `${v}%` }} /></i><b>{fmt(v, 1)}%</b></p>)}
      </li>
    )
  })}</ul>
)

type SourceCurve = { block: number; title: string; total: number } & Partial<Record<(typeof STACK)[number]['key'], number>>
/** All generation as one curve, over the output of each source where the page does not list them already. Figures are for the running block, or the one pointed at on the chart. */
function SourceDay({ curve, fuels, color, lines }: { curve: SourceCurve[]; fuels?: { fuel: string; gw: number }[]; color: string; /** Also draw a line for each source. */ lines?: boolean }) {
  const block = useBlock(), { blocks, name } = useWhen()
  const [at, setAt] = useState<number | null>(null)
  const row = at !== null ? curve[at] : blocks ? meanOf(curve, blocks) : curve[block]
  return (
    <div className="sw-day">
      <Chart label="Generation in each block" yName={lines ? undefined : 'Total'} data={curve} x="block" continuous unit="MW" now={blocks ? undefined : block + 1} marks={blocks} markName={name} onPoint={setAt} series={[{ key: 'total', name: 'Total', color, type: 'soft' }, ...(lines ? fuels ?? [] : []).map((f) => { const [key, name, , tone] = sourceOf(f.fuel); return { key, name, color: tone } })]} />
      <p><span data-now={at == null || undefined}>{at != null ? row.title : blocks ? `${blocks.length > 1 ? 'Average, ' : ''}${name}` : `Now, ${row.title.replace('Block', 'block')}`}</span>Total <b>{fmt(row.total)}</b> MW</p>
      {fuels && <ul aria-label="Output of each source">{fuels.map((f) => {
        const [key, label, Icon, tone] = sourceOf(f.fuel)
        return (
          <li key={key} style={{ '--c': tone } as CSSProperties}>
            <h3><i aria-hidden><Icon size={14} /></i>{label.replace(' and lignite', '')}</h3>
            <p><b>{fmt(row[key] ?? 0)}</b> MW</p>
            <small>{fmt(f.gw, 1)} GW installed</small>
          </li>
        )
      })}</ul>}
    </div>
  )
}

function AllSources({ region, filters }: SourceView) {
  const phone = usePhone(), wide = useMedia('(min-width: 1280px)')
  const [picked, setPick] = useState<string | null>(null)
  const [right, setRight] = useState<'chart' | 'table'>('chart')
  const { blocks, name: hours } = useWhen(), on = hours && `, ${hours}`, unit = blocks ? 'MW' : 'MU', digits = blocks ? 0 : 1
  const pick = region === 'All' ? picked : null
  const fuels = fuelsIn(region, blocks).toSorted((a, b) => b.gen - a.gen)
  const gen = sum(fuels.map((f) => f.gen)), gw = sum(fuels.map((f) => f.gw)), re = sum(fuels.filter((f) => isRe(f.fuel)).map((f) => f.gen))
  const stack = STACK.filter((s) => fuels.some((f) => f.fuel === s.name)), shown = stack.filter((s) => !pick || s.key === pick)
  const curve = curveOf(region), used = blocks ? blocks.map((b) => curve[b]) : curve
  const top = fuels[0], name = region === 'All' ? 'All India' : d.REGION_NAME[region]
  const toggle = !phone && <Segmented label="Show" value={right} onChange={setRight} options={[{ value: 'chart', label: region === 'All' ? 'Regions' : 'Compare' }, { value: 'table', label: 'Table' }]} />
  const columns: Column<(typeof fuels)[number]>[] = [
    { key: 'fuel', label: 'Source', render: (f) => <SourceName fuel={f.fuel} /> }, ...(region === 'All' || wide ? [{ key: 'gw', label: 'Installed', unit: 'GW', kind: 'num', digits: 1 }] as const : []), { key: 'gen', label: 'Generation', unit, kind: 'num', digits }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1, bar: region === 'All' ? { max: 100, color: (f) => sourceOf(f.fuel)[3] } : undefined }, { key: 'plf', label: 'PLF/CUF', unit: '%', kind: 'num', digits: 1 },
  ]
  const table = <TablePanel title={`Source-wise generation${on}`} actions={toggle} roomy search={false} rows={fuels} initialSort={{ key: 'gen', dir: -1 }} columns={columns} />
  const only = shown.length === 1 ? shown[0] : null
  const chart = <Panel title={only ? `${only.name} through the day` : 'Generation through the day'}>
    {/* A new chart for each region: the library would stack added sources out of order. */}
    {phone ? <Chart key={region} label="Generation by source in each block" data={curve} marks={blocks} markName={hours} x="block" continuous unit="MW" series={stack.map((s) => ({ ...s, type: 'area' as const }))} />
      : pick && only ? <Chart key={pick} label={`${only.name} in each block`} data={curve} x="block" continuous unit="MW" marks={blocks} markName={hours} series={[{ ...only, type: 'soft' }]} />
        : <SourceDay curve={curve} fuels={region === 'All' ? undefined : fuels} color={region === 'All' ? C[0] : REGION_COLOR[region]} />}
  </Panel>
  if (phone) return (
    <PageBody
      filters={filters}
      kpis={[
        { label: 'Generation', value: fmt(gen, digits), unit, sub: hours },
        { label: 'Renewable', value: fmt(re, digits), unit, sub: `${fmt((re / gen) * 100, 1)}%` },
        { label: 'Conventional', value: fmt(gen - re, digits), unit, sub: `${fmt(100 - (re / gen) * 100, 1)}%` },
        { label: 'Largest source', value: top.fuel, sub: `${fmt(top.share, 1)}%` },
        { label: 'Installed capacity', value: fmt(gw, 1), unit: 'GW' },
      ]}
      panes={[
        { id: 'curve', label: 'Curve', node: chart }, { id: 'table', label: 'Sources', node: table },
        ...(region === 'All' ? [{ id: 'regions', label: 'Regions', node: <Panel title={`Sources in each region${on}`}><Chart key={unit} label="Generation of each region by source" data={mixByRegion(blocks)} x="region" unit={unit} digits={digits} {...(blocks ? {} : { domain: [0, 4 * MIX_STEP], ticks: [0, 1, 2, 3, 4].map((i) => i * MIX_STEP) })} series={STACK.map((s) => ({ ...s, type: 'bar' as const, stack: true }))} /></Panel> }] : []),
      ]}
    />
  )
  if (region === 'All') return (
    <PageBody
      filtersInHeader
      filters={filters}
      kpis={[]}
      top={<SourceTiles pick={pick} onPick={setPick} items={fuels.map((f) => {
        const [key, , icon, color] = sourceOf(f.fuel)
        return { id: key, label: f.fuel.replace(' and lignite', ''), icon, color, value: fmt(f.gen, digits), unit, share: f.share, facts: [['Installed', fmt(f.gw, 1), 'GW'], [isRe(f.fuel) ? 'CUF' : 'PLF', fmt(f.plf, 1), '%'], ['Peak', fmt(Math.max(...used.map((c) => c[key] ?? 0)) / 1000, 1), 'GW']] }
      })} />}
      columns="11fr 9fr"
      panes={[
        { id: 'curve', label: 'Through the day', node: chart },
        { id: 'regions', label: 'Regions', node: right === 'table' ? table : <Panel title={`${only ? `${only.name} in each region` : 'Sources in each region'}${on}`} actions={toggle}><SourceRegions pick={pick} /></Panel> },
      ]}
    />
  )
  return (
    <PageBody
      filtersInHeader
      filters={filters}
      kpis={[]}
      columns={wide ? 'clamp(290px,21vw,400px) 11fr 9fr' : '250px 1fr 1fr'}
      panes={[
        { id: 'region', label: 'Region', node: (
          <section className="region-hero" style={{ '--c': REGION_COLOR[region] } as CSSProperties} aria-label={`${name} region`}>
            <header><i aria-hidden><MapPinned size={18} /></i><div><h2>{name} Region</h2><p>{fuels.length} sources, {top.fuel.toLowerCase()} the largest</p></div></header>
            <p className="region-peak"><span>Generation</span><b>{fmt(gen, digits)}</b> {unit} <small>{hours || 'full day'}</small></p>
            <div className="sw-ring">
              <svg viewBox="0 0 120 120" aria-hidden>{fuels.map((f, n) => <circle key={f.fuel} transform="rotate(-90 60 60)" cx="60" cy="60" r="48" pathLength="100" stroke={sourceOf(f.fuel)[3]} strokeDasharray={`${Math.max(f.share - 0.7, 0.3)} 100`} strokeDashoffset={-sum(fuels.slice(0, n).map((x) => x.share))} />)}</svg>
              <p><b>{fmt((re / gen) * 100, 1)}%</b>Renewable</p>
            </div>
            <dl>{([['Of All India', fmt((gen / sum(fuelsIn('All', blocks).map((f) => f.gen))) * 100, 1), '%', 'by generation', REGION_COLOR[region]], ['Installed', fmt(gw, 1), 'GW', 'all sources', C[1]], ['Renewable', fmt(re, digits), unit, 'solar, wind, hydro', '#2E8B57'], ['Conventional', fmt(gen - re, digits), unit, `${fmt(100 - (re / gen) * 100, 1)}%`, '#64748B']] as const).map(([k, v, unit, note, color]) => <div key={k} style={{ '--t': color } as CSSProperties}><dt>{k}</dt><dd>{v} <small>{unit}</small></dd><dd className="note">{note}</dd></div>)}</dl>
          </section>
        ) },
        { id: 'curve', label: 'Through the day', node: chart },
        { id: 'compare', label: 'Compare', node: right === 'table' ? table : <Panel title={`Against All India${on}`} actions={toggle}><SourceCompare region={region} blocks={blocks} /></Panel> },
      ]}
    />
  )
}

/** States by renewable generation, largest first: one bar each, split into solar, wind and hydro. */
function ReStates({ rows }: { rows: typeof RE_STATES }) {
  const { blocks } = useWhen(), digits = blocks ? 0 : 1
  const fit = useMedia('(min-height: 860px)') ? 8 : 5
  const [page, setPage] = useState(0)
  const sorted = rows.toSorted((a, b) => b.total - a.total)
  const at = Math.min(page, Math.ceil(sorted.length / fit) - 1), paged = sorted.length > fit
  return (<>
    <ol className="rg-states re-states" start={at * fit + 1} data-paged={paged || undefined} style={{ '--fit': fit } as CSSProperties}>{sorted.slice(at * fit, (at + 1) * fit).map((s, i) => (
      <li key={s.state} style={{ '--c': REGION_COLOR[s.region] } as CSSProperties}>
        <i aria-hidden>{at * fit + i + 1}</i>
        <h3>{s.state}<span className="region-tag" title={d.REGION_NAME[s.region]}>{s.region}</span><b>{fmt(s.total, digits)} <small>{blocks ? 'MW' : 'MU'}</small></b></h3>
        <div aria-hidden><span style={{ width: `${pctOf(s.total, sorted[0].total)}%` }}>{RE_BY_SOURCE.filter(({ label }) => s[label.toLowerCase() as 'solar']).map(({ label, color }) => <i key={label} style={{ flexGrow: s[label.toLowerCase() as 'solar']!, background: color }} />)}</span></div>
        <p>{RE_BY_SOURCE.map(({ label, color }) => { const mu = s[label.toLowerCase() as 'solar']; return <span key={label} title={label === 'Hydro' ? 'Listed stations only' : undefined} style={{ '--c': color } as CSSProperties}><i aria-hidden />{label} <b>{mu == null ? '—' : fmt(mu, digits)}</b></span> })}<span>{fmt(s.mw)} MW installed</span></p>
      </li>
    ))}</ol>
    {paged && <Pager label="State pages" at={at} fit={fit} total={sorted.length} onPage={setPage} />}
  </>)
}

function Renewable({ region, filters }: SourceView) {
  const [right, setRight] = useState<'chart' | 'table'>('chart')
  const { blocks, name: hours } = useWhen(), on = hours && `, ${hours}`, unit = blocks ? 'MW' : 'MU', digits = blocks ? 0 : 1
  const [solar, wind, hydro] = [0, 1, 2].map((i) => sum((region === 'All' ? d.REGIONS : [region]).map((r) => reOf(r)[i])))
  const total = solar + wind + hydro
  // Regional solar and wind curves = all-India shape scaled to the region's share of generation.
  const all = d.fuels.reduce((o, f) => ({ ...o, [f.fuel]: f.gen }), {} as Record<string, number>)
  const curve = d.generationCurve.map((g, i) => ({
    time: g.time, solar: Math.round((g.solar * solar) / all.Solar), wind: Math.round((g.wind * wind) / all.Wind),
    hydro: region === 'All' ? sum(d.REGIONS.map((r) => d.hydroCurve[i][r])) : d.hydroCurve[i][region],
  }))
  const used = blocks ? blocks.map((b) => curve[b]) : curve
  const peak = (k: 'solar' | 'wind' | 'hydro') => { const p = peakOf(used, (c) => c[k]); return p[k] ? `peak ${fmt(p[k])} MW at ${p.time}` : undefined }
  const day: SourceCurve[] = curve.map(({ solar, wind, hydro }, i) => ({ block: i + 1, title: POWER[i].title, solar, wind, hydro, total: solar + wind + hydro }))
  const states = reStatesIn(region, blocks), row = blocks && meanOf(day, blocks), fuels = fuelsIn(region, blocks), now = row ? row.total : total
  /** A tile's figure: MU of the day, or the average MW in the blocks picked. */
  const figure = (key: 'total' | 'solar' | 'wind' | 'hydro', mu: number, of: number) => (row ? { value: fmt(row[key] ?? 0), unit, share: pctOf(row[key] ?? 0, key === 'total' ? sum(fuels.map((f) => f.gen)) : row.total) } : { value: fmt(mu, 1), unit, share: (mu / of) * 100 })
  const phone = usePhone()
  const toggle = <Segmented label="Show" value={right} onChange={setRight} options={[{ value: 'chart', label: 'Chart' }, { value: 'table', label: 'Table' }]} />
  const reGw = sum(fuels.filter((f) => isRe(f.fuel)).map((f) => f.gw)), allRe = sum(fuelsIn('All', blocks).filter((f) => isRe(f.fuel)).map((f) => f.gen))
  const tiles: Tile[] = [
    { id: 'all', label: `${region === 'All' ? 'All' : region} renewable`, icon: Leaf, color: region === 'All' ? '#2E8B57' : REGION_COLOR[region], ...figure('total', total, sum(fuels.map((f) => f.gen))), facts: [['Installed', fmt(reGw, 1), 'GW'], ['CUF', fmt(row ? now / (reGw * 10) : (total / (reGw * 24)) * 100, 1), '%'], ...(region === 'All' ? [] : [['Of All India RE', fmt((now / allRe) * 100, 1), '%']] as Tile['facts'])] },
    ...([['solar', solar], ['wind', wind], ['hydro', hydro]] as const).filter(([, mu]) => mu > 0).map(([key, mu]): Tile => {
      const [, label, icon, color] = SOURCES.find(([k]) => k === key)!, f = fuels.find((x) => x.fuel === label), p = peakOf(used, (c) => c[key])
      return { id: key, label, icon, color, ...figure(key, mu, total), facts: [...(f ? [['Installed', fmt(f.gw, 1), 'GW'], ['CUF', fmt(f.plf, 1), '%']] as Tile['facts'] : []), [`Peak at ${p.time}`, fmt(p[key]), 'MW']] }
    }),
  ]
  return (
    <PageBody
      filtersInHeader
      filters={filters}
      top={!phone && <SourceTiles items={tiles} />}
      kpis={!phone ? [] : [
        { label: 'RE generation', ...figure('total', total, 1), sub: region === 'All' ? `${fmt(sum(fuels.filter((f) => isRe(f.fuel)).map((f) => f.share)), 1)}% of generation` : `${fmt((now / allRe) * 100, 1)}% of All India RE` },
        { label: 'Solar', ...figure('solar', solar, 1), sub: peak('solar') },
        { label: 'Wind', ...figure('wind', wind, 1), sub: peak('wind') },
        { label: 'Hydro', ...figure('hydro', hydro, 1), sub: peak('hydro') },
        { label: 'Installed RE', value: fmt(sum(d.fuelsOf(region).filter((f) => isRe(f.fuel)).map((f) => f.gw)), 1), unit: 'GW', sub: 'solar, wind, hydro' },
      ]}
      kpiRows={2}
      columns="11fr 9fr"
      panes={[
        { id: 'curve', label: 'Generation', node: phone ? <Panel title="Block-wise generation"><ReCurve data={curve} marks={blocks} markName={hours} /></Panel> : (
          <Panel title="Renewable generation through the day"><SourceDay key={region} lines curve={day} fuels={fuels.filter((f) => isRe(f.fuel) && f.gen > 0).toSorted((a, b) => b.gen - a.gen)} color={region === 'All' ? C[0] : REGION_COLOR[region]} /></Panel>
        ) },
        { id: 'states', label: 'States', node: !phone && right === 'chart' ? <Panel title={`States by renewable generation${on}`} actions={toggle}><ReStates key={region} rows={states} /></Panel> : (
          <TablePanel title={`State-wise RE generation${on}`} roomy search={false} actions={phone ? <ReLegend /> : toggle} rows={states} initialSort={{ key: 'total', dir: -1 }} columns={[
            { key: 'state', label: 'State' }, { key: 'mw', label: 'Installed', unit: 'MW', kind: 'num' }, { key: 'solar', label: 'Solar', unit, kind: 'num', digits }, { key: 'wind', label: 'Wind', unit, kind: 'num', digits }, { key: 'hydro', label: 'Hydro', unit: `${unit}, listed stations`, kind: 'num', digits },
            { key: 'total', label: 'Total', unit, kind: 'num', digits, bar: { max: Math.max(1, ...states.map((s) => s.total)), color: reSplit } },
          ]} />
        ) },
      ]}
    />
  )
}

/** Regions as tanks. Shared by the phone card and the desktop panel. */
export const ReservoirLevels = () => (
  <Tanks items={reservoirsByRegion.map((r) => ({ label: r.name, pct: r.pct, normal: r.normal }))} />
)
/** Worst first, so critical plants lead each row. */
export const COAL_TONES = [['Critical', '#D64545'], ['Below norm', '#F0B45E'], ['Adequate', C[0]]] as const
/** All-India stock as a dial, then each region's plants as dots. Shared by the phone card and the desktop panel. */
export function CoalStock() {
  const [stock, norm] = (['stock', 'norm'] as const).map((k) => sum(d.coalPlants.map((p) => p[k])))
  const critical = d.coalPlants.filter((p) => p.status === 'Critical').length
  return (
    <>
      <Dial pct={(stock / norm) * 100} label="of normative">
        <div><dt>Coal in stock</dt><dd>{fmt(stock / 1000, 1)} <small>Mt</small></dd></div>
        <div><dt>Critical plants</dt><dd className={critical ? 'bad' : 'good'}>{critical} <small>of {d.coalPlants.length}</small></dd></div>
      </Dial>
      <ul className="m-key">{COAL_TONES.map(([status, color]) => <li key={status}><i style={{ background: color }} aria-hidden />{status}</li>)}</ul>
      <ul className="m-plants">{coalByRegion.map((r) => (
        <li key={r.name}>
          <p><span>{r.name}</span><small>{fmt(r.days, 1)} days</small><b>{fmt(r.pct)}%</b></p>
          <div role="img" aria-label={`${r.critical} of ${r.plants} plants critical`}>{COAL_TONES.flatMap(([status, color]) => d.coalPlants.filter((p) => p.region === r.region && p.status === status).map((p) => <i key={p.plant} style={{ background: color }} />))}</div>
        </li>
      ))}</ul>
    </>
  )
}

/** Energy over the whole day, MU. */
export const DAY_MU = { demand: sum(POWER.map((p) => p.actual)) / 4000, generation: sum(d.fuels.map((f) => f.gen)) }

/** All India on one page: demand and supply, renewable generation, reservoirs and coal. The last two panels open their own full views, by their link ids. */
function AllIndia() {
  const { blocks, name } = useWhen(), unit = blocks ? 'MW' : 'MU', digits = blocks ? 0 : 1
  const peak = peakOf(POWER, (c) => c.actual)
  const [stock, norm] = (['stock', 'norm'] as const).map((k) => sum(d.coalPlants.map((p) => p[k])))
  return (
    <Overview
      kpis={blocks ? blockFigures(blocks, name) : [
        { label: 'Demand', value: fmt(sum(POWER.map((p) => p.actual)) / 4000), unit: 'MU' },
        { label: 'Generation', value: fmt(sum(d.fuels.map((f) => f.gen))), unit: 'MU' },
        { label: 'Peak demand', value: fmt(peak.actual), unit: 'MW', sub: `Block ${peak.block}, ${peak.time}` },
        { label: 'Frequency', value: fmt(avg(d.frequencyCurve), 2), unit: 'Hz', sub: 'average' },
        { label: 'RE share', value: fmt(RE_SHARE, 1), unit: '%', sub: 'solar, wind, hydro' },
        { label: 'Coal stock', value: fmt(stock / 1000, 1), unit: 'Mt', sub: `${fmt((stock / norm) * 100)}% of normative` },
      ]}
      columns="65fr 35fr" areas={['demand sources', 'reservoir sources']}
      panels={[
        { id: 'demand', title: 'Demand Supply Position', node: <PowerChart marks={blocks} markName={name} /> },
        { id: 'sources', title: `Renewable Generation${name && `, ${name}`}`, View: SourceWise, wide: true, node: (
          <div className="shares">
            <section><h3>Region-wise share</h3><Donut items={reByRegion(blocks)} name="Region" valueName="Generation" unit={unit} digits={digits} /></section>
            <section><h3>Source-wise share</h3><ShareTiles items={reBySource(blocks)} unit={unit} digits={digits} /></section>
          </div>
        ) },
        { id: 'reservoir', title: `Reservoir Level and Coal Availability${blocks ? ', once a day' : ''}`, View: Stocks, node: (
          <div className="halves">
            <section><header><h3>Reservoir storage <small>% of capacity</small></h3></header><ReservoirLevels /></section>
            <section className="coal"><header><h3>Coal stock <small>% of normative</small></h3></header><CoalStock /></section>
          </div>
        ) },
      ]}
    />
  )
}
