import { useEffect, useMemo, useRef, useState, type CSSProperties, type JSX, type ReactNode, type RefObject } from 'react'
import { Activity, BatteryCharging, CalendarDays, Cloud, CloudRain, Droplet, Droplets, Factory, Gauge, Leaf, Lock, Plug, Scale, Sun, Thermometer, TrendingDown, Waves, Wind, X, Zap, type LucideIcon } from 'lucide-react'
import { C, Button, Chart, Dialog, FilterPlace, FullView, IconButton, InDialogHeader, IndiaMap, Narrow, PageBody, PageMenu, Panel, Segmented, TablePanel, useWhen, ViewToggle, type Choices, type TableOrChart } from '../components/index.ts'
import { atlas, blockSnapshot, coalPlants, frequencyCurve, fuels, fuelsOf, REGION_NAME, REGIONS, reservoirs, stateSnapshot, type AtlasRow } from '../data/index.ts'
import { boundsOf, type MapRegion } from '../components/IndiaMap.tsx'
import { STATE_PATHS } from '../data/india-map.ts'
import { HZ_BAND, hzLevel } from '../lib/frequency.ts'
import { REPORT_DATE, blockTime, fmt, fmtSigned, sum } from '../lib/format.ts'
import { useAccount, useBlock, useFullPage, useLinkedView, useMedia, usePhone } from '../lib/hooks.ts'
import { useTarget } from '../lib/target.ts'
import { Regions } from './Regions.tsx'
import { COAL_TONES, coalByRegion, DAY_MU, isRe, Power, PowerChart, REGION_COLOR, reservoirsByRegion, SOURCES, SourceWise, Stocks } from './Supply.tsx'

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
  NR: { color: REGION_COLOR.NR, label: { x: 480, y: 170, anchor: 'start' } },
  WR: { color: REGION_COLOR.WR, label: { x: 135, y: 745, anchor: 'end' } },
  SR: { color: REGION_COLOR.SR, label: { x: 470, y: 915, anchor: 'start' } },
  ER: { color: REGION_COLOR.ER, label: { x: 705, y: 655, anchor: 'start' } },
  NER: { color: REGION_COLOR.NER, label: { x: 880, y: 210, anchor: 'middle' } },
}
export const MAP_REGIONS: MapRegion[] = REGIONS.map((r) => ({ id: r, name: REGION_NAME[r], ...REGION_STYLE[r], states: atlas.filter((s) => s.region === r).map((s) => s.state) }))
export const rowOf = (state: string) => atlas.find((s) => s.state === state)!

/** One state outlined among its neighbours. */
function StateMap({ state }: { state: string }) {
  const { x, y, w, h } = boundsOf(state)
  const pad = Math.max(w, h) * 0.12
  return (
    <svg className="state-map" viewBox={`${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}`} role="img" aria-label={`Map of ${state}`}>
      {Object.keys(STATE_PATHS).map((s) => s !== state && <path key={s} d={STATE_PATHS[s]} />)}
      <path className="on" d={STATE_PATHS[state]} />
    </svg>
  )
}

const CAPACITY = [['coal', 'Coal', Factory, '#64748b'], ['solar', 'Solar', Sun, C[1]], ['wind', 'Wind', Wind, C[3]], ['hydro', 'Hydro', Droplets, C[2]]] as const

