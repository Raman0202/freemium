import { useId, useRef, type CSSProperties } from 'react'
import { ArrowRight, CalendarDays, ChevronDown, X, type LucideIcon } from 'lucide-react'
import { ResponsiveContainer, Treemap } from 'recharts'
import { MAP_VIEWBOX, STATE_PATHS } from '../data/india-map.ts'
import { fmt, fmtSigned } from '../lib/format.ts'
import { C, Legend } from './charts.tsx'
import { Button, IconButton } from './controls.tsx'
import { boundsOf, type MapRegion } from './IndiaMap.tsx'

type Tile = { x: number; y: number; width: number; height: number; depth: number; index: number; label: string; value: number; top: number }
function ShareTile({ x, y, width, height, depth, index, label, value, top }: Partial<Tile>) {
  if (depth !== 1 || width! < 4 || height! < 4) return null
  return (
    <foreignObject x={x! + 1} y={y! + 1} width={width! - 2} height={height! - 2}>
      <div className={index! < top! ? 'tile lead' : 'tile'} title={`${label}: ${fmt(value!, 1)}%`}>
        {width! > 34 && height! > 20 && <b>{fmt(value!, 1)}%</b>}
        {width! > 52 && height! > 52 && <span>{label}</span>}
      </div>
    </foreignObject>
  )
}
/** Every share as an area of one rectangle, with the `top` largest picked out. `items` must be sorted, largest first. */
export function ShareMap({ items, name, top }: { items: { label: string; value: number }[]; name: string; top: number }) {
  return (
    <div className="chart">
      <div className="chart-top"><span>{name}</span><Legend series={[{ name: `Top ${top}`, color: C[0], type: 'bar' }, { name: 'Others', color: '#A6C6CA', type: 'bar' }]} /></div>
      <div className="chart-plot" role="img" aria-label={`${name}. ${items.map((i) => `${i.label} ${fmt(i.value, 1)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%"><Treemap data={items} dataKey="value" nameKey="label" isAnimationActive={false} content={<ShareTile top={top} />} /></ResponsiveContainer>
      </div>
    </div>
  )
}

export type RegionNet = { id: string; label: string; buy: number; sell: number; net: number; /** Label position in the map's own units. */ at: [number, number] }
/** India by region: teal sells, orange buys, and a stronger colour is a bigger net position. */
export function RegionMap({ regions, regionOf, unit, onOpen }: { regions: RegionNet[]; regionOf: (state: string) => string | undefined; unit: string; onOpen?: (region: string) => void }) {
  const max = Math.max(...regions.map((r) => Math.abs(r.net))) || 1
  const color = (r?: RegionNet) => (r ? `color-mix(in srgb, ${r.net < 0 ? C[1] : C[0]} ${20 + (Math.abs(r.net) / max) * 80}%, #fff)` : '#EEF1F5')
  return (
    <div className="chart">
      <div className="chart-top"><span>Sold minus bought ({unit})</span><Legend series={[{ name: 'Sells more', color: C[0], type: 'bar' }, { name: 'Buys more', color: C[1], type: 'bar' }]} /></div>
      <div className={onOpen ? 'region-map opens' : 'region-map'}>
        <svg viewBox={MAP_VIEWBOX} aria-hidden>
          {Object.entries(STATE_PATHS).map(([s, path]) => <path key={s} d={path} fill={color(regions.find((r) => r.id === regionOf(s)))} onClick={onOpen && (() => { const r = regionOf(s); if (r) onOpen(r) })} />)}
          {regions.map((r) => <text key={r.id} x={r.at[0]} y={r.at[1]}>{fmtSigned(r.net, 0)}</text>)}
        </svg>
        <ul>{regions.map((r) => (
          <li key={r.id} style={{ '--c': color(r) } as CSSProperties}>
            <b>{onOpen ? <button type="button" onClick={() => onOpen(r.id)}>{r.label}</button> : r.label}</b><strong>{r.net < 0 ? 'Buys' : 'Sells'} {fmt(Math.abs(r.net), 1)} more</strong>
            <small>Bought {fmt(r.buy)}, sold {fmt(r.sell)}</small>
          </li>
        ))}</ul>
      </div>
    </div>
  )
}

/** A few figures in one row, along the foot of a panel. */
export const Facts = ({ items }: { items: { icon: LucideIcon; label: string; value: string; unit?: string; help?: string }[] }) => (
  <dl className="panel-facts">{items.map((f) => <div key={f.label} title={f.help}><i aria-hidden><f.icon size={15} /></i><dt>{f.label}</dt><dd><b>{f.value}</b> {f.unit}</dd></div>)}</dl>
)

export type Metric = { /** Short name of the market, in its colour. */ tag: string; color: string; figures: { label: string; value: string; unit?: string }[]; /** Opens under the figure. */ title: string; period: string; head: [string, string]; rows: { tag?: string; label: string; note?: string; value: string; unit?: string; sub?: string }[]; more: string; onMore: () => void }
function MetricCell({ m }: { m: Metric }) {
  const id = useId()
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const place = () => {
    const r = btn.current!.getBoundingClientRect(), s = pop.current!.style, w = Math.min(400, innerWidth - 16)
    s.width = `${w}px`
    s.top = `${r.bottom + 8}px`
    s.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`
    s.maxHeight = `${innerHeight - r.bottom - 20}px`
  }
  return (
    <>
      <button ref={btn} type="button" className="metric" style={{ '--c': m.color } as CSSProperties} popoverTarget={id} aria-haspopup="dialog">
        <strong>{m.tag}</strong>
        {m.figures.map((f) => <span key={f.label}><small>{f.label}</small><b>{f.value}{f.unit && <em> {f.unit}</em>}</b></span>)}
        <ChevronDown size={14} aria-hidden />
      </button>
      <div ref={pop} id={id} popover="auto" className="metric-pop" role="dialog" aria-label={m.title} onBeforeToggle={place}>
        <header><h3>{m.title}</h3><small>{m.period}</small><IconButton label="Close" icon={X} popoverTarget={id} popoverTargetAction="hide" /></header>
        <p><span>{m.head[0]}</span><span>{m.head[1]}</span></p>
        <ul>{m.rows.map((r, i) => (
          <li key={i}>
            {r.tag && <PlatformTag name={r.tag} />}
            <span><b>{r.label}</b>{r.note && <small title={r.note}>{r.note}</small>}</span>
            <span><b>{r.value}{r.unit && <small> {r.unit}</small>}</b>{r.sub && <small>{r.sub}</small>}</span>
          </li>
        ))}</ul>
        <Button variant="primary" onClick={() => { pop.current!.hidePopover(); m.onMore() }}>{m.more}</Button>
      </div>
    </>
  )
}
/** Key figures of one period in one strip. Each opens its breakdown. */
export const MetricStrip = ({ period, items }: { period: string; items: Metric[] }) => (
  <section className="metrics" aria-label="Key figures">
    <p><CalendarDays size={14} aria-hidden />{period}</p>
    {items.map((m) => <MetricCell key={m.tag} m={m} />)}
  </section>
)

export const PLATFORM_COLOR: Record<string, string> = { IEX: C[0], PXIL: C[1], HPX: C[2], DEEP: C[4] }
export const PlatformTag = ({ name }: { name: string }) => <span className="venue" style={{ '--c': PLATFORM_COLOR[name] } as CSSProperties}>{name}</span>

export type Route = { from: string; to: string; value: number }
const Place = ({ region: r }: { region?: MapRegion }) => <span className="venue" style={{ '--c': r?.color } as CSSProperties} title={r?.name}>{r?.id}</span>
/** The largest routes, each with its bar in the colour of the seller region. */
export const RouteList = ({ routes, regions }: { routes: Route[]; regions: MapRegion[] }) => {
  const at = (id: string) => regions.find((r) => r.id === id)
  return (
    <ol className="routes">{routes.map((r) => (
      <li key={r.from + r.to}><Place region={at(r.from)} /><ArrowRight size={12} role="img" aria-label="to" /><Place region={at(r.to)} /><div aria-hidden><i style={{ width: `${(r.value / routes[0].value) * 100}%`, background: at(r.from)?.color }} /></div><b>{fmt(r.value)}</b></li>
    ))}</ol>
  )
}

/** Where a region's circle sits: the middle of one of its states. */
const HUB: Record<string, string> = { NR: 'Haryana', WR: 'Madhya Pradesh', SR: 'Karnataka', ER: 'Jharkhand', NER: 'Assam' }
const HUBS = Object.fromEntries(Object.entries(HUB).map(([r, s]) => { const { x, y, w, h } = boundsOf(s); return [r, [x + w / 2, y + h / 2]] })) as Record<string, [number, number]>
const EXCHANGE_AT: [number, number] = [80, 860]
export type Hub = { id: string; gross: number; net: number; exchange: number }
/** Energy between regions on the map of India. A circle is what a region trades, a line runs from seller to buyer in the seller's colour. `net` is bought minus sold. */
export function FlowMap({ hubs, routes, regions }: { hubs: Hub[]; routes: Route[]; regions: MapRegion[] }) {
  const id = useId()
  const top = Math.max(...routes.map((r) => r.value)), big = Math.max(...hubs.map((h) => h.gross))
  const color = (r: string) => regions.find((x) => x.id === r)?.color
  const size = (h: Hub) => 38 + 22 * Math.sqrt(h.gross / big)
  // Bent to its own left, so the two directions between a pair of regions do not cover each other. It stops at the edge of the circle.
  const arc = (r: Route) => {
    const [ax, ay] = HUBS[r.from], [bx, by] = HUBS[r.to], dx = bx - ax, dy = by - ay
    const cx = (ax + bx) / 2 + dy * 0.16, cy = (ay + by) / 2 - dx * 0.16, l = Math.hypot(bx - cx, by - cy), stop = size(hubs.find((h) => h.id === r.to)!) + 16
    return `M${ax} ${ay}Q${cx} ${cy} ${bx - ((bx - cx) / l) * stop} ${by - ((by - cy) / l) * stop}`
  }
  return (
    <div className="flow-map">
      <svg viewBox={MAP_VIEWBOX} role="img" aria-label={`Energy between regions. ${routes.map((r) => `${r.from} to ${r.to} ${fmt(r.value)} MU`).join(', ')}`}>
        <defs>{regions.map((r) => <marker key={r.id} id={id + r.id} viewBox="0 0 10 10" refX="4" refY="5" markerUnits="userSpaceOnUse" markerWidth="30" markerHeight="30" orient="auto"><path d="M0 0L10 5L0 10Z" fill={r.color} /></marker>)}</defs>
        {regions.map((r) => r.states.map((s) => <path key={s} className="state" d={STATE_PATHS[s]} fill={`color-mix(in srgb, ${r.color} 16%, #fff)`} />))}
        {hubs.map((h) => <path key={h.id} className="leg" d={`M${HUBS[h.id].join(' ')}L${EXCHANGE_AT.join(' ')}`}><title>{`${h.id} and power exchanges: ${fmt(h.exchange)} MU`}</title></path>)}
        {routes.map((r) => <path key={r.from + r.to} className="route" d={arc(r)} stroke={color(r.from)} strokeWidth={4 + 14 * (r.value / top)} markerEnd={`url(#${id}${r.from})`}><title>{`${r.from} to ${r.to}: ${fmt(r.value)} MU`}</title></path>)}
        {[...hubs.map((h) => ({ id: h.id, at: HUBS[h.id], r: size(h), fill: h.net > 0 ? C[1] : C[0], tip: `${h.id}: ${h.net > 0 ? 'net buyer' : 'net seller'}, ${fmt(Math.abs(h.net))} MU` })), { id: 'EX', at: EXCHANGE_AT, r: 40, fill: '#64748B', tip: 'Power exchanges' }].map((h) => (
          <g key={h.id}><title>{h.tip}</title><circle cx={h.at[0]} cy={h.at[1]} r={h.r} fill={h.fill} /><text x={h.at[0]} y={h.at[1]}>{h.id}</text></g>
        ))}
      </svg>
      <Legend series={[{ name: 'Net seller', color: C[0], type: 'bar' }, { name: 'Net buyer', color: C[1], type: 'bar' }, { name: 'Exchange trades', color: C[4], dashed: true }]} />
    </div>
  )
}
