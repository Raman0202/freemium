import { useMemo, useState } from 'react'
import { MAP_VIEWBOX, STATE_PATHS } from '../data/india-map.ts'
import { binOf, quantileEdges } from '../lib/bins.ts'
import { fmt, sum } from '../lib/format.ts'
import { DataCard, type DataRow } from './DataCard.tsx'
import { outline, RAMP, type MapRegion } from './IndiaMap.tsx'

/** Where each region's button sits, in % of the map. Held by the edge nearest the region, so that it does not cover it when the map is small. */
const SPOT: Record<string, { left?: string; right?: string; top?: string; bottom?: string }> = {
  NR: { left: '47%', bottom: '89.5%' }, NER: { left: '73%', bottom: '73%' }, WR: { right: '86%', top: '64%' }, ER: { left: '71%', top: '61%' }, SR: { left: '47%', top: '82%' },
}
/** Two significant figures, so that the legend shows the exact limits the colours use. */
const round2 = (v: number) => Number(v.toPrecision(2))
const MOST = 5
const NO_DATA = '#dde2ec'

/** The largest states of a region. The rest are added up in the last row, so that the rows make the total. */
function largest(states: string[], values: Record<string, number | null>): DataRow[] {
  const rows = states.filter((s) => values[s] != null).map((s) => [s, values[s]!] as DataRow).sort((a, b) => b[1] - a[1])
  if (rows.length <= MOST) return rows
  const rest = rows.slice(MOST - 1)
  return [...rows.slice(0, MOST - 1), [`${rest.length} others`, sum(rest.map((r) => r[1]))]]
}

/** Demand by state on a map. Choosing a region, by its button or any of its states, outlines it and lists its states. */
export function RegionDemand({ values, total, regions }: { values: Record<string, number | null>; /** All India demand, MW. */ total: number; regions: MapRegion[] }) {
  const [id, setId] = useState('WR')
  const region = regions.find((r) => r.id === id)!
  const edges = useMemo(() => quantileEdges(Object.values(values).filter((v) => v != null), RAMP.length).map(round2), [values])
  const border = useMemo(() => outline(region.states), [region])
  const of = (r: MapRegion) => sum(r.states.map((s) => values[s] ?? 0))
  const range = (i: number) => (i === 0 ? `Below ${fmt(edges[0])}` : i === edges.length ? `Above ${fmt(edges[i - 1])}` : `${fmt(edges[i - 1])} to ${fmt(edges[i])}`)
  return (
    <div className="region-demand">
      <p className="region-hint">Select a region to highlight the state-specific demand<b>Showing: {region.name} Region</b></p>
      <div className="region-map-box"><div>
        <svg viewBox={MAP_VIEWBOX} role="img" aria-label={`Map of India: demand by state, with the ${region.name} region outlined`}>
          {Object.keys(STATE_PATHS).map((s) => {
            const v = values[s], home = regions.find((r) => r.states.includes(s))
            return <path key={s} d={STATE_PATHS[s]} fill={v == null ? NO_DATA : RAMP[binOf(v, edges)]} data-on={home ? '' : undefined} onClick={() => home && setId(home.id)}><title>{`${s}: ${v == null ? 'No data' : `${fmt(v)} MW`}`}</title></path>
          })}
          <path className="halo" d={border} /><path className="edge" d={border} />
        </svg>
        {regions.map((r) => <button key={r.id} type="button" style={SPOT[r.id]} aria-pressed={r.id === id} onClick={() => setId(r.id)}><b>{r.name}</b>{fmt(of(r))} MW</button>)}
      </div></div>
      <DataCard name={`${region.name} Region total`} value={fmt(of(region))} unit="MW" note={`${fmt((of(region) / total) * 100, 1)}% of All India demand`} rows={largest(region.states, values)} />
      <ul className="region-key" aria-label="State demand, MW">
        <li aria-hidden><b>State demand, MW</b></li>
        {RAMP.map((c, i) => <li key={c}><i style={{ background: c }} />{range(i)}</li>).toReversed()}
        <li><i style={{ background: NO_DATA }} />No data</li><li><i className="outlined" />Selected region</li>
      </ul>
    </div>
  )
}