/** Weather and power figures of one state in the running block. */
function StateFigures({ row, map }: { row: AtlasRow; /** Adds a small map of the state. */ map?: boolean }) {
  const block = useBlock()
  const now = useMemo(() => stateSnapshot(row.state, block), [row.state, block])
  const { weather } = now
  const shortfall = Math.round(now.demand ?? 0) - Math.round(now.supply ?? 0)
  const ofPeak = now.demand && row.demand ? (now.demand / row.demand) * 100 : null
  /** The day's figure that goes with a source's capacity. */
  const extra: Partial<Record<string, [label: string, value: string]>> = {
    coal: row.coal == null ? undefined : ['Stock vs norm', `${fmt(row.coal)}%`],
    solar: row.solar == null ? undefined : ['Generated', `${fmt(row.solar, 1)} MU`],
    wind: row.wind == null ? undefined : ['Generated', `${fmt(row.wind, 1)} MU`],
  }
  const source = (label: string, Icon: LucideIcon, color: string, mw: number | null, note: string, more?: [string, string]) => (
    <li key={label} className={mw == null && !more ? 'none' : undefined} style={{ '--c': color } as CSSProperties}>
      <h4><i aria-hidden><Icon size={13} strokeWidth={2} /></i>{label}</h4>
      <b>{reading(mw, 0, 'MW')}</b>{mw != null && <small>{note}</small>}
      {more && <p>{more[0]}<b>{more[1]}</b></p>}
    </li>
  )
  const reading = (v: number | null, digits: number, unit: string) => (v == null ? <span className="missing">No data</span> : <>{fmt(v, digits)} <small>{unit}</small></>)
  return (
      <div className="state-view">
        <div className="state-side">
          {map && <StateMap state={row.state} />}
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
          <p className="state-now"><span className="when"><b>Block {block + 1}</b> {blockTime(block)}–{blockTime(block + 1)} IST</span>{row.region && <span style={{ color: REGION_STYLE[row.region].color }}>{REGION_NAME[row.region]} region</span>}</p>
          <section className="st-power" aria-label="Demand">
            <dl>
              <div><dt>Demand</dt><dd>{reading(now.demand, 0, 'MW')}</dd></div>
              <div><dt>Demand met</dt><dd>{reading(now.supply, 0, 'MW')}</dd></div>
              <div><dt>Peak demand</dt><dd>{reading(row.demand, 0, 'MW')}</dd></div>
            </dl>
            {ofPeak != null && <div className="st-meter" aria-hidden><i style={{ width: `${Math.min(100, ofPeak)}%` }} /></div>}
            <p>{ofPeak != null && <span><b>{fmt(ofPeak)}%</b> of peak on {REPORT_DATE}</span>}{now.supply != null && <span className={shortfall > 0 ? 'st-tag short' : 'st-tag'}>{shortfall > 0 ? `${fmt(shortfall)} MW shortage` : 'No shortage'}</span>}</p>
          </section>
          <section className="st-mix" aria-label="Installed capacity">
            <header><h3>Installed capacity</h3><p>{reading(now.installed, 0, 'MW')}</p></header>
            <div className="mix-bar" aria-hidden>{CAPACITY.map(([k, , , color]) => !!now.capacity[k] && <i key={k} style={{ flexGrow: now.capacity[k]!, background: color }} />)}</div>
            <ul>
              {CAPACITY.map(([k, label, Icon, color]) => source(label, Icon, color, now.capacity[k] || null, now.capacity[k] && now.installed ? `${fmt((now.capacity[k]! / now.installed) * 100, 1)}% of total` : '', extra[k]))}
              {source('BESS', BatteryCharging, '#7C6BC4', row.bess, 'Storage')}
            </ul>
          </section>
        </div>
      </div>
  )
}

export function StateDialog({ row, onClose }: { row: AtlasRow; onClose: () => void }) {
  return (
    <Dialog title={row.state} onClose={onClose}>
      <StateFigures map row={row} />
    </Dialog>
  )
}

