import { useMemo, useState, type CSSProperties } from 'react'
import { Atom, Cloud, CloudRain, Droplet, Droplets, Factory, Flame, Sun, Thermometer, Wind, type LucideIcon } from 'lucide-react'
import { C, Button, Dialog, InDialogHeader, IndiaMap, Locked, PageBody, Panel, TablePanel } from '../components/index.ts'
import { atlas, blockSnapshot, fuels, REGION_NAME, REGIONS, stateSnapshot, type AtlasRow } from '../data/index.ts'
import type { MapRegion } from '../components/IndiaMap.tsx'
import { STATE_PATHS } from '../data/india-map.ts'
import { REPORT_DATE, blockTime, fmt, sum } from '../lib/format.ts'
import { useBlock, useLinkedView, usePhone } from '../lib/hooks.ts'

export type Layer = 'demand' | 'coal' | 'solar' | 'wind' | 'hydro' | 'bess'
export const LAYERS: Record<Layer, { name: string; unit: string; digits: number; average?: boolean }> = {
  demand: { name: 'Peak demand', unit: 'MW', digits: 0 },
  coal: { name: 'Coal stock', unit: '% of normative', digits: 0, average: true },
  solar: { name: 'Solar generation', unit: 'MU', digits: 1 },
  wind: { name: 'Wind generation', unit: 'MU', digits: 1 },
  hydro: { name: 'Hydro capacity', unit: 'MW', digits: 0 },
  bess: { name: 'BESS capacity', unit: 'MW', digits: 0 },
}

export const valuesOf = (layer: Layer) => Object.fromEntries(atlas.map((s) => [s.state, s[layer]]))
/** Each region's colour, and where its name goes: beside it, over sea or neighbouring countries. */
const REGION_STYLE: Record<(typeof REGIONS)[number], Pick<MapRegion, 'color' | 'label'>> = {
  NR: { color: '#2F6690', label: { x: 480, y: 170, anchor: 'start' } },
  WR: { color: '#C8642B', label: { x: 135, y: 745, anchor: 'end' } },
  SR: { color: '#2B7A6B', label: { x: 470, y: 915, anchor: 'start' } },
  ER: { color: '#75559F', label: { x: 705, y: 655, anchor: 'start' } },
  NER: { color: '#B23A6B', label: { x: 880, y: 210, anchor: 'middle' } },
}
export const MAP_REGIONS: MapRegion[] = REGIONS.map((r) => ({ id: r, name: REGION_NAME[r], ...REGION_STYLE[r], states: atlas.filter((s) => s.region === r).map((s) => s.state) }))
export const rowOf = (state: string) => atlas.find((s) => s.state === state)!

/** One state outlined among its neighbours. */
function StateMap({ state }: { state: string }) {
  // Outlines hold only absolute M and L points, so their numbers are x, y pairs.
  const n = STATE_PATHS[state].match(/-?[\d.]+/g)!.map(Number)
  const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1)
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y
  const pad = Math.max(w, h) * 0.12
  return (
    <svg className="state-map" viewBox={`${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}`} role="img" aria-label={`Map of ${state}`}>
      {Object.keys(STATE_PATHS).map((s) => s !== state && <path key={s} d={STATE_PATHS[s]} />)}
      <path className="on" d={STATE_PATHS[state]} />
    </svg>
  )
}

const CAPACITY = [['coal', 'Coal', Factory], ['solar', 'Solar', Sun], ['wind', 'Wind', Wind], ['hydro', 'Hydro', Droplets]] as const
const FACTS: Layer[] = ['coal', 'solar', 'wind', 'bess'] // peak demand is shown above, hydro capacity in the capacity list

