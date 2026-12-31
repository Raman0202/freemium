import { useId, useState } from 'react'
import { fmt, sum } from '../lib/format.ts'
import { useSize } from '../lib/hooks.ts'
import { C } from './charts.tsx'

export type Flow = { from: string; to: string; value: number }
const SELL = C[0], BUY = C[1], BAR = 8

/** Labels sit beside their bar, over the bands, at least `step` apart and inside the plot. */
export function spread(at: number[], step: number, height: number) {
  const y = [...at]
  for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i], y[i - 1] + step)
  y[y.length - 1] = Math.min(y[y.length - 1], height - step / 2)
  for (let i = y.length - 2; i >= 0; i--) y[i] = Math.min(y[i], y[i + 1] - step)
  return y
}

/** Who sells to whom: sellers on the left, buyers on the right, each band as thick as its volume. `neutral` is drawn grey. Point at a name to follow its bands. */
export function FlowChart({ flows, nodes, neutral, unit, left, right }: { flows: Flow[]; /** Top to bottom, the same on both sides. */ nodes: string[]; neutral?: string; unit: string; left: string; right: string }) {
  const id = useId()
  const [plot, w, h] = useSize<HTMLDivElement>()
  const [on, setOn] = useState<{ from?: string; to?: string } | null>(null)
  const total = sum(flows.map((f) => f.value))
  const gap = Math.min(14, h * 0.04)
  const scale = Math.max(0, h - gap * (nodes.length - 1)) / total
  const x1 = BAR, x2 = w - BAR // bars on the panel's edges
  const column = (key: 'from' | 'to') => {
    let y = 0
    return nodes.map((name) => {
      const value = sum(flows.filter((f) => f[key] === name).map((f) => f.value))
      const node = { name, value, y, height: value * scale }
      y += node.height + gap
      return node
    })
  }
  const sellers = column('from'), buyers = column('to')
  const used: Record<string, number> = {}
  const take = (key: string, size: number) => { const y = used[key] ?? 0; used[key] = y + size; return y }
  const bands = nodes.flatMap((from, a) => nodes.flatMap((to, b) => {
    const value = flows.find((f) => f.from === from && f.to === to)?.value
    if (!value) return []
    const t = value * scale, y1 = sellers[a].y + take(`s${a}`, t), y2 = buyers[b].y + take(`b${b}`, t), m = (x1 + x2) / 2
    return [{ from, to, value, d: `M${x1},${y1}C${m},${y1} ${m},${y2} ${x2},${y2}V${y2 + t}C${m},${y2 + t} ${m},${y1 + t} ${x1},${y1 + t}Z` }]
  }))
  const lit = (b: Flow) => (!on ? '' : (!on.from || on.from === b.from) && (!on.to || on.to === b.to) ? 'on' : 'off')
  const labels = (column: typeof sellers, key: 'from' | 'to') => {
    const ys = spread(column.map((n) => n.y + n.height / 2), 15, h)
    const seller = key === 'from'
    return column.map((n, i) => (
      <g key={n.name} onPointerEnter={() => setOn({ [key]: n.name })}>
        <rect className="hit" x={seller ? 0 : x2 - 92} y={ys[i] - 8} width={BAR + 92} height={16} />
        <rect x={seller ? 0 : x2} y={n.y} width={BAR} height={Math.max(1.5, n.height)} rx={Math.min(2, n.height / 2)} fill={n.name === neutral ? '#8f97a6' : seller ? SELL : BUY} />
        <text x={seller ? x1 + 8 : x2 - 8} y={ys[i]} dy="0.35em" textAnchor={seller ? 'start' : 'end'}><tspan className="name">{n.name}</tspan><tspan dx={5}>{fmt(n.value)}</tspan></text>
      </g>
    ))
  }
  return (
    <div className="flow-chart">
      <p><span>{left}</span><span>{right}</span></p>
      <div ref={plot} onPointerLeave={() => setOn(null)}>
        {w > 0 && h > 0 && (
          <svg width={w} height={h} aria-hidden>
            <defs>{[[SELL, BUY], ['#8f97a6', BUY], [SELL, '#8f97a6']].map((ends, i) => <linearGradient key={i} id={`${id}${i}`} gradientUnits="userSpaceOnUse" x1={x1} x2={x2}><stop stopColor={ends[0]} /><stop offset="1" stopColor={ends[1]} /></linearGradient>)}</defs>
            {bands.map((b) => <path key={b.from + b.to} className={lit(b)} d={b.d} fill={`url(#${id}${b.from === neutral ? 1 : b.to === neutral ? 2 : 0})`} onPointerEnter={() => setOn({ from: b.from, to: b.to })}><title>{`${b.from} to ${b.to}: ${fmt(b.value, 1)} ${unit}`}</title></path>)}
            {labels(sellers, 'from')}
            {labels(buyers, 'to')}
          </svg>
        )}
      </div>
      <ul className="sr">{bands.map((b) => <li key={b.from + b.to}>{`${b.from} to ${b.to}: ${fmt(b.value, 1)} ${unit}`}</li>)}</ul>
    </div>
  )
}