/** The state the map has zoomed in on. It slides in from the right, and stays in the page so that it can slide out. Esc and browser Back close it, like a popup. */
function StatePanel({ row, panel, onClose }: { row: AtlasRow | null; panel: RefObject<HTMLElement | null>; onClose: () => void }) {
  const last = useRef(row)
  if (row) last.current = row
  const shown = last.current, open = !!row
  const latest = useRef(onClose)
  latest.current = onClose
  useEffect(() => {
    if (!open) return
    const id = `${Date.now()}-${Math.random()}`
    history.pushState({ ...history.state, dialog: id }, '')
    panel.current!.focus({ preventScroll: true })
    const pop = () => { if (history.state?.dialog !== id) latest.current() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) history.back() }
    addEventListener('popstate', pop)
    addEventListener('keydown', key)
    return () => { removeEventListener('popstate', pop); removeEventListener('keydown', key) }
  }, [open])
  return (
    <aside ref={panel} className="state-panel" aria-label={shown?.state} inert={!open} tabIndex={-1}>
      {shown && <>
        <header><h2>{shown.state}</h2><IconButton label="Back to India" icon={X} onClick={() => history.back()} /></header>
        <StateFigures key={shown.state} row={shown} />
      </>}
    </aside>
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

export { SOURCES }
export const MARKETS = [['RTM', 'Real-time'], ['DAM', 'Day-ahead'], ['GDAM', 'Green day-ahead'], ['HPDAM', 'High price day-ahead'], ['TAM', 'Term-ahead']] as const
export const DAY = Array.from({ length: 96 }, (_, b) => blockSnapshot(b))
/** All-India installed capacity, in the same source order as generation. */
export const INSTALLED = SOURCES.map(([, label, icon, color]) => ({ label, icon, color, mw: fuels.find((f) => f.fuel === label)!.gw * 1000 }))

/** Demand beside generation, each in a 15-minute block. The block is written once when both share it; two peaks may not. */
function Readings({ peak, demand, generation }: { peak?: boolean; /** The block of each reading. */ demand: number; generation: number }) {
  const when = (b: number) => <p className="when"><b>Block {b + 1}</b> {blockTime(b)}–{blockTime(b + 1)}</p>
  const shared = demand === generation
  const reading = (label: string, mw: number, b: number) => <div><dt>{peak && 'Peak '}{label}</dt><dd>{fmt(mw)} <small>MW</small>{!shared && when(b)}</dd></div>
  return (
    <div className={peak ? 'readings peak' : 'readings'}>
      <dl>{reading('Demand', DAY[demand].demand, demand)}{reading('Generation', DAY[generation].totalGeneration, generation)}</dl>
      {shared && when(demand)}
    </div>
  )
}

/** Move since the previous block. Says nothing when there is none. */
export function Move({ by }: { by: number }) {
  const text = fmt(Math.abs(by), 2)
  if (text === '0.00') return null
  return <span className="move" title="Change from previous block"><i aria-hidden>{by > 0 ? '▲' : '▼'}</i><span className="sr">{by > 0 ? 'up' : 'down'} </span>{text}</span>
}

const HZ_SAYS = { normal: 'Within band', alert: 'Outside band', critical: 'Critical' }
const HZ_ENDS = [49.8, 50.2]
const hzAt = (hz: number) => `${Math.min(100, Math.max(0, ((hz - HZ_ENDS[0]) / (HZ_ENDS[1] - HZ_ENDS[0])) * 100))}%`
/** Grid frequency in the running block, on a scale with the allowed band in green. Its colour is its level: green, red, or a full red label when critical. */
function Frequency({ block }: { block: number }) {
  const hz = Math.round(frequencyCurve[block] * 100) / 100, level = hzLevel(hz)
  return (
    <section className={`atlas-hz ${level}`} aria-label="Grid frequency">
      <h2>Grid Frequency</h2><span className="hz-says">{HZ_SAYS[level]}</span>
      <p><b>{fmt(hz, 2)}</b> Hz</p><span>{fmtSigned(hz - 50, 2)} Hz vs 50.00</span>
      <div className="hz-scale" style={{ '--from': hzAt(HZ_BAND[0]), '--to': hzAt(HZ_BAND[1]) } as CSSProperties} aria-hidden>
        <i style={{ left: hzAt(50) }} /><b style={{ left: hzAt(hz) }} />
        <small>{fmt(HZ_ENDS[0], 2)}</small><small className="limit" style={{ left: 'var(--from)' }}>{fmt(HZ_BAND[0], 2)}</small><small className="limit" style={{ left: 'var(--to)' }}>{fmt(HZ_BAND[1], 2)}</small><small>{fmt(HZ_ENDS[1], 2)}</small>
      </div>
    </section>
  )
}

/** The full views the cards lead to, for Level 2, by link id: #/atlas/reservoir. */
type View = { title: string; wide?: boolean; View: (p: { open: string }) => JSX.Element }
const PAGES: Record<string, View> = {
  power: { title: 'Demand Supply Position', View: Power },
  regions: { title: 'Region wise Position', View: Regions },
  generation: { title: 'Region Wise Generation', wide: true, View: SourceWise },
  sources: { title: 'Renewable Generation', wide: true, View: SourceWise },
  reservoir: { title: 'Reservoir and Coal Stock', View: Stocks },
  plants: { title: 'Reservoir and Coal Stock', View: () => <Stocks open="coal" /> },
}
const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10) // in India
/** What a full view can be narrowed to. There are figures for one day. */
const choicesOf = (id: string): Choices => ({
  period: 'Latest day', dates: [today()], blocks: 'figures',
  blockNote: id === 'reservoir' || id === 'plants' ? 'Reservoir and coal stock is reported once a day, so these figures are the same in every time block.' : id === 'prices' ? 'Prices are in up to the block running now.' : undefined,
})
/** Each full view with its date and time block pickers. */
export const VIEWS: Record<string, View> = Object.fromEntries(Object.entries(PAGES).map(([id, page]) => [id, { ...page, View: (p: { open: string }) => <Narrow {...choicesOf(id)}><page.View {...p} /></Narrow> }]))
/** Market Price, shown as Real Time under Power Exchange in Market Monitoring. */
export const RealTimePrices = () => <Narrow {...choicesOf('prices')}><Prices /></Narrow>
/** On Level 2, one section in the menu row for each card on the map: its view, a shorter name for narrow screens, and further views that belong to it. */
const PANELS: [id: string, short: string, also?: string][] = [['power', 'Demand Supply'], ['regions', 'Region-wise'], ['generation', 'Source-wise', 'sources'], ['reservoir', 'Reservoir and Coal', 'plants']]
function PanelTabs({ open, onOpen }: { open: string | null; onOpen: (id: string | null) => void }) {
  const roomy = useMedia('(min-width: 1440px)')
  return <PageMenu value={open && (PANELS.find(([id, , also]) => id === open || also === open)?.[0] ?? '')} onOpen={onOpen} options={PANELS.map(([id, short]) => ({ value: id, label: roomy ? VIEWS[id].title : short }))} />
}

/** One card beside the map, with its summary as children. On Level 1 a click anywhere on it opens `detail` in a popup, and the button in its header leads to `full`. On Level 2 it has neither: the menu row has every full view. */
function Card({ title, live, note, full, detail, children }: { title: string; /** Its figures follow the running block. */ live?: boolean; note?: string; full: string; detail: ReactNode; children: ReactNode }) {
  const { level } = useAccount()
  const card = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <section ref={card} className="float" aria-label={title}>
      <header><h2>{level === 1 ? <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>{title}</button> : title}</h2>{live && <span className="live"><i aria-hidden />Live</span>}{level === 1 && <Button variant="soft" icon={Lock} title="Premium" aria-label={`Full View (Premium): ${title}`} aria-haspopup="dialog" onClick={() => { location.hash = full }}>Full View</Button>}</header>
      {children}
      {open && (
        <Dialog title={title} from={card} onClose={() => setOpen(false)}>
          {note && <InDialogHeader><span className="card-note">{note}</span></InDialogHeader>}
          <div className="card-detail"><FilterPlace value={null}>{detail}</FilterPlace></div>
        </Dialog>
      )}
    </section>
  )
}

