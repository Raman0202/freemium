import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { MAP_VIEWBOX, STATE_PATHS } from '../data/india-map.ts'
import { binOf, quantileEdges } from '../lib/bins.ts'
import { fmt, sum } from '../lib/format.ts'

/** One hue, light to dark: more is darker. */
export const RAMP = ['var(--ramp-1, #D5E4E6)', 'var(--ramp-2, #A6C6CA)', 'var(--ramp-3, #73A1A8)', 'var(--ramp-4, #4B7F87)', 'var(--ramp-5, #24494F)']
const EMPTY = '#EEF1F5'

/** How much of a region's colour each step of the ramp has, %. */
const TINT = [26, 42, 60, 80, 100]

/** A group of states in one colour, with its name at `label` in the map's own units. */
export type MapRegion = { id: string; name: string; color: string; states: string[]; label: { x: number; y: number; anchor: 'start' | 'middle' | 'end' } }
/** Outer edge of a group of states: the sides that no other state in the group shares. */
export function outline(states: string[]) {
  const sides = new Map<string, number>()
  for (const s of states) for (const ring of STATE_PATHS[s].split('Z')) {
    const points = ring.match(/-?[\d.]+ -?[\d.]+/g) ?? []
    points.forEach((p, i) => {
      const side = [p, points[(i + 1) % points.length]].sort().join('L')
      sides.set(side, (sides.get(side) ?? 0) + 1)
    })
  }
  return [...sides].filter(([, n]) => n === 1).map(([side]) => `M${side}`).join('')
}