export function StateDialog({ row, onClose }: { row: AtlasRow; onClose: () => void }) {
  const block = useBlock()
  const now = useMemo(() => stateSnapshot(row.state, block), [row.state, block])
  const { weather } = now
  const [viewAll, setViewAll] = useState(false)
  const shortfall = Math.round(now.demand ?? 0) - Math.round(now.supply ?? 0)
  const reading = (v: number | null, digits: number, unit: string) => (v == null ? <span className="missing">No data</span> : <>{fmt(v, digits)} <small>{unit}</small></>)
  const view = (
      <div className="state-view">
        <div className="state-side">
          <StateMap state={row.state} />
          <section className="weather" aria-label="Weather">
            <h3>Weather</h3>
            <p><Thermometer size={18} strokeWidth={1.75} aria-hidden /><b>{fmt(weather.temp, 0)}°C</b><span>Temperature</span></p>
            <dl>
              <div><dt><CloudRain size={15} strokeWidth={1.75} aria-hidden />Precipitation</dt><dd>{fmt(weather.rain, 1)} <small>mm</small></dd></div>
              <div><dt><Droplet size={15} strokeWidth={1.75} aria-hidden />Humidity</dt><dd>{fmt(weather.humidity)} <small>%</small></dd></div>
              <div><dt><Wind size={15} strokeWidth={1.75} aria-hidden />Wind</dt><dd>{fmt(weather.wind)} <small>km/h</small></dd></div>
              <div><dt><Cloud size={15} strokeWidth={1.75} aria-hidden />Cloud cover</dt><dd>{fmt(weather.cloud)} <small>%</small></dd></div>
            </dl>
          </section>
        </div>
        <div className="state-main">
          <p className="state-now"><b>Block {block + 1}</b>{blockTime(block)}–{blockTime(block + 1)} IST{row.region && <span>{REGION_NAME[row.region]} region</span>}</p>
          <dl className="balance">
            <div className="c-demand"><dt>Demand</dt><dd>{reading(now.demand, 0, 'MW')}</dd>{now.demand && row.demand && <dd className="note">{fmt((now.demand / row.demand) * 100)}% of peak</dd>}</div>
            <div className={shortfall > 0 ? 'c-short' : 'c-met'}><dt>Demand met</dt><dd>{reading(now.supply, 0, 'MW')}</dd>{now.supply && <dd className={shortfall > 0 ? 'note short' : 'note met'}>{shortfall > 0 ? `${fmt(shortfall)} MW shortage` : 'No shortage'}</dd>}</div>
            <div className="c-peak"><dt>Peak demand</dt><dd>{reading(row.demand, 0, 'MW')}</dd>{row.demand && <dd className="note">{REPORT_DATE}</dd>}</div>
          </dl>
          <dl className="facts">{FACTS.map((k) => <div key={k} className={`c-${k}`}><dt>{LAYERS[k].name}</dt><dd>{reading(row[k], LAYERS[k].digits, k === 'coal' ? '% of normative' : LAYERS[k].unit)}</dd></div>)}</dl>
          <dl className="sources">
            <div className="total"><dt>Installed capacity</dt><dd>{reading(now.installed, 0, 'MW')}</dd></div>
            {CAPACITY.map(([k, label, Icon]) => {
              const mw = now.capacity[k]
              const share = mw && now.installed ? (mw / now.installed) * 100 : 0
              return (
                <div key={k} className={`c-${k}`}>
                  <dt><Icon size={15} strokeWidth={1.75} aria-hidden />{label}</dt>
                  <dd>{mw ? <>{fmt(mw)}<small>{fmt(share, 1)}%</small></> : <span className="missing">No data</span>}</dd>
                  <span className="share" aria-hidden>{share > 0 && <b style={{ width: `${share}%` }} />}</span>
                </div>
              )
            })}
          </dl>
        </div>
      </div>
  )
  return (
    <Dialog title={row.state} onClose={onClose}>
      <InDialogHeader><Button variant="soft" onClick={() => setViewAll(!viewAll)}>{viewAll ? 'Back' : 'View All'}</Button></InDialogHeader>
      {/* There is no full state view yet, so this asks every plan to subscribe. Once there is one, open it for paid users. */}
      {viewAll ? <Locked title={`Full details: ${row.state}`} onSubscribe={() => setViewAll(false)}>{view}</Locked> : view}
    </Dialog>
  )
}

export function LayerDetail({ layer }: { layer: Layer }) {
  const phone = usePhone()
  const [open, setOpen] = useState<AtlasRow | null>(null)
  const { name, unit, digits, average } = LAYERS[layer]
  const values = useMemo(() => valuesOf(layer), [layer])
  const ranked = atlas.filter((s) => s[layer] != null).sort((a, b) => b[layer]! - a[layer]!)
  const total = sum(ranked.map((s) => s[layer]!))
  const top = ranked[0], last = ranked.at(-1)!
  return (
    <>
      <PageBody
        kpis={[
          average ? { label: `Average ${name.toLowerCase()}`, value: fmt(total / ranked.length, digits), unit } : { label: `${name}, sum of states`, value: fmt(total, digits), unit },
          { label: 'Highest', value: top.state, sub: `${fmt(top[layer], digits)} ${unit}` },
          { label: 'Lowest', value: last.state, sub: `${fmt(last[layer], digits)} ${unit}` },
          { label: 'States and UTs with data', value: fmt(ranked.length), sub: `of ${atlas.length}` },
        ]}
        panes={[
          { id: 'map', label: 'Map', node: <Panel title={`${name} by state`}><IndiaMap values={values} name={name} unit={unit} digits={digits} onSelect={(s) => setOpen(rowOf(s))} /></Panel> },
          { id: 'states', label: 'States', node: (
            <TablePanel title="States" rows={atlas} initialSort={{ key: layer, dir: -1 }} onOpen={phone ? undefined : setOpen} openLabel="View state" columns={[
              { key: 'state', label: 'State' }, { key: 'demand', label: 'Demand', unit: 'MW', kind: 'num' }, { key: 'coal', label: 'Coal stock', unit: '% of normative', kind: 'num' }, { key: 'solar', label: 'Solar', unit: 'MU', kind: 'num', digits: 1 },
              { key: 'wind', label: 'Wind', unit: 'MU', kind: 'num', digits: 1 }, { key: 'hydro', label: 'Hydro', unit: 'MW', kind: 'num' }, { key: 'bess', label: 'BESS', unit: 'MW', kind: 'num' },
            ]} />
          ) },
        ]}
        columns="1fr 1fr"
      />
      {open && <StateDialog row={open} onClose={() => setOpen(null)} />}
    </>
  )
}