type Fact = { icon: LucideIcon; label: string; value: string; unit?: string; note?: ReactNode; color: string }
/** The key figures of a card's popup, in one row of tiles. */
const Facts = ({ items }: { items: Fact[] }) => (
  <dl className="facts">{items.map(({ icon: Icon, label, value, unit, note, color }) => (
    <div key={label} style={{ '--c': color } as CSSProperties}><dt><i aria-hidden><Icon size={14} /></i>{label}</dt><dd>{value} <small>{unit}</small></dd>{note && <dd className="note">{note}</dd>}</div>
  ))}</dl>
)

/** Demand so far today, under the chart in the popup. */
function DemandFacts({ block, peak }: { block: number; peak: number }) {
  const past = DAY.slice(0, block + 1).map((d) => d.demand)
  const gap = DAY[block].totalGeneration - DAY[block].demand, low = Math.min(...past), average = sum(past) / past.length
  return <Facts items={[
    { icon: Scale, label: gap < 0 ? 'Deficit Now' : 'Surplus Now', value: fmt(Math.abs(gap)), unit: 'MW', color: gap < 0 ? '#D64545' : '#2E8B57' },
    { icon: Activity, label: 'Average Demand', value: fmt(average), unit: 'MW', note: 'So far today', color: C[0] },
    { icon: TrendingDown, label: 'Lowest Demand', value: fmt(low), unit: 'MW', note: `Block ${past.indexOf(low) + 1}, ${blockTime(past.indexOf(low))}`, color: C[2] },
    { icon: Gauge, label: 'Load Factor', value: fmt((average / DAY[peak].demand) * 100, 1), unit: '%', color: C[1] },
  ]} />
}

const Bar = ({ pct, mark, color }: { pct: number; /** A line across the bar to compare with. */ mark?: number; color: string }) => (
  <span className="level-bar" style={{ '--c': color } as CSSProperties} aria-hidden><i style={{ width: `${Math.min(100, pct)}%` }} />{mark !== undefined && <em style={{ left: `${mark}%` }} />}</span>
)
/** A figure over its bar, which is `pct` long. `mark` is a line across the bar to compare with. */
const Level = ({ pct, mark, color, note }: { pct: number; mark?: number; color: string; note: ReactNode }) => (
  <td><span className="level"><b>{fmt(pct)}%</b>{note}</span><Bar pct={pct} mark={mark} color={color} /></td>
)
const REGION_ROWS = REGIONS.map((r) => {
  const rows = fuelsOf(r), gen = sum(rows.map((f) => f.gen))
  return { id: r, name: REGION_NAME[r], color: REGION_STYLE[r].color, gen, gw: sum(rows.map((f) => f.gw)), re: sum(rows.filter((f) => isRe(f.fuel)).map((f) => f.gen)) }
}).sort((a, b) => b.gen - a.gen)

const ALL_GEN = sum(REGION_ROWS.map((r) => r.gen)), ALL_RE = sum(REGION_ROWS.map((r) => r.re)), ALL_GW = sum(fuels.map((f) => f.gw))
/** Energy generated against what the capacity could generate in a day, %. */
const plf = (mu: number, gw: number) => (mu / (gw * 24)) * 100
const GEN_FACTS: Fact[] = [
  { icon: Zap, label: 'Total Generation', value: fmt(ALL_GEN), unit: 'MU', color: C[0] },
  { icon: Leaf, label: 'Renewable', value: fmt(ALL_RE), unit: 'MU', note: `${fmt((ALL_RE / ALL_GEN) * 100, 1)}% of generation`, color: C[3] },
  { icon: Plug, label: 'Installed Capacity', value: fmt(ALL_GW), unit: 'GW', color: C[1] },
]
/** The day's generation as one column for each region, in its colour on the map. Height is the region's total against the largest; the solid base is its renewable (RE) part. */
const RegionColumns = ({ full }: { /** In the popup: more figures under each column. */ full?: boolean }) => (
  <div className="rgn">
    <p>{full ? 'Generation, MU' : <><b>{fmt(ALL_GEN)}</b> MU, All India</>}<span className="rgn-key"><i />Renewable<i />Conventional</span></p>
    <ul>{REGION_ROWS.map((r) => (
      <li key={r.id} style={{ '--c': r.color } as CSSProperties}>
        <div><b>{fmt(r.gen, 1)} <small>MU</small></b><span className="rgn-bar" style={{ '--h': r.gen / REGION_ROWS[0].gen } as CSSProperties} aria-hidden><i style={{ height: `${(r.re / r.gen) * 100}%` }} /></span></div>
        <h3 title={r.name}>{r.name.replace('North-', 'N-')}</h3>
        {full ? (
          <dl>
            <div className="lead"><dt>of All India</dt><dd>{fmt((r.gen / ALL_GEN) * 100, 1)}%</dd></div>
            <div className="re"><dt>Renewable</dt><dd>{fmt((r.re / r.gen) * 100, 1)}%</dd><dd className="bar"><Bar pct={(r.re / r.gen) * 100} color={r.color} /></dd><dd className="note">{fmt(r.re, 1)} MU</dd></div>
            <div><dt>Installed</dt><dd>{fmt(r.gw, 1)} <small>GW</small></dd></div>
            <div><dt><abbr title="Plant load factor">PLF</abbr></dt><dd>{fmt(plf(r.gen, r.gw), 1)}%</dd></div>
          </dl>
        ) : <p><b>{fmt((r.re / r.gen) * 100, 1)}% <abbr title="Renewable">RE</abbr></b><small>{fmt(r.re, 1)} MU</small></p>}
      </li>
    ))}</ul>
  </div>
)