/** The box around a state, in the map's own units. Outlines hold only absolute M and L points, so their numbers are x, y pairs. */
export function boundsOf(state: string) {
  const n = STATE_PATHS[state].match(/-?[\d.]+/g)!.map(Number)
  const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/**
 * India map coloured by one value per state. Hover shows the value, click selects.
 * Pair it with a table of the same states: that is the keyboard and screen-reader route.
 */
export function IndiaMap({ values, name, unit, digits = 0, regions, onSelect, focus, beside }: { values: Record<string, number | null>; name: string; unit: string; digits?: number; /** Gives each region its own colour, name and total. For values that can be added up. Keep the array's identity stable. */ regions?: MapRegion[]; onSelect?: (state: string) => void; /** Zooms in on this state and fades the rest. Needs `beside` and `regions`. */ focus?: string; /** The panel that opens for `focus`: the state goes in the middle of the room left of it. */ beside?: RefObject<HTMLElement | null> }) {
  const [tip, setTip] = useState<{ state: string; x: number; y: number; left: boolean } | null>(null)
  const zoom = useRef<SVGSVGElement>(null), names = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    // The whole <svg> moves, not a group inside it: the graphics card can then move the drawn map, instead of the browser drawing every state again for each frame.
    const svg = zoom.current!, panel = beside?.current
    if (!focus || !panel || !names.current) { svg.style.transform = ''; svg.style.removeProperty('--k'); return }
    const fit = () => {
      // The names have the same box as the map, and never move.
      const { a: k, e, f } = names.current!.getScreenCTM()!, box = names.current!.getBoundingClientRect(), room = panel.offsetParent!.getBoundingClientRect(), wide = panel.offsetLeft
      const { x, y, w, h } = boundsOf(focus)
      const scale = Math.min((wide * 0.62) / k / w, (room.height * 0.62) / k / h, 12) // the cap keeps small territories in their surroundings
      svg.style.transform = `translate(${room.left + wide / 2 - box.left - scale * (e - box.left + k * (x + w / 2))}px, ${room.top + room.height / 2 - box.top - scale * (f - box.top + k * (y + h / 2))}px) scale(${scale})`
      svg.style.setProperty('--k', `${scale}`) // keeps borders the same width on screen
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [focus, beside])
  const borders = useMemo(() => regions?.map((r) => outline(r.states)).join(''), [regions])
  const edges = useMemo(() => quantileEdges(Object.values(values).filter((v) => v != null), RAMP.length), [values])
  // Fewer groups than colours: spread them over the ramp so the darkest still means most.
  const step = (bin: number) => (edges.length ? Math.round((bin * (RAMP.length - 1)) / edges.length) : 2)
  const color = (bin: number, hue?: string) => (hue ? `color-mix(in srgb, ${hue} ${TINT[step(bin)]}%, #fff)` : RAMP[step(bin)])
  const regionOf = (s: string) => regions?.find((r) => r.states.includes(s))
  const range = (i: number) => (!edges.length ? 'All' : i === 0 ? `Under ${fmt(edges[0], edges[0] < 10 ? digits : 0)}` : i === edges.length ? `${fmt(edges[i - 1], edges[i - 1] < 10 ? digits : 0)} and above` : `${fmt(edges[i - 1], edges[i - 1] < 10 ? digits : 0)} – ${fmt(edges[i], edges[i] < 10 ? digits : 0)}`)
  const bins = [...edges.map((_, i) => i), edges.length]
  // Coloured states go after empty ones, so their shared borders stay white.
  const states = Object.keys(STATE_PATHS).sort((a, b) => Number(values[a] != null) - Number(values[b] != null))
  const draw = (s: string) => {
    const v = values[s], fill = v == null ? EMPTY : color(binOf(v, edges), regionOf(s)?.color)
    return (
      <path key={s} data-state={s} d={STATE_PATHS[s]} fill={s === focus ? regionOf(s)?.color ?? RAMP[4] : focus ? `color-mix(in srgb, ${fill} 32%, #fff)` : fill} className={v == null ? 'none' : ''}
        onClick={() => onSelect?.(s)}
        onPointerMove={(e) => {
          const box = e.currentTarget.ownerSVGElement!.parentElement!.getBoundingClientRect()
          const x = e.clientX - box.left
          setTip({ state: s, x, y: e.clientY - box.top, left: x > box.width / 2 })
        }} />
    )
  }
  return (
    <div className={focus ? 'map focused' : 'map'}>
      <svg ref={zoom} className="zoom" viewBox={MAP_VIEWBOX} role="img" aria-label={`Map of India: ${name} by state. The same values are in the table.`} onPointerLeave={() => setTip(null)}>
        {states.map(draw)}
        {borders && <path className="region" d={borders} />}
        {/* A copy on top, so neighbours do not cover the outline. Reordering the paths instead would lose clicks. */}
        {tip && tip.state !== focus && <path d={STATE_PATHS[tip.state]} className="on" />}
      </svg>
      {/* Outside the zoom: they fade out in place. */}
      {regions && <svg ref={names} className="names" viewBox={MAP_VIEWBOX} aria-hidden>
        {regions.map((r) => <text key={r.id} x={r.label.x} y={r.label.y} textAnchor={r.label.anchor} fill={r.color}>{r.name}<tspan x={r.label.x} dy="1.25em">{fmt(sum(r.states.map((s) => values[s] ?? 0)))} {unit}</tspan></text>)}
      </svg>}
      {/* With regions, the names and totals on the map say enough. */}
      {!regions && (
        <ul className="map-legend">
          <li className="map-unit">{name} ({unit})</li>
          {bins.toReversed().map((i) => <li key={i}><i style={{ background: color(i) }} />{range(i)}</li>)}
          <li><i className="none" style={{ background: EMPTY }} />No data</li>
        </ul>
      )}
      {tip && tip.state !== focus && (
        <div className="tip map-tip" style={{ left: tip.x, top: tip.y, transform: `translate(${tip.left ? 'calc(-100% - 12px)' : '12px'}, -50%)` }}>
          <b>{tip.state}</b><div><span>{name}</span><strong>{values[tip.state] == null ? 'No data' : `${fmt(values[tip.state], digits)} ${unit}`}</strong></div>
          {regions && <div><span>Region</span><strong>{regionOf(tip.state)?.name ?? 'None'}</strong></div>}
        </div>
      )}
    </div>
  )
}
