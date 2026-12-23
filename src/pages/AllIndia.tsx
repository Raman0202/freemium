import { useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import { Droplets, Sun, Wind } from 'lucide-react'
import { C, Chart, DialogTools, Donut, Overview, PageBody, PaidOnly, Panel, Segmented, Select, ShareTiles, TablePanel, type Column, type Fact } from '../components/index.ts'
import * as d from '../data/index.ts'
import { avg, blockTime, fmt, sum } from '../lib/format.ts'
import { useCompact, usePhone } from '../lib/hooks.ts'
import { DayStack, Dial, Tanks } from '../mobile/kit.tsx'

const REGION_OPTIONS = [{ value: 'All' as const, label: 'All India' }, ...d.REGIONS.map((r) => ({ value: r, label: r }))]
type RegionFilter = d.Region | 'All'
const RegionToggle = ({ value, onChange }: { value: RegionFilter; onChange: (r: RegionFilter) => void }) => <Segmented label="Region" options={REGION_OPTIONS} value={value} onChange={onChange} />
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
const HZ = { unit: 'Hz', digits: 2, domain: [49.85, 50.15] as [number, number], ticks: [49.85, 49.9, 49.95, 50, 50.05, 50.1, 50.15], centre: 50, band: [49.9, 50.05] as [number, number], bandName: 'CERC band' }
/** MW on the left, Hz on the right. Both have six equal bins, so one set of grid lines serves both and 50 Hz is the centre line. */
export const PowerChart = () => (
  <Chart label="Demand, generation and grid frequency" data={POWER} x="block" unit="MW" domain={[POWER_TICKS[0], POWER_TICKS[6]]} ticks={POWER_TICKS} right={HZ} series={[
    { key: 'actual', name: 'Demand', color: C[0] }, { key: 'generation', name: 'Generation', color: C[1] }, { key: 'frequency', name: 'Grid frequency', color: C[2], right: true },
  ]} />
)
const StorageLegend = () => <ul className="legend"><li><i style={{ color: C[0] }} />Storage</li><li><i className="mark" />10-year normal</li></ul>
const isRe = (fuel: string) => fuel === 'Solar' || fuel === 'Wind' || fuel === 'Hydro'
/** Solar, wind and hydro as a share of all generation, %. */
export const RE_SHARE = sum(d.fuels.filter((f) => isRe(f.fuel)).map((f) => f.share))
/** The day's solar, wind and hydro energy in one region, MU. */
const reOf = (r: d.Region) => {
  const states = d.reStates.filter((s) => s.region === r)
  return [sum(states.map((s) => s.solarGen)), sum(states.map((s) => s.windGen ?? 0)), sum(d.hydroCurve.map((h) => h[r])) / 4000]
}
/** Dark to light by rank. One hue, because orange, green and blue mean solar, wind and hydro. */
const REGION_SHADES = ['#24494F', '#4B7F87', '#73A1A8', '#A6C6CA', '#D5E4E6']
const RE_BY_REGION = d.REGIONS.map((r) => ({ label: d.REGION_NAME[r], value: sum(reOf(r)) })).sort((a, b) => b.value - a.value).map((r, i) => ({ ...r, color: REGION_SHADES[i] }))
export const RE_BY_SOURCE = ([['Solar', 'solar', C[1], Sun], ['Wind', 'wind', C[3], Wind], ['Hydro', 'hydro', C[2], Droplets]] as const).map(([label, key, color, icon], i) => {
  const fuel = d.fuels.find((f) => f.fuel === label)!
  const day = d.generationCurve.map((g) => g[key]), peak = Math.max(...day), block = day.indexOf(peak)
  const facts: Fact[] = [['Peak', fmt(peak), 'MW', `Block ${block + 1}, ${blockTime(block)}`], ['Installed', fmt(fuel.gw), 'GW'], ['CUF', fmt(fuel.plf, 1), '%']]
  return { label, color, icon, facts, value: sum(d.REGIONS.map((r) => reOf(r)[i])) }
})
type ReBlock = { time: string; solar: number; wind: number; hydro: number }
const ReCurve = ({ data }: { data: ReBlock[] }) => (usePhone() ? (
  <DayStack label="Solar, wind and hydro generation" unit="MW" height={240} traces={(['wind', 'hydro', 'solar'] as const).map((k) => { const s = RE_BY_SOURCE.find((r) => r.label.toLowerCase() === k)!; return { name: s.label, color: s.color, values: data.map((r) => r[k]) } })} />
) : <Chart label="Solar, wind and hydro generation" data={data} x="time" unit="MW" series={[{ key: 'wind', name: 'Wind', color: C[3], type: 'area' }, { key: 'hydro', name: 'Hydro', color: C[2], type: 'area' }, { key: 'solar', name: 'Solar', color: C[1], type: 'area' }]} />)

/** Solar, wind and hydro keep their colours; the rest are grey. */
const sourceColor = (fuel: string) => RE_BY_SOURCE.find((s) => s.label === fuel)?.color ?? C[4]
const PEAK_MAX = Math.max(...d.demandStates.map((s) => s.peak))

export function Power() {
  const [region, setRegion] = useState<RegionFilter>('All')
  const curve = d.demandCurve(region)
  const states = inRegion(d.demandStates, region)
  const fuels = d.fuelsOf(region)
  const short = states.filter((s) => s.shortage).length
  const peak = peakOf(curve, (r) => r.actual)
  const shortage = sum(states.map((s) => s.shortage))
  return (
    <PageBody
      filtersInHeader
      filters={<RegionToggle value={region} onChange={setRegion} />}
      kpis={[
        { label: 'Peak demand met', value: fmt(peak.actual), unit: 'MW', sub: `at ${peak.time}` },
        { label: 'Energy met', value: fmt(sum(curve.map((c) => c.actual)) / 4000), unit: 'MU' },
        { label: 'Peak shortage', value: fmt(shortage), unit: 'MW', tone: shortage ? 'bad' : 'good', sub: `${short} ${short === 1 ? 'state' : 'states'}` },
        { label: 'Generation', value: fmt(sum(fuels.map((f) => f.gen))), unit: 'MU' },
        { label: 'RE share', value: fmt(sum(fuels.filter((f) => isRe(f.fuel)).map((f) => f.share)), 1), unit: '%', sub: 'solar, wind, hydro' },
      ]}
      columns="1fr 1fr"
      panes={[
        { id: 'source', label: 'Generation', node: (
          <TablePanel title="Source-wise generation" roomy search={false} rows={fuels} initialSort={{ key: 'gen', dir: -1 }} columns={[
            { key: 'fuel', label: 'Source' }, { key: 'gw', label: 'Installed', unit: 'GW', kind: 'num', digits: 1 }, { key: 'gen', label: 'Generation', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1, bar: { max: 100, color: (f) => sourceColor(f.fuel) } }, { key: 'plf', label: 'PLF/CUF', unit: '%', kind: 'num', digits: 1 },
          ]} />
        ) },
        { id: 'states', label: 'Demand', node: (
          <PaidOnly title="State-wise demand" points={['Peak demand, shortage and energy met', 'Download as CSV']}>
            <TablePanel title="State-wise demand" roomy search={false} rows={states} initialSort={{ key: 'peak', dir: -1 }} columns={[
              { key: 'state', label: 'State' }, { key: 'region', label: 'Region', kind: 'mono' }, { key: 'peak', label: 'Peak demand', unit: 'MW', kind: 'num', bar: { max: PEAK_MAX } }, { key: 'shortage', label: 'Shortage', unit: 'MW', kind: 'num' },
              { key: 'energy', label: 'Energy met', unit: 'MU', kind: 'num', digits: 1 },
            ]} />
          </PaidOnly>
        ) },
      ]}
    />
  )
}

type Level = 'region' | 'state' | 'unit'
type Group = { name: string; region: d.Region }
/** Toggle from regions to states to single units (reservoirs or plants), with a region and a state to narrow by. */
function useLevels<U extends { region: d.Region; state: string }, G extends Group>(name: string, unit: string, units: U[], byState: G[]) {
  const [level, setLevel] = useState<Level>('region')
  const [region, setRegion] = useState<RegionFilter>('All')
  const [state, setState] = useState('All')
  const states = inRegion(byState, region)
  return {
    level, states,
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

const reservoirsByRegion = d.reservoirBy('region').map((r) => ({ ...r, name: d.REGION_NAME[r.region] }))
const reservoirsByState = d.reservoirBy('state')

function Reservoir() {
  const { level, states, scope, drill, filters } = useLevels('Reservoir level', 'Reservoir', d.reservoirs, reservoirsByState)
  const live = sum(scope.map((r) => r.live)), cap = sum(scope.map((r) => r.cap))
  const normal = sum(scope.map((r) => r.normal * r.cap)) / cap
  const groups = level === 'region' ? reservoirsByRegion : states
  const label = { region: 'Region', state: 'State', unit: 'Reservoir' }[level]
  const position = level === 'unit' ? scope.map((r) => ({ name: r.reservoir, pct: r.pct, normal: r.normal })) : groups.map((g) => ({ name: g.name, pct: g.pct, normal: g.normal }))
  return (
    <PageBody
      filtersBelow
      filters={filters}
      kpis={[
        { label: 'Live storage', value: fmt(live, 1), unit: 'BCM', sub: `of ${fmt(cap, 1)} BCM` },
        { label: 'Storage', value: fmt((live / cap) * 100, 1), unit: '% of capacity' },
        { label: '10-year normal', value: fmt(normal, 1), unit: '% of capacity' },
        { label: 'Below normal', value: fmt(scope.filter((r) => r.departure < 0).length), unit: 'reservoirs', sub: `of ${scope.length}` },
      ]}
      panes={[
        { id: 'storage', label: 'Storage', node: (
          <TablePanel key={level} title="Storage vs 10-year normal" roomy search={false} actions={<StorageLegend />} rows={position} initialSort={{ key: 'pct', dir: 1 }} columns={[
            { key: 'name', label }, { key: 'pct', label: 'Storage', unit: '%', kind: 'num', digits: 1, bar: { max: 100, mark: (r) => r.normal } }, { key: 'normal', label: '10-year normal', unit: '%', kind: 'num', digits: 1 },
          ]} />
        ) },
        { id: 'level', label: 'Level', node: (
          <PaidOnly title="Reservoir-wise storage" points={['Capacity, live storage and water level', 'Region, state and reservoir-wise data', 'Download as CSV']}>
            {level === 'unit' ? (
              <TablePanel key="unit" title="Reservoir level" roomy search={false} rows={scope} initialSort={{ key: 'live', dir: -1 }} columns={[
                { key: 'reservoir', label: 'Reservoir' }, { key: 'state', label: 'State' }, { key: 'level', label: 'Level', unit: 'm', kind: 'num', digits: 2 }, { key: 'frl', label: 'FRL', unit: 'm', kind: 'num', digits: 2 }, { key: 'cap', label: 'Capacity', unit: 'BCM', kind: 'num', digits: 2 }, { key: 'live', label: 'Live storage', unit: 'BCM', kind: 'num', digits: 2 },
              ]} />
            ) : (
              <TablePanel key={level} title={level === 'region' ? 'Region-wise live storage' : 'State-wise live storage'} roomy search={false} rows={groups} initialSort={{ key: 'live', dir: -1 }} onOpen={drill} openLabel={level === 'region' ? 'View states' : 'View reservoirs'} columns={[
                { key: 'name', label }, { key: 'reservoirs', label: 'Reservoirs', kind: 'num' }, { key: 'below', label: 'Below normal', kind: 'num' }, { key: 'cap', label: 'Capacity', unit: 'BCM', kind: 'num', digits: 2 }, { key: 'live', label: 'Live storage', unit: 'BCM', kind: 'num', digits: 2 },
              ]} />
            )}
          </PaidOnly>
        ) },
      ]}
    />
  )
}

const COAL_COLUMNS = [
  { key: 'mw', label: 'Capacity', unit: 'MW', kind: 'num' }, { key: 'req', label: 'Requirement', unit: "'000 t/day", kind: 'num', digits: 1 }, { key: 'stock', label: 'Stock', unit: "'000 t", kind: 'num' },
] satisfies Column<d.CoalPlant>[]
const coalByRegion = d.coalBy('region').map((r) => ({ ...r, name: d.REGION_NAME[r.region] }))
const byState = d.coalBy('state')

function Coal() {
  const { level, states, scope, drill, filters } = useLevels('Coal availability level', 'Plant', d.coalPlants, byState)
  const [stock, norm, req] = (['stock', 'norm', 'req'] as const).map((k) => sum(scope.map((p) => p[k])))
  const critical = scope.filter((p) => p.status === 'Critical').length

  const groups = level === 'region' ? coalByRegion : states
  const label = { region: 'Region', state: 'State', unit: 'Plant' }[level]
  const position = level === 'unit' ? scope.map((p) => ({ name: p.plant, pct: p.pct, days: p.days })) : groups.map((g) => ({ name: g.name, pct: g.pct, days: g.days }))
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
      panes={[
        { id: 'normative', label: 'Normative', node: (
          <TablePanel key={level} title="Stock vs normative" roomy search={false} rows={position} initialSort={{ key: 'pct', dir: 1 }} columns={[
            { key: 'name', label }, { key: 'pct', label: 'Of normative', unit: '%', kind: 'num', bar: { max: 100 } }, { key: 'days', label: 'Stock', unit: 'days', kind: 'num', digits: 1 },
          ]} />
        ) },
        { id: 'table', label: 'Stock', node: (
          <PaidOnly title="Plant-wise coal stock" points={['Capacity, daily requirement and stock', 'Region, state and plant-wise data', 'Download as CSV']}>
            {level === 'unit' ? (
              <TablePanel key="plant" title="Plant-wise coal stock" roomy search={false} rows={scope.map((p) => ({ ...p, critical: p.status === 'Critical' ? p.status : null }))} initialSort={{ key: 'stock', dir: -1 }} columns={[{ key: 'plant', label: 'Plant' }, { key: 'state', label: 'State' }, ...COAL_COLUMNS, { key: 'critical', label: 'Status', kind: 'badge' }]} />
            ) : (
              <TablePanel key={level} title={level === 'region' ? 'Region-wise coal stock' : 'State-wise coal stock'} roomy search={false} rows={groups} initialSort={{ key: 'stock', dir: -1 }} onOpen={drill} openLabel={level === 'region' ? 'View states' : 'View plants'}
                columns={[{ key: 'name', label }, { key: 'plants', label: 'Plants', kind: 'num' }, { key: 'critical', label: 'Critical plants', kind: 'num' }, ...COAL_COLUMNS]} />
            )}
          </PaidOnly>
        ) },
      ]}
    />
  )
}

/** Reservoirs and coal in one full view; a link to either opens on it. */
export function Stocks({ open }: { open: string }) {
  const [tab, setTab] = useState(open === 'coal' ? 'coal' : 'reservoir')
  const tools = useContext(DialogTools)
  const compact = useCompact()
  const tabs = <Segmented label="View" value={tab} onChange={setTab} options={[{ value: 'reservoir', label: 'Reservoir Level' }, { value: 'coal', label: 'Coal Availability' }]} />
  return (
    <>
      {compact ? <div className="filters">{tabs}</div> : tools && createPortal(tabs, tools)}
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
const RE_STATE_MAX = Math.max(...RE_STATES.map((r) => r.total))
/** One bar in three colours: solar, wind, hydro. */
const reSplit = ({ solar, wind, total }: (typeof RE_STATES)[number]) => {
  const a = ((solar ?? 0) / total) * 100, b = a + ((wind ?? 0) / total) * 100
  return `linear-gradient(90deg, ${C[1]} ${a}%, ${C[3]} ${a}% ${b}%, ${C[2]} ${b}%)`
}
const ReLegend = () => <ul className="legend">{RE_BY_SOURCE.map((s) => <li key={s.label}><i style={{ color: s.color }} />{s.label}</li>)}</ul>

export function Renewable() {
  const [region, setRegion] = useState<RegionFilter>('All')
  const [solar, wind, hydro] = [0, 1, 2].map((i) => sum((region === 'All' ? d.REGIONS : [region]).map((r) => reOf(r)[i])))
  const total = solar + wind + hydro
  // Regional solar and wind curves = all-India shape scaled to the region's share of generation.
  const all = d.fuels.reduce((o, f) => ({ ...o, [f.fuel]: f.gen }), {} as Record<string, number>)
  const curve = d.generationCurve.map((g, i) => ({
    time: g.time, solar: Math.round((g.solar * solar) / all.Solar), wind: Math.round((g.wind * wind) / all.Wind),
    hydro: region === 'All' ? sum(d.REGIONS.map((r) => d.hydroCurve[i][r])) : d.hydroCurve[i][region],
  }))
  const peak = (k: 'solar' | 'wind' | 'hydro') => { const p = peakOf(curve, (c) => c[k]); return p[k] ? `peak ${fmt(p[k])} MW at ${p.time}` : undefined }
  return (
    <PageBody
      filtersInHeader
      filters={<RegionToggle value={region} onChange={setRegion} />}
      kpis={[
        { label: 'RE generation', value: fmt(total, 1), unit: 'MU', sub: region === 'All' ? `${fmt(RE_SHARE, 1)}% of generation` : `${fmt((total / sum(RE_BY_REGION.map((r) => r.value))) * 100, 1)}% of All India RE` },
        { label: 'Solar', value: fmt(solar, 1), unit: 'MU', sub: peak('solar') },
        { label: 'Wind', value: fmt(wind, 1), unit: 'MU', sub: peak('wind') },
        { label: 'Hydro', value: fmt(hydro, 1), unit: 'MU', sub: peak('hydro') },
        { label: 'Installed RE', value: fmt(sum(d.fuelsOf(region).filter((f) => isRe(f.fuel)).map((f) => f.gw)), 1), unit: 'GW', sub: 'solar, wind, hydro' },
      ]}
      kpiRows={2}
      columns="1fr min(720px,58%)"
      panes={[
        { id: 'curve', label: 'Generation', node: <Panel title="Block-wise generation"><ReCurve data={curve} /></Panel> },
        { id: 'states', label: 'States', node: (
          <PaidOnly title="State-wise renewable generation" points={['Solar, wind and hydro generation in MU', 'Download as CSV']}>
            <TablePanel title="State-wise RE generation" roomy search={false} actions={<ReLegend />} rows={inRegion(RE_STATES, region)} initialSort={{ key: 'total', dir: -1 }} columns={[
              { key: 'state', label: 'State' }, { key: 'mw', label: 'Installed', unit: 'MW', kind: 'num' }, { key: 'solar', label: 'Solar', unit: 'MU', kind: 'num', digits: 1 }, { key: 'wind', label: 'Wind', unit: 'MU', kind: 'num', digits: 1 }, { key: 'hydro', label: 'Hydro', unit: 'MU, listed stations', kind: 'num', digits: 1 },
              { key: 'total', label: 'Total', unit: 'MU', kind: 'num', digits: 1, bar: { max: RE_STATE_MAX, color: reSplit } },
            ]} />
          </PaidOnly>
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
const COAL_TONES = [['Critical', '#D64545'], ['Below norm', '#F0B45E'], ['Adequate', C[0]]] as const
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

export function AllIndia() {
  const peak = peakOf(POWER, (c) => c.actual)
  const [stock, norm] = (['stock', 'norm'] as const).map((k) => sum(d.coalPlants.map((p) => p[k])))
  return (
    <Overview
      kpis={[
        { label: 'Demand', value: fmt(sum(POWER.map((p) => p.actual)) / 4000), unit: 'MU' },
        { label: 'Generation', value: fmt(sum(d.fuels.map((f) => f.gen))), unit: 'MU' },
        { label: 'Peak demand', value: fmt(peak.actual), unit: 'MW', sub: `Block ${peak.block}, ${peak.time}` },
        { label: 'Frequency', value: fmt(avg(d.frequencyCurve), 2), unit: 'Hz', sub: 'average' },
        { label: 'RE share', value: fmt(RE_SHARE, 1), unit: '%', sub: 'solar, wind, hydro' },
        { label: 'Coal stock', value: fmt(stock / 1000, 1), unit: 'Mt', sub: `${fmt((stock / norm) * 100)}% of normative` },
      ]}
      columns="65fr 35fr" areas={['demand re', 'reservoir re']}
      panels={[
        { id: 'demand', title: 'Demand Supply Position', node: <PowerChart />, View: Power },
        { id: 're', title: 'Renewable Generation', View: Renewable, wide: true, node: (
          <div className="shares">
            <section><h3>Region-wise share</h3><Donut items={RE_BY_REGION} name="Region" valueName="Generation" unit="MU" /></section>
            <section><h3>Source-wise share</h3><ShareTiles items={RE_BY_SOURCE} unit="MU" /></section>
          </div>
        ) },
        { id: 'reservoir', alias: ['coal'], title: 'Reservoir Level and Coal Availability', View: Stocks, node: (
          <div className="halves">
            <section><header><h3>Reservoir storage <small>% of capacity</small></h3></header><ReservoirLevels /></section>
            <section className="coal"><header><h3>Coal stock <small>% of normative</small></h3></header><CoalStock /></section>
          </div>
        ) },
      ]}
    />
  )
}