/** The day's generation by source, renewable (solar, wind and hydro) beside the rest. Every share is of all generation. */
const MIX = [{ name: 'Renewable', re: true }, { name: 'Conventional', re: false }].map(({ name, re }) => {
  const items = SOURCES.filter(([, label]) => isRe(label) === re).map(([, label, icon, color]) => ({ label, icon, color, mu: fuels.find((f) => f.fuel === label)!.gen, gw: fuels.find((f) => f.fuel === label)!.gw })).sort((a, b) => b.mu - a.mu)
  return { name, re, items, mu: sum(items.map((i) => i.mu)), gw: sum(items.map((i) => i.gw)) }
})
const ofAll = (mu: number) => (mu / DAY_MU.generation) * 100
const SourceMix = () => (
  <div className="mix-card">
    <div className="mix-bar" aria-hidden>{MIX.flatMap((g) => g.items).map((i) => <i key={i.label} style={{ flexGrow: i.mu, background: i.color }} />)}</div>
    {MIX.map((g) => (
      <section key={g.name} className={g.re ? 're' : undefined} aria-label={g.name}>
        <header><h3>{g.name}</h3><b>{fmt(ofAll(g.mu), 1)}%</b><span>MU</span></header>
        <ul>{g.items.map(({ label, icon: Icon, color, mu }) => (
          <li key={label} style={{ '--c': color } as CSSProperties}>
            <i aria-hidden><Icon size={12} strokeWidth={2} /></i><span title={label}>{label.replace(' and lignite', '')}</span><small>{fmt(mu, 1)}</small><b>{fmt(ofAll(mu), 1)}%</b>
            <div aria-hidden><i style={{ width: `${(mu / g.mu) * 100}%` }} /></div>
          </li>
        ))}</ul>
      </section>
    ))}
  </div>
)

