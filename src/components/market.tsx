import { useId, useRef, useState, type CSSProperties } from 'react'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ChevronDown, X, type LucideIcon } from 'lucide-react'
import { MAP_VIEWBOX, STATE_PATHS } from '../data/india-map.ts'
import { fmt, fmtSigned } from '../lib/format.ts'
import { C, Legend } from './charts.tsx'
import { Button, IconButton } from './controls.tsx'
import { boundsOf, type MapRegion } from './IndiaMap.tsx'

export type RegionNet = { id: string; label: string; buy: number; sell: number; net: number; /** Label position in the map's own units. */ at: [number, number] }
/** India by region: teal sells, orange buys, and a stronger colour is a bigger net position. Pointing at a region, on the map or in the list, brings it out in both. */
export function RegionMap({ regions, regionOf, unit, onOpen }: { regions: RegionNet[]; regionOf: (state: string) => string | undefined; unit: string; onOpen?: (region: string) => void }) {
  const [on, setOn] = useState<string | null>(null)
  const max = Math.max(...regions.map((r) => Math.abs(r.net))) || 1, most = Math.max(...regions.flatMap((r) => [r.buy, r.sell])) || 1
  const side = (r: RegionNet) => (r.net < 0 ? C[1] : C[0])
  const color = (r: RegionNet) => `color-mix(in srgb, ${side(r)} ${28 + (Math.abs(r.net) / max) * 72}%, #fff)`
  const states = Object.entries(STATE_PATHS), rest = states.filter(([s]) => !regions.some((r) => r.id === regionOf(s)))
  const point = (id: string) => ({ 'data-off': on !== null && on !== id ? '' : undefined, onPointerEnter: () => setOn(id), onPointerLeave: () => setOn(null) })
  return (
    <div className="chart">
      <div className="chart-top"><span>Sold minus bought ({unit})</span><Legend series={[{ name: 'Net seller', color: C[0], type: 'bar' }, { name: 'Net buyer', color: C[1], type: 'bar' }]} /></div>
      <div className={onOpen ? 'region-map opens' : 'region-map'}>
        <svg viewBox={MAP_VIEWBOX} aria-hidden>
          <g className="land">
            {rest.map(([s, path]) => <path key={s} d={path} fill="#EEF1F5" />)}
            {regions.map((r) => {
              const d = states.filter(([s]) => regionOf(s) === r.id).map(([, path]) => path)
              return <g key={r.id} {...point(r.id)} onClick={onOpen && (() => onOpen(r.id))}>{d.map((p, i) => <path key={i} className="edge" d={p} />)}{d.map((p, i) => <path key={i} d={p} fill={color(r)} />)}</g>
            })}
          </g>
          {regions.map((r) => {
            const text = fmtSigned(r.net, 0), w = text.length * 31 + 44
            return <g key={r.id} className="tag" data-off={point(r.id)['data-off']} transform={`translate(${r.at[0]} ${r.at[1] - 16})`}><rect x={-w / 2} y={-40} width={w} height={80} rx={26} /><text y={19} style={{ fill: `color-mix(in srgb, ${side(r)} 72%, #000)` }}>{text}</text></g>
          })}
        </svg>
        <ul>{regions.map((r) => {
          const Icon = r.net < 0 ? ArrowDownLeft : ArrowUpRight
          return (
            <li key={r.id} {...point(r.id)} style={{ '--c': side(r) } as CSSProperties}>
              <i aria-hidden><Icon size={18} /></i>
              <b>{onOpen ? <button type="button" onClick={() => onOpen(r.id)}>{r.label}</button> : r.label}<small>{r.net < 0 ? 'Net buyer' : 'Net seller'}</small></b>
              <strong>{fmt(Math.abs(r.net), Math.abs(r.net) < 100 ? 1 : 0)} <small>{unit}</small></strong>
              <dl>{([['Bought', r.buy, C[1]], ['Sold', r.sell, C[0]]] as const).map(([k, v, c]) => <div key={k}><dt>{k}</dt><dd><u style={{ width: `${(v / most) * 100}%`, background: c }} /></dd><dd>{fmt(v)}</dd></div>)}</dl>
            </li>
          )
        })}</ul>
      </div>
    </div>
  )
}

/** A few figures in one row, along the foot of a panel. */
export const Facts = ({ items }: { items: { icon: LucideIcon; label: string; value: string; unit?: string }[] }) => (
  <dl className="panel-facts">{items.map((f) => <div key={f.label}><i aria-hidden><f.icon size={15} /></i><dt>{f.label}</dt><dd><b>{f.value}</b> {f.unit}</dd></div>)}</dl>
)

export type Metric = { /** Short name of the market, in its colour. */ tag: string; color: string; figures: { label: string; value: string; unit?: string }[]; /** Opens under the figure. */ title: string; period: string; head: [string, string]; rows: { tag?: string; label: string; note?: string; value: string; unit?: string; sub?: string }[]; /** More figures, under the rows. */ facts?: { label: string; value: string; unit?: string }[]; more: string; onMore: () => void }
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
        {m.facts && <dl>{m.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}{f.unit && <small> {f.unit}</small>}</dd></div>)}</dl>}
        <Button variant="primary" onClick={() => { pop.current!.hidePopover(); m.onMore() }}>{m.more}</Button>
      </div>
    </>
  )
}
/** Key figures in one strip. Each opens its breakdown, with its dates. */
export const MetricStrip = ({ items }: { items: Metric[] }) => (
  <section className="metrics" aria-label="Key figures">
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
