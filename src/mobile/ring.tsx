import { useId, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import * as d from '../data/index.ts'
import { blockTime, fmt } from '../lib/format.ts'
import type { Scrub } from './kit.tsx'

const DEMAND = d.demandCurve('All').map((x) => x.actual), PRICE = d.prices.DAM.map((p) => p.forecast)
const scale = (v: number[]) => { const low = Math.min(...v), high = Math.max(...v); return { low, high, of: (n: number) => (n - low) / (high - low) } }
const demand = scale(DEMAND), price = scale(PRICE)
const C = 170, INNER = 104
const end = (b: number) => C - INNER - 5 - 34 * demand.of(DEMAND[b])
const turn = (b: number) => `rotate(${((b + 0.5) / 96) * 360} ${C} ${C})`

/** The 96 blocks of a day as a clock with midnight on top. A tick's length is demand, its colour the DAM price. */
const Ticks = ({ at, now }: { at?: number; now: number }) => DEMAND.map((_, b) => (
  <line key={b} className={b === at ? 'at' : b > now ? 'ahead' : undefined} style={{ '--b': b, stroke: `color-mix(in oklab, #ee7431 ${Math.round(price.of(PRICE[b]) * 100)}%, #bcc4cf)` } as CSSProperties}
    x1={C} x2={C} y1={C - INNER} y2={end(b) - (b === at ? 5 : 0)} transform={turn(b)} />
))

/** The day ring, read by touch: tap or drag sideways to pick a block; up and down still scrolls. */
export function DayRing({ scrub: { at, now, setPin }, children }: { scrub: Scrub; children: ReactNode }) {
  const id = useId()
  const from = useRef<number | null>(null)
  const pick = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2
    if (Math.hypot(x, y) < box.width * 0.2) return // the figures in the middle
    setPin(Math.floor(((Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1) * 96))
  }
  const keys = (e: KeyboardEvent) => {
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, PageUp: at + 4, PageDown: at - 4, Home: 0, End: 95 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setPin((next + 96) % 96)
  }
  const stop = () => { from.current = null }
  return (
    <div className="m-ring" role="slider" tabIndex={0} aria-label="All India demand, by 15-minute block" aria-valuemin={1} aria-valuemax={96} aria-valuenow={at + 1}
      aria-valuetext={`${blockTime(at)}. Demand ${fmt(DEMAND[at])} MW, DAM price ${fmt(PRICE[at], 2)} ₹/kWh`} onKeyDown={keys}
      onPointerDown={(e) => { from.current = e.clientX }} onPointerMove={(e) => from.current !== null && Math.abs(e.clientX - from.current) > 5 && pick(e)}
      onPointerUp={(e) => { if (from.current !== null) pick(e); stop() }} onPointerCancel={stop} onPointerLeave={stop}>
      <svg viewBox="0 0 340 340" aria-hidden>
        <defs><radialGradient id={id}><stop stopColor="#f18e52" stopOpacity=".6" /><stop offset="1" stopColor="#f18e52" stopOpacity="0" /></radialGradient></defs>
        <circle className="glow" cx={C} cy={end(at)} r={26} fill={`url(#${id})`} transform={turn(at)} />
        <Ticks at={at} now={now} />
        {([['00', C, 14], ['06', 330, C + 4], ['12', C, 335], ['18', 10, C + 4]] as const).map(([t, x, y]) => <text key={t} x={x} y={y} textAnchor="middle">{t}</text>)}
      </svg>
      <div>{children}</div>
    </div>
  )
}
export const RingKey = () => <p className="m-ring-key"><span>Length: demand</span><span>Colour: DAM price, ₹{fmt(price.low, 2)}<i aria-hidden />₹{fmt(price.high, 2)}</span></p>

/** The same ring as Vidyut AI's emblem, around whatever stands in its middle. */
export const RingMark = ({ children }: { children: ReactNode }) => <div className="m-mark" aria-hidden><svg viewBox="24 24 292 292"><Ticks now={95} /></svg><i>{children}</i></div>