/** The same in the popup: a ring of every source, beside a table that adds capacity and PLF. */
const SourceDetail = () => {
  const items = MIX.flatMap((g) => g.items)
  return (
    <div className="src">
      <div className="src-ring">
        <svg viewBox="0 0 120 120" aria-hidden>{items.map((i, n) => (
          <circle key={i.label} cx="60" cy="60" r="49" pathLength="100" stroke={i.color} strokeDasharray={`${ofAll(i.mu) - 0.7} 100`} strokeDashoffset={-sum(items.slice(0, n).map((x) => ofAll(x.mu)))} />
        ))}</svg>
        <p><b>{fmt(ofAll(MIX[0].mu), 1)}%</b>Renewable</p>
      </div>
      <table className="atlas-table">
        <thead><tr><th scope="col">Source</th><th scope="col">Share</th><th scope="col">Generation <small>MU</small></th><th scope="col">Installed <small>GW</small></th><th scope="col"><abbr title="Plant load factor">PLF</abbr> <small>%</small></th></tr></thead>
        {MIX.map((g) => (
          <tbody key={g.name} className={g.re ? 're' : undefined}>
            <tr className="group"><th scope="rowgroup">{g.name}</th><td>{fmt(ofAll(g.mu), 1)}%</td><td>{fmt(g.mu, 1)}</td><td>{fmt(g.gw, 1)}</td><td>{fmt(plf(g.mu, g.gw), 1)}</td></tr>
            {g.items.map(({ label, icon: Icon, color, mu, gw }) => (
              <tr key={label} style={{ '--c': color } as CSSProperties}>
                <th scope="row"><i aria-hidden><Icon size={13} /></i>{label}</th>
                <td><span className="src-share"><Bar pct={ofAll(mu)} color={color} /><b>{fmt(ofAll(mu), 1)}%</b></span></td><td>{fmt(mu, 1)}</td><td>{fmt(gw, 1)}</td><td>{fmt(plf(mu, gw), 1)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

const coalTotal = (k: 'stock' | 'norm' | 'req') => sum(coalPlants.map((p) => p[k]))
const STOCK_ROWS = REGIONS.map((r) => ({ id: r, name: REGION_NAME[r], water: reservoirsByRegion.find((w) => w.region === r)!, coal: coalByRegion.find((c) => c.region === r)! }))
const coalColor = (status: string) => COAL_TONES.find(([s]) => s === status)![1]
const Off = ({ by }: { by: number }) => <small className={by < 0 ? 'bad' : 'good'}>{fmtSigned(by)}</small>
const CAP = sum(reservoirs.map((r) => r.cap))
/** All India: reservoir storage and its 10-year normal, % of capacity, and coal stock, % of the norm. */
const LEVEL = (sum(reservoirs.map((r) => r.live)) / CAP) * 100, NORMAL = sum(reservoirs.map((r) => r.normal * r.cap)) / CAP, COAL = (coalTotal('stock') / coalTotal('norm')) * 100
const CRITICAL = coalPlants.filter((p) => p.status === 'Critical').length
const StockHeadline = () => (
  <dl className="headline stock-lines">
    <div><dt>Reservoir</dt><dd>{fmt(LEVEL)}%</dd><dd className="note"><Off by={LEVEL - NORMAL} /> vs normal</dd><dd className="bar"><Bar pct={LEVEL} mark={NORMAL} color={C[2]} /></dd></div>
    <div><dt>Coal stock</dt><dd>{fmt(COAL)}%</dd><dd className="note">{CRITICAL} of {coalPlants.length} plants critical</dd><dd className="bar"><Bar pct={COAL} color={COAL_TONES[1][1]} /></dd></div>
  </dl>
)
/** Reservoir level and coal stock: All India in tiles, then a row for each region. */
const Stock = () => (
  <div className="stock-card">
    <Facts items={[
      { icon: Waves, label: 'Reservoir Level', value: fmt(LEVEL), unit: '% full', note: <><Off by={LEVEL - NORMAL} /> vs normal</>, color: C[2] },
      { icon: Droplets, label: 'Live Storage', value: fmt(sum(reservoirs.map((r) => r.live)), 1), unit: 'BCM', note: `of ${fmt(CAP, 1)} BCM in ${reservoirs.length} reservoirs`, color: C[2] },
      { icon: Factory, label: 'Coal Stock', value: fmt(COAL), unit: '% of norm', note: `${fmt(coalTotal('stock') / 1000, 1)} of ${fmt(coalTotal('norm') / 1000, 1)} Mt`, color: '#B7791F' },
      { icon: CalendarDays, label: 'Coal Cover', value: fmt(coalTotal('stock') / coalTotal('req'), 1), unit: 'days', note: `${CRITICAL} of ${coalPlants.length} plants critical`, color: '#B7791F' },
    ]} />
    <table className="atlas-table levels">
      <thead><tr><th scope="col">Region</th><th scope="col">Level <small title="The line on each bar is the 10-year normal"><i aria-hidden />normal</small></th><th scope="col">Coal <small>stock and cover</small></th><th scope="col"><abbr title="Plants with critical coal stock, of all plants">Critical</abbr></th></tr></thead>
      <tbody>{STOCK_ROWS.map(({ id, name, water, coal }) => (
        <tr key={id}>
          <th scope="row"><i style={{ background: REGION_STYLE[id].color }} aria-hidden />{name}</th>
          <Level pct={water.pct} mark={water.normal} color={C[2]} note={<span><small>{fmt(water.live, 1)} BCM</small><Off by={water.pct - water.normal} /></span>} />
          <Level pct={coal.pct} color={coalColor(coal.status)} note={<span><small>{fmt(coal.stock / 1000, 1)} Mt</small><small>{fmt(coal.days, 1)} days</small></span>} />
          <td><span className={coal.critical ? 'tag' : 'tag none'}>{coal.critical}/{coal.plants}</span></td>
        </tr>
      ))}</tbody>
    </table>
  </div>
)

type MarketId = (typeof MARKETS)[number][0]
const MARKET_COLOR: Record<MarketId, string> = { RTM: C[0], DAM: C[1], GDAM: C[3], HPDAM: C[2], TAM: '#7C5CBF' }
/** What the card and its popup have room for. The full view and the phone list every market. */
const MAIN_MARKETS = MARKETS.slice(0, 3)
/** RTM, DAM and GDAM in the running block. */
const MarketTable = ({ block }: { block: number }) => (
  <table className="atlas-table market">
    <thead><tr><th scope="col">Market</th><th scope="col"><abbr title="Market clearing price">MCP</abbr> <small>₹/MWh</small></th><th scope="col"><abbr title="Market clearing volume">MCV</abbr> <small>MW</small></th></tr></thead>
    <tbody>{MAIN_MARKETS.map(([m, name]) => {
      const now = DAY[block]
      return (
        <tr key={m} style={{ '--c': MARKET_COLOR[m] } as CSSProperties}>
          <th scope="row"><b>{m}</b><span>{name}</span></th>
          <td className="mcp">{fmt(now.prices[m] * 1000)}</td>
          <td>{fmt(now.volumes[m])}</td>
        </tr>
      )
    })}</tbody>
  </table>
)

const PRICE_ROWS = DAY.map((d, b) => ({ block: b + 1, title: `Block ${b + 1}, ${blockTime(b)}–${blockTime(b + 1)}`, ...Object.fromEntries(MARKETS.map(([m]) => [m, d.prices[m] * 1000])) }))
/** A tile for each market: its price in the running block, its range so far today and its cleared volume. */
const MarketTiles = ({ block, blocks, markets }: { block: number; /** Averages of these blocks, in place of the running one. */ blocks?: number[]; markets: readonly (typeof MARKETS)[number][] }) => (
  <div className="mkt" style={{ '--n': markets.length } as CSSProperties}>{markets.map(([m, name]) => {
    const past = (blocks ? blocks.map((b) => DAY[b]) : DAY.slice(0, block + 1)).map((d) => d.prices[m] * 1000), now = blocks ? (past.length ? sum(past) / past.length : null) : past[block]
    const by = block && !blocks ? Math.round(past[block]) - Math.round(past[block - 1]) : 0
    // TAM is priced by contract, not by block, so it has no range over the day.
    const range = m === 'TAM' ? [['Latest price', 'By contract']] : past.length ? [['Low', fmt(Math.min(...past))], ['Average', fmt(sum(past) / past.length)], ['High', fmt(Math.max(...past))]] : []
    return (
      <section key={m} style={{ '--c': MARKET_COLOR[m] } as CSSProperties} aria-label={name}>
        <header><b>{m}</b><span title={name}>{name}</span></header>
        <p><b>{fmt(now)}</b> ₹/MWh{by !== 0 && <span title="Change from previous block"><i aria-hidden>{by > 0 ? '▲' : '▼'}</i><span className="sr">{by > 0 ? 'up' : 'down'} </span>{fmt(Math.abs(by))}</span>}</p>
        <dl>{[...range, ['MCV, MW', fmt(blocks ? sum(blocks.map((b) => DAY[b].volumes[m])) / blocks.length : DAY[block].volumes[m])]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
    )
  })}</div>
)
/** The card's popup: the main markets, over the prices of the blocks so far. */
const MarketDetail = ({ block }: { block: number }) => (
  <>
    <MarketTiles block={block} markets={MAIN_MARKETS} />
    <div className="atlas-chart"><Chart label="Market clearing price so far today" yName="MCP so far today" data={PRICE_ROWS.slice(0, block + 1)} x="block" unit="₹/MWh" series={MAIN_MARKETS.map(([m]) => ({ key: m, name: m, color: MARKET_COLOR[m] }))} /></div>
  </>
)

const blockRows = (v: (d: (typeof DAY)[number], m: MarketId) => number) => DAY.map((d, b) => {
  const values = Object.fromEntries(MARKETS.map(([m]) => [m, v(d, m)])) as Record<MarketId, number>
  return { block: b + 1, time: `${blockTime(b)}–${blockTime(b + 1)}`, title: PRICE_ROWS[b].title, ...values, total: sum(Object.values(values)) }
})
const MARKET_FIGURES = {
  price: { title: 'Market clearing price', short: 'MCP', unit: '₹/MWh', rows: blockRows((d, m) => d.prices[m] * 1000) },
  volume: { title: 'Market clearing volume', short: 'MCV', unit: 'MW', rows: blockRows((d, m) => d.volumes[m]) },
}
/** A figure on its market's colour: the deeper, the nearer to the highest of the day so far. */
const Heat = ({ m, value, low, high }: { m: MarketId; value: number; low: number; high: number }) => (
  <span className="heat" style={{ '--c': MARKET_COLOR[m], '--a': `${high > low ? 5 + ((value - low) / (high - low)) * 33 : 0}%` } as CSSProperties}>{fmt(value)}</span>
)
/** Market Price in full: every market in each block so far today. One switch sets price or volume, the other a chart or a table. Phones show both, one under the other. */
function Prices() {
  const block = useBlock(), { blocks, name } = useWhen(), phone = usePhone()
  const [show, setShow] = useState<'price' | 'volume'>('price'), [view, setView] = useState<TableOrChart>('table')
  const { title, short, unit, rows: day } = MARKET_FIGURES[show]
  /** The blocks picked that have come. */
  const past = blocks?.filter((b) => b <= block)
  const soFar = day.slice(0, block + 1), rows = past ? soFar.filter((r) => past.includes(r.block - 1)) : soFar, volume = show === 'volume'
  const ranges = MARKETS.map(([m]) => { const all = rows.map((r) => r[m]); return { m, low: Math.min(...all), high: Math.max(...all) } })
  const toggles = <><Segmented label="Figure" value={show} onChange={setShow} options={[{ value: 'price', label: 'Price' }, { value: 'volume', label: 'Volume' }]} />{!phone && <ViewToggle value={view} onChange={setView} />}</>
  return (
    <PageBody
      kpis={phone ? MARKETS.map(([m, title]) => ({ label: `${title} (${m})`, value: fmt(past ? sum(past.map((b) => DAY[b].prices[m])) / past.length * 1000 : DAY[block].prices[m] * 1000), unit: '₹/MWh', sub: past ? `average, ${name}` : `${fmt(DAY[block].volumes[m])} MW cleared` })) : []}
      top={<MarketTiles block={block} blocks={past} markets={MARKETS} />}
      panes={[
        { id: 'chart', label: 'Chart', node: (
          <Panel title={title} actions={toggles}>
            <Chart label={`${title} so far today`} data={soFar} marks={past} markName={name} x="block" ends={!volume} now={block + 1} unit={unit} series={MARKETS.map(([m]) => ({ key: m, name: m === 'TAM' && !volume ? 'TAM (latest)' : m, color: MARKET_COLOR[m], type: volume ? 'area' as const : m === 'RTM' ? 'soft' as const : 'line' as const, dashed: m === 'TAM' }))} />
          </Panel>
        ) },
        { id: 'table', label: 'Table', node: (
          <TablePanel key={show} title={`Block-wise ${show}${name && `, ${name}`}`} actions={!phone && toggles} rows={rows} initialSort={{ key: 'block', dir: -1 }} columns={[
            { key: 'block', label: 'Block', kind: 'num', render: (r) => r.block === block + 1 ? <><em className="now">Now</em>{r.block}</> : r.block }, { key: 'time', label: 'Time', kind: 'mono' },
            ...ranges.map(({ m, low, high }) => ({ key: m, color: MARKET_COLOR[m], render: (r: (typeof rows)[number]) => <Heat m={m} value={r[m]} low={low} high={high} />, label: `${m} ${short}`, unit: m === 'TAM' && !volume ? `${unit}, latest` : unit, kind: 'num' as const })),
            ...(volume ? [{ key: 'total' as const, label: 'Total', unit, kind: 'num' as const }] : []),
          ]} />
        ) },
      ].filter((p) => phone || p.id === view)}
    />
  )
}

export function PowerAtlas() {
  const block = useBlock()
  const now = DAY[block]
  // Highest so far today; later blocks have not happened yet.
  const peakOf = (k: 'demand' | 'totalGeneration') => DAY.slice(0, block + 1).reduce((top, d, b) => (d[k] > DAY[top][k] ? b : top), 0)
  const peak = peakOf('demand'), peakGen = peakOf('totalGeneration')
  const [state, setState] = useState<AtlasRow | null>(null)
  useTarget('#/atlas', (t) => setState(rowOf(t.id)))
  const roomy = useMedia('(min-width: 1280px)') // the map has a panel beside it; below that a state opens in a popup
  const panel = useRef<HTMLElement>(null)
  const focus = roomy ? state : null
  const page = useFullPage()
  const [open, setOpen] = useLinkedView(page)
  const layer = open && open !== 'demand' && open in LAYERS ? (open as Layer) : null
  const view = open ? VIEWS[open] : undefined
  // Kept from one render to the next, so that opening a state does not draw every chart again while the map moves.
  const position = (
    <div className="hero">
      <Readings demand={block} generation={block} />
      <Readings peak demand={peak} generation={peakGen} />
      <Frequency block={block} />
    </div>
  )
  const [left, right] = useMemo(() => [
    <>
      <Card live title="Demand Supply Position" note="Today, IST" full="#/atlas/power" detail={<>{position}<div className="atlas-chart"><PowerChart frequency={false} /></div><DemandFacts block={block} peak={peak} /></>}>
        <div className="card-full">{position}</div>
      </Card>
      <Card title="Region wise Position" note="Full day" full="#/atlas/regions" detail={<><Facts items={GEN_FACTS} /><RegionColumns full /></>}><div className="card-full"><RegionColumns /></div></Card>
    </>,
    <>
      <Card title="Region Wise Generation" note="Full day, MU" full="#/atlas/generation" detail={<><Facts items={GEN_FACTS} /><SourceDetail /></>}><div className="card-full"><SourceMix /></div></Card>
      <Card title="Reservoir and Coal Stock" note={`${CRITICAL}/${coalPlants.length} plants critical`} full="#/atlas/reservoir" detail={<Stock />}><StockHeadline /></Card>
      <Card title="Market Price" note={`Block ${block + 1}, ${blockTime(block)}–${blockTime(block + 1)}`} full="#/market/realtime" detail={<MarketDetail block={block} />}><div className="card-full"><MarketTable block={block} /></div></Card>
    </>,
  ], [block])
  const close = () => setOpen(null)
  const full = layer ? <FullView titled key={layer} title={`${LAYERS[layer].name} (${LAYERS[layer].unit})`} view={layer} onClose={close}><LayerDetail layer={layer} /></FullView>
    : open && view ? <FullView key={page ? 'page' : open} wide={view.wide} title={view.title} view={open} onClose={close}><view.View key={open} open={open} /></FullView> : null
  const menu = page && <PanelTabs open={full ? open : null} onOpen={setOpen} />
  if (page && full) return <>{menu}{full}</>
  return <>
    {menu}
    <div className={focus ? 'atlas focused' : 'atlas'} onClick={(e) => { if (focus && !(e.target as Element).closest('path, aside')) history.back() }}>
      <IndiaMap values={now.states} name="Demand" unit="MW" regions={MAP_REGIONS} focus={focus?.state} beside={panel} onSelect={(s) => (s === focus?.state ? history.back() : setState(rowOf(s)))} />
      <div className="atlas-side" role="region" aria-label="Demand and supply" tabIndex={0} inert={!!focus}>
        {left}
      </div>
      <div className="atlas-side right" role="region" aria-label="Sources, stock and price" tabIndex={0} inert={!!focus}>
        {right}
      </div>
      {roomy && <StatePanel row={focus} panel={panel} onClose={() => setState(null)} />}
      {state && !roomy && <StateDialog row={state} onClose={() => setState(null)} />}
      {full}
    </div>
  </>
}