export const SOURCES = [['thermal', 'Coal and lignite', Factory, C[4]], ['solar', 'Solar', Sun, C[1]], ['wind', 'Wind', Wind, C[3]], ['hydro', 'Hydro', Droplets, C[2]], ['nuclear', 'Nuclear', Atom, '#7C6BC4'], ['gas', 'Gas', Flame, C[0]]] as const
export const MARKETS = [['RTM', 'Real-time'], ['DAM', 'Day-ahead'], ['GDAM', 'Green day-ahead'], ['HPDAM', 'High price day-ahead'], ['TAM', 'Term-ahead']] as const
export const DAY = Array.from({ length: 96 }, (_, b) => blockSnapshot(b))
/** All-India installed capacity, in the same source order as generation. */
export const INSTALLED = SOURCES.map(([, label, icon, color]) => ({ label, icon, color, mw: fuels.find((f) => f.fuel === label)!.gw * 1000 }))

/** A total in MW, then each source with its share of it. */
function Sources({ title, items }: { title: string; items: { label: string; icon: LucideIcon; color: string; mw: number }[] }) {
  const total = sum(items.map((i) => i.mw))
  return (
    <dl className="sources">
      <div className="total"><dt>{title}</dt><dd>{fmt(total)} <small>MW</small></dd></div>
      {items.map(({ label, icon: Icon, color, mw }) => {
        const share = (mw / total) * 100
        return (
          <div key={label} style={{ '--c': color } as CSSProperties}>
            <dt><i aria-hidden><Icon size={15} strokeWidth={1.75} /></i>{label}</dt>
            <dd>{fmt(mw)}<small>{fmt(share, 1)}%</small></dd>
            <span className="share" aria-hidden><b style={{ width: `${share}%` }} /></span>
          </div>
        )
      })}
    </dl>
  )
}

/** One demand reading and the 15-minute block it belongs to. */
const Reading = ({ label, mw, block }: { label: string; mw: number; block: number }) => (
  <div><dt>{label}</dt><dd>{fmt(mw)} <small>MW</small></dd><dd className="note">Block {block + 1}, {blockTime(block)}–{blockTime(block + 1)}</dd></div>
)

/** Move since the previous block. Says nothing when there is none. */
export function Move({ by }: { by: number }) {
  const text = fmt(Math.abs(by), 2)
  if (text === '0.00') return null
  return <span className="move" title="Change from previous block"><i aria-hidden>{by > 0 ? '▲' : '▼'}</i><span className="sr">{by > 0 ? 'up' : 'down'} </span>{text}</span>
}

export function PowerAtlas() {
  const block = useBlock()
  const now = DAY[block]
  const before = DAY[Math.max(0, block - 1)]
  // Highest demand met so far today; later blocks have not happened yet.
  const peak = DAY.slice(0, block + 1).reduce((top, d, b) => (d.demand > DAY[top].demand ? b : top), 0)
  const [state, setState] = useState<AtlasRow | null>(null)
  const [open, setOpen] = useLinkedView()
  const layer = open && open in LAYERS ? (open as Layer) : null
  return (
    <div className="atlas">
      <IndiaMap values={now.states} name="Demand" unit="MW" regions={MAP_REGIONS} onSelect={(s) => setState(rowOf(s))} />
      <div className="atlas-side">
        <section className="float" aria-label="Demand and generation, current block">
          <div className="hero">
            <header><h2>Demand Supply Position</h2><span>Today, IST</span></header>
            <dl><Reading label="Demand" mw={now.demand} block={block} /><Reading label="Peak Demand" mw={DAY[peak].demand} block={peak} /></dl>
          </div>
          <Sources title="Generation" items={SOURCES.map(([k, label, icon, color]) => ({ label, icon, color, mw: now.generation[k] }))} />
        </section>
        <section className="float" aria-label="Market prices, current block">
          <header><h2>Market Price</h2></header>
          <table className="prices">
            <thead><tr><th scope="col"><span className="sr">Market</span></th><th scope="col"><abbr title="Market clearing price">MCP</abbr> <small>₹/kWh</small></th><th scope="col"><abbr title="Market clearing volume">MCV</abbr> <small>MW</small></th></tr></thead>
            <tbody>
              {MARKETS.map(([m, name]) => (
                <tr key={m}>
                  <th scope="row">{m}<span>{name}</span></th>
                  <td>{fmt(now.prices[m], 2)}<Move by={now.prices[m] - before.prices[m]} /></td>
                  <td>{fmt(now.volumes[m])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <section className="float atlas-capacity" aria-label="All India installed capacity">
        <header><h2>Installed Capacity</h2><span>All India</span></header>
        <Sources title="Total" items={INSTALLED} />
      </section>
      {state && <StateDialog row={state} onClose={() => setState(null)} />}
      {layer && <Dialog key={layer} large title={`${LAYERS[layer].name} (${LAYERS[layer].unit})`} onClose={() => setOpen(null)}><LayerDetail layer={layer} /></Dialog>}
    </div>
  )
}
