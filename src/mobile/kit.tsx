import { useId, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Check, ChevronDown, ChevronRight, Lock, RotateCcw } from 'lucide-react'
import type { Column } from '../components/DataTable.tsx'
import { Badge, type Kpi } from '../components/controls.tsx'
import { Dialog } from '../components/Dialog.tsx'
import { LevelTwo } from '../components/Overview.tsx'
import type { Pane } from '../components/layout.tsx'
import { runsOf } from '../lib/blocks.ts'
import { roundTicks } from '../lib/ticks.ts'
import { curve, type Point } from '../lib/curve.ts'
import { blockTime, dateText, fmt, fmtSigned, sum } from '../lib/format.ts'
import { useAccount, useBlock, useLinkedView, useSize } from '../lib/hooks.ts'
import { sortRows, type Cell, type Sort } from '../lib/sort.ts'
import { useGlide } from './motion.ts'

/* ---------- Day chart ---------- */

/** Block being read: the running one, until a finger picks another. */
export function useScrub() {
  const now = useBlock()
  const [pin, setPin] = useState<number | null>(null)
  return { at: pin ?? now, now, pinned: pin !== null, setPin }
}
export type Scrub = ReturnType<typeof useScrub>
export const blockSpan = (b: number) => `${blockTime(b)}–${blockTime(b + 1)}`

export type Trace = { name: string; color: string; values: number[]; dashed?: boolean; /** Columns from zero, for values with a sign. */ bars?: boolean; /** Colour of columns below zero. */ below?: string; /** Low and high of each block, shaded behind the line. */ band?: [number, number][]; /** Prints the band above the chart under this name. */ bandName?: string; /** Printed above the chart only, for a line that would hide under another. */ quiet?: boolean }
type DayChartProps = { label: string; traces: Trace[]; scrub: Scrub; unit: string; digits?: number; /** Values with a grid line. The plot runs from the first to the last, or over `domain`. */ ticks: number[]; domain?: [number, number]; /** Range that values should stay in: shaded, and the line turns red outside it. */ target?: [number, number]; /** Areas one on top of the other, first at the bottom. */ stack?: boolean; /** Mark the day's highest and lowest value. */ extremes?: boolean; height?: number; /** Shaded parts of the day, from and to in blocks. */ zones?: { from: number; to: number; name: string; color: string }[]; /** A line that values cannot pass, such as a price cap. */ limit?: { y: number; label: string }; /** Blocks picked on the page: tinted. */ marks?: number[] | null }

const PAD = { top: 26, bottom: 22, left: 2, right: 38 }
const RED = '#D64545'
const short = (v: number, digits: number) => (Math.abs(v) >= 1000 ? `${fmt(v / 1000, Number.isInteger(v / 1000) ? 0 : 1)}k` : fmt(v, digits))
/** What makes a plot a slider: a sideways drag, a tap or the arrow keys pick one of `count` places. Up and down still scrolls the page. */
function pickBy(from: RefObject<number | null>, { count, last = count - 1, at, wide, page, set }: { count: number; /** The last place with a value. */ last?: number; at: number; wide: number; page: number; set: (i: number) => void }) {
  const put = (i: number) => set(Math.max(0, Math.min(last, i)))
  const pick = (e: PointerEvent<HTMLElement>) => put(Math.floor(((e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left) / wide) * count))
  const lift = () => { from.current = null }
  return {
    className: 'm-plot', role: 'slider', tabIndex: 0, 'aria-valuemin': 1, 'aria-valuemax': last + 1, 'aria-valuenow': at + 1,
    onKeyDown: (e: KeyboardEvent) => {
      const next = { ArrowRight: at + 1, ArrowLeft: at - 1, PageUp: at + page, PageDown: at - page, Home: 0, End: last }[e.key]
      if (next === undefined) return
      e.preventDefault()
      put(next)
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => { from.current = e.clientX },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (from.current !== null && Math.abs(e.clientX - from.current) > 5) pick(e) },
    onPointerUp: (e: PointerEvent<HTMLElement>) => { if (from.current !== null) pick(e); lift() },
    onPointerCancel: lift, onPointerLeave: lift,
  }
}
const tickDigits = (ticks: number[]) => (ticks.every(Number.isInteger) ? 0 : ticks.every((n) => Number.isInteger(+(n * 10).toFixed(6))) ? 1 : 2)

/**
 * One day of 96 blocks, or the part of it so far, read by touch. Drag sideways (or use arrow keys) and the figures above follow;
 * dragging up or down still scrolls the page.
 */
export function DayChart({ label, traces: given, scrub, unit, digits = 0, ticks, domain, target, stack, extremes, height = 200, zones, limit, marks }: DayChartProps) {
  const id = useId()
  const [ref, w] = useSize<HTMLDivElement>()
  const from = useRef<number | null>(null) // where the finger went down
  const { now, setPin } = scrub, last = given[0].values.length - 1, at = Math.min(scrub.at, last)
  // Lines and bands move to a new market or battery together; the figures printed above are always the real ones.
  const drawn = useGlide(given.flatMap((t) => [...t.values, ...(t.band?.flat() ?? [])]))
  let used = 0
  const traces = given.map((t) => {
    const values = drawn.slice(used, (used += t.values.length))
    const flat = t.band && drawn.slice(used, (used += t.band.length * 2))
    return { ...t, values, band: flat && t.band!.map((_, i): [number, number] => [flat[i * 2], flat[i * 2 + 1]]) }
  }).filter((t) => !t.quiet)
  const [low, high] = domain ?? [ticks[0], ticks.at(-1)!]
  const wide = w - PAD.left - PAD.right, base = height - PAD.bottom
  const x = (b: number) => PAD.left + ((b + 0.5) / 96) * wide
  const y = (v: number) => PAD.top + (1 - (Math.min(high, Math.max(low, v)) - low) / (high - low)) * (base - PAD.top)
  const points = (v: number[]) => v.map((n, i): Point => [x(i), y(n)])
  const between = (top: number[], bottom: number[]) => `${curve(points(top))}${curve(points(bottom).reverse()).replace('M', 'L')}Z`
  // Top edge of each stacked area.
  const tops = traces.map((_, i) => Array.from({ length: last + 1 }, (_, b) => sum(traces.slice(0, i + 1).map((t) => t.values[b]))))
  const edge = (i: number) => (stack ? tops[i] : traces[i].values)
  const main = traces.findIndex((t) => !t.dashed)
  const peaks = extremes ? [Math.max, Math.min].map((of, i) => { const v = traces[main].values, value = of(...v); return { b: v.indexOf(value), value, dy: i ? 17 : -9 } }) : []
  const time = Math.max(22, Math.min(w - 22, x(at)))
  return (
    <div className={stack ? 'm-day stack' : 'm-day'}>
      <ul className="m-read">{given.map((t) => <li key={t.name}><i className={t.dashed ? 'dash' : ''} style={{ color: t.below && t.values[at] < 0 ? t.below : t.color }} /><span>{t.name}</span><b>{fmt(t.values[at], digits)}</b></li>)}
        {given.map((t) => t.band && t.bandName && <li key={t.bandName}><i className="range" style={{ color: t.color }} /><span>{t.bandName}</span><b>{t.band[at].map((v) => fmt(v, digits)).join('–')}</b></li>)}</ul>
      <div ref={ref} style={{ height }} aria-label={`${label}, by 15-minute block`} {...pickBy(from, { count: 96, last, at, wide, page: 4, set: setPin })}
        aria-valuetext={`${blockSpan(at)}. ${given.map((t) => `${t.name} ${fmt(t.values[at], digits)} ${unit}`).join(', ')}`}>
        {w > 0 && (
          <svg width={w} height={height} aria-hidden>
            <defs>
              {traces.map((t, i) => <linearGradient key={t.name} id={`${id}f${i}`} x1="0" x2="0" y1="0" y2="1"><stop stopColor={t.color} stopOpacity=".26" /><stop offset="1" stopColor={t.color} stopOpacity="0" /></linearGradient>)}
              {target && <clipPath id={`${id}out`}><rect width={w} height={y(target[1])} /><rect y={y(target[0])} width={w} height={height} /></clipPath>}
            </defs>
            {zones?.map((z) => <g key={z.name}><rect x={PAD.left + (z.from / 96) * wide} width={((z.to - z.from) / 96) * wide} y={PAD.top} height={base - PAD.top} fill={z.color} opacity={0.08} /><text className="zone" x={PAD.left + ((z.from + z.to) / 192) * wide} y={PAD.top + 14} textAnchor="middle" style={{ fill: z.color }}>{z.name}</text></g>)}
            {marks && marks.length < 96 && runsOf(marks).map(([a, b]) => <rect key={a} className="marked" x={PAD.left + (a / 96) * wide} width={((b - a + 1) / 96) * wide} y={PAD.top} height={base - PAD.top} />)}
            {target && <rect className="target" x={PAD.left} width={wide} y={y(target[1])} height={y(target[0]) - y(target[1])} rx={4} />}
            {ticks.map((t) => <g key={t}><line className="grid" x1={PAD.left} x2={PAD.left + wide} y1={y(t)} y2={y(t)} /><text x={w} y={y(t) + 4} textAnchor="end">{short(t, tickDigits(ticks))}</text></g>)}
            {[0, 24, 48, 72, 96].filter((b) => wide > 240 || b % 48 === 0).map((b) => <text key={b} x={PAD.left + (b / 96) * wide} y={height - 4} textAnchor={b === 0 ? 'start' : 'middle'}>{b === 96 ? '24:00' : blockTime(b)}</text>)}
            {limit && <g><line className="limit" x1={PAD.left} x2={PAD.left + wide} y1={y(limit.y)} y2={y(limit.y)} /><text x={PAD.left + 2} y={y(limit.y) + (y(limit.y) < PAD.top + 14 ? 13 : -5)}>{limit.label}</text></g>}
            <g className="draw">
              {traces.map((t, i) => {
                const path = curve(points(edge(i)))
                if (t.bars) return <g key={t.name}>{t.values.map((v, b) => v !== 0 && <rect key={b} className="bar" x={x(b) - wide / 192 + 0.5} width={Math.max(1.5, wide / 96 - 1)} rx={1} y={Math.min(y(0), y(v))} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={v < 0 && t.below ? t.below : t.color} opacity={b === at ? 1 : 0.6} />)}</g>
                return (
                  <g key={t.name}>
                    {t.band && <path d={between(t.band.map((b) => b[1]), t.band.map((b) => b[0]))} fill={t.color} opacity={0.14} />}
                    {stack && <path d={between(tops[i], i ? tops[i - 1] : tops[0].map(() => low))} fill={t.color} opacity={0.88} />}
                    {!stack && i === main && !t.band && !target && <path d={`${path}L${x(last)} ${base}L${x(0)} ${base}Z`} fill={`url(#${id}f${i})`} />}
                    <path className={i === main ? 'main' : undefined} d={path} fill="none" stroke={stack ? '#fff' : t.color} strokeWidth={stack ? 1 : t.dashed ? 1.5 : 2.25} strokeDasharray={t.dashed ? '2 5' : undefined} strokeLinejoin="round" strokeLinecap="round" />
                    {target && <path d={path} fill="none" stroke={RED} strokeWidth={2.25} strokeLinecap="round" clipPath={`url(#${id}out)`} />}
                  </g>
                )
              })}
            </g>
            {peaks.map((p) => Math.abs(p.b - at) > 9 && <g key={p.dy}><circle className="peak" cx={x(p.b)} cy={y(p.value)} r={3} stroke={traces[main].color} /><text className="value" x={Math.max(26, Math.min(PAD.left + wide - 26, x(p.b)))} y={y(p.value) + p.dy} textAnchor="middle">{fmt(p.value, digits)}</text></g>)}
            {at !== now && now <= last && <line className="now" x1={x(now)} x2={x(now)} y1={PAD.top} y2={base} />}
            <line className="cursor" x1={x(at)} x2={x(at)} y1={18} y2={base} />
            <g className="time" transform={`translate(${time} 9)`}><rect x={-21} y={-9} width={42} height={18} rx={9} /><text y={4} textAnchor="middle">{blockTime(at)}</text></g>
            {traces.map((t, i) => {
              if (t.bars || stack) return null // on a stack the line through all layers is enough
              const off = target && (t.values[at] < target[0] || t.values[at] > target[1])
              return <g key={t.name}>{!t.dashed && <circle className="halo" cx={x(at)} cy={y(edge(i)[at])} r={11} fill={off ? RED : t.color} />}<circle className="dot" cx={x(at)} cy={y(edge(i)[at])} r={t.dashed ? 3 : 5} fill={off ? RED : t.color} /></g>
            })}
          </svg>
        )}
      </div>
    </div>
  )
}
/** Day chart with a block reading of its own, for full views. A stack starts at zero and adds its total to the reading. */
export function DayPlot({ fit, ...props }: Omit<DayChartProps, 'scrub' | 'ticks'> & { ticks?: number[]; /** Lines only: start near the lowest value, not at zero. */ fit?: boolean }) {
  const day = useScrub(), { traces, stack, digits = 0, unit } = props, count = traces[0].values.length
  const scrub = { ...day, at: Math.min(day.at, count - 1) }
  const totals = Array.from({ length: count }, (_, b) => sum(traces.map((t) => t.values[b]))), all = stack ? totals : traces.flatMap((t) => [...t.values, ...(t.band?.flat() ?? [])])
  const ticks = props.ticks ?? roundTicks(fit && !stack ? Math.min(...all) : Math.min(0, ...all), Math.max(...all) || 1)
  return <div className="m-dayplot">
    <BlockLine scrub={scrub} />
    {stack && traces.length > 1 && <p className="m-total"><b>{fmt(totals[scrub.at], digits)}</b> {unit}</p>}
    <DayChart {...props} scrub={scrub} ticks={ticks} />
  </div>
}
export type ColumnSeries = { name: string; color: string; values: (number | null)[]; /** A line, not columns. */ line?: boolean; dashed?: boolean; /** One on top of the other; below zero, one under the other. */ stack?: boolean; /** Colour of columns below zero. */ below?: string }
/** Days, months or regions side by side, read by touch like a day: the figures of the column picked stand above the plot. */
export function ColumnChart({ label, names, series, unit, digits = 0, ticks: given, limit, start, height = 240 }: { label: string; names: { /** Under the axis. */ short: string; full: string }[]; series: ColumnSeries[]; unit: string; digits?: number; ticks?: number[]; limit?: { y: number; label: string }; /** Column read at first. */ start: number; height?: number }) {
  const [ref, w] = useSize<HTMLDivElement>(), from = useRef<number | null>(null)
  const [pin, setPin] = useState<number | null>(null)
  const count = names.length, at = Math.min(pin ?? start, count - 1), wide = w - PAD.left - PAD.right, slot = wide / count
  const stacked = series.filter((s) => s.stack), side = series.filter((s) => !s.stack && !s.line), lines = series.filter((s) => s.line)
  const total = (i: number, sign: 1 | -1) => sum(stacked.map((s) => Math.max(0, (s.values[i] ?? 0) * sign))) * sign
  const all = [...names.flatMap((_, i) => [total(i, 1), total(i, -1)]), ...[...side, ...lines].flatMap((s) => s.values.filter((v) => v !== null))]
  const ticks = given ?? roundTicks(Math.min(0, ...all), Math.max(0, ...all) || 1), low = ticks[0], high = ticks.at(-1)!
  // Names stay level. Few and long: on two lines. Many: every second, third... counted from the last.
  const width = (s: string) => s.length * 6.2 + 8, longest = Math.max(...names.map((n) => width(n.short)))
  const broken = count <= 7 && longest > slot, every = broken ? 1 : Math.max(1, Math.ceil(longest / slot))
  const base = height - PAD.bottom - (broken ? 13 : 0)
  const x = (i: number) => PAD.left + (i + 0.5) * slot, y = (v: number) => PAD.top + (1 - (Math.min(high, Math.max(low, v)) - low) / (high - low)) * (base - PAD.top)
  const groups = side.length + (stacked.length ? 1 : 0), thick = Math.min(30, (slot * (groups > 1 ? 0.8 : 0.68)) / Math.max(1, groups))
  const left = (i: number, g: number) => x(i) + (g - groups / 2) * thick
  const bar = (key: string, i: number, g: number, a: number, b: number, fill: string) => <rect key={key} className="bar" x={left(i, g)} width={Math.max(1.5, thick - (groups > 1 ? 1 : 0))} y={Math.min(y(a), y(b))} height={Math.max(1, Math.abs(y(a) - y(b)))} rx={stacked.length ? 0 : Math.min(4, thick / 4)} fill={fill} opacity={i === at ? 1 : 0.5} />
  const pile = (i: number) => { let up = 0, down = 0; return stacked.map((s) => { const v = s.values[i] ?? 0, a = v < 0 ? down : up; if (v < 0) down += v; else up += v; return v !== 0 && bar(s.name, i, 0, a, a + v, v < 0 && s.below ? s.below : s.color) }) }
  const runs = (s: ColumnSeries) => s.values.reduce<Point[][]>((r, v, i) => { if (v === null) r.push([]); else r.at(-1)!.push([x(i), y(v)]); return r }, [[]]).filter((r) => r.length > 1)
  const read = (s: ColumnSeries) => (s.values[at] === null ? '—' : fmt(s.values[at], digits)), name = names[at].full, pill = width(names[at].short) + 6
  const sums = stacked.length > 1 && stacked.length === series.length && all.every((v) => v >= 0)
  return (
    <div className={series.length > 2 ? 'm-day stack' : 'm-day'}>
      <p className="m-block"><span>{name}</span></p>
      {sums && <p className="m-total"><b>{fmt(total(at, 1), digits)}</b> {unit}</p>}
      <ul className="m-read">{series.map((s) => <li key={s.name}><i className={s.dashed ? 'dash' : s.line ? '' : 'box'} style={{ color: s.below && (s.values[at] ?? 0) < 0 ? s.below : s.color }} /><span>{s.name}</span><b>{read(s)}</b>{series.length < 3 && unit}</li>)}</ul>
      <div ref={ref} style={{ height }} aria-label={label} aria-valuetext={`${name}. ${series.map((s) => `${s.name} ${read(s)} ${unit}`).join(', ')}`} {...pickBy(from, { count, at, wide, page: 5, set: setPin })}>
        {w > 0 && (
          <svg width={w} height={height} aria-hidden>
            <rect className="slot" x={x(at) - slot / 2} width={slot} y={PAD.top - 4} height={base - PAD.top + 4} rx={Math.min(8, slot / 3)} />
            {ticks.map((t) => <g key={t}><line className="grid" x1={PAD.left} x2={PAD.left + wide} y1={y(t)} y2={y(t)} /><text x={w} y={y(t) + 4} textAnchor="end">{short(t, tickDigits(ticks))}</text></g>)}
            {limit && <g><line className="limit" x1={PAD.left} x2={PAD.left + wide} y1={y(limit.y)} y2={y(limit.y)} /><text x={PAD.left + 2} y={y(limit.y) - 5}>{limit.label}</text></g>}
            <g className="draw">
              {names.map((_, i) => <g key={i}>{pile(i)}{side.map((s, g) => { const v = s.values[i]; return v !== null && bar(s.name, i, g + (stacked.length ? 1 : 0), 0, v, v < 0 && s.below ? s.below : s.color) })}</g>)}
              {lines.map((s) => <g key={s.name}>{runs(s).map((p) => <path key={p[0][0]} d={curve(p)} fill="none" stroke={s.color} strokeWidth={2.25} strokeDasharray={s.dashed ? '2 5' : undefined} strokeLinejoin="round" strokeLinecap="round" />)}</g>)}
            </g>
            {names.map((n, i) => (count - 1 - i) % every === 0 && (
              <text key={i} className={i === at ? 'on' : undefined} x={Math.max(width(n.short) / 2 - 4, x(i))} y={base + 18} textAnchor="middle">{broken ? n.short.split(/(?<=-)| /).map((part, j) => <tspan key={j} x={x(i)} dy={j && 13}>{part}</tspan>) : n.short}</text>
            ))}
            {every > 1 && <g className="time" transform={`translate(${Math.max(pill / 2 + 1, Math.min(w - pill / 2 - 1, x(at)))} 10)`}><rect x={-pill / 2} y={-9} width={pill} height={18} rx={9} /><text y={4} textAnchor="middle">{names[at].short}</text></g>}
            {lines.map((s) => { const v = s.values[at]; return v !== null && <g key={s.name}><circle className="halo" cx={x(at)} cy={y(v)} r={10} fill={s.color} /><circle className="dot" cx={x(at)} cy={y(v)} r={4.5} fill={s.color} /></g> })}
          </svg>
        )}
      </div>
    </div>
  )
}
/** Block being read, with the way back to the running one. */
export const BlockLine = ({ scrub: { at, pinned, setPin } }: { scrub: Scrub }) => (
  <p className="m-block"><span>Block {at + 1}, {blockSpan(at)}</span>{pinned && <button type="button" onClick={() => setPin(null)}><RotateCcw size={14} aria-hidden />Now</button>}</p>
)

/* ---------- Page parts ---------- */

/** Opening answer of a section, running on from the app bar. */
export const Hero = ({ label, value, show, snap, unit, line, tools, children }: { label: string; value: number; show: (v: number) => string; /** Follow a finger without easing. */ snap?: boolean; unit: string; line?: ReactNode; tools?: ReactNode; children?: ReactNode }) => (
  <section className="m-hero" aria-label={label}>
    {tools}
    <h2>{label}</h2>
    <p className="m-figure"><b>{show(useGlide([value], snap)[0])}</b> {unit}</p>
    {line}
    {children}
  </section>
)

export type Detail = { id: string; alias?: string[]; title: string; /** Open on Level 1 too. */ free?: boolean; /** It locks its own pages on Level 1. */ locks?: boolean; View: (p: { open: string }) => JSX.Element }
/** Full-screen views of a page. A link such as #/market/traders opens one, and so does a card given `to(id)`. */
export function useDetails(details: Detail[]) {
  const [id, open] = useLinkedView()
  const { level } = useAccount()
  const it = details.find((d) => id && (d.id === id || d.alias?.includes(id)))
  return {
    to: (d: string) => ({ onOpen: () => open(d), locked: level === 1 && !details.find((x) => x.id === d)?.free }),
    view: id && it && <Dialog key={id} large title={it.title} onClose={() => open(null)}>{it.free || it.locks ? <it.View open={id} /> : <LevelTwo title={it.title} view={id}><it.View open={id} /></LevelTwo>}</Dialog>,
  }
}

/** One topic on a page. With `onOpen`, its heading opens the full view. */
export const Card = ({ title, unit, onOpen, locked, children, flush }: { title: string; unit?: string; onOpen?: () => void; locked?: boolean; children?: ReactNode; /** Rows reach the card's edges. */ flush?: boolean }) => {
  const head = <><span>{title}{unit && <small>{unit}</small>}</span>{locked && <Lock size={15} aria-label="Premium" />}{onOpen && <ChevronRight size={18} aria-hidden />}</>
  return (
    <section className={flush ? 'm-card flush' : 'm-card'} aria-label={title}>
      <h2>{onOpen ? <button type="button" onClick={onOpen}>{head}</button> : head}</h2>
      {children}
    </section>
  )
}

export const StatGrid = ({ items }: { items: Kpi[] }) => (
  <dl className="m-stats">{items.map((k) => <div key={k.label}><dt>{k.label}</dt><dd><b className={/^[a-z]{2}/i.test(String(k.value)) ? 'words' : k.tone}>{k.value}</b> {k.unit}</dd>{k.sub && <dd className="note">{k.sub}</dd>}</div>)}</dl>
)

export type BarRow = { label: string; note?: ReactNode; value: number; text: string; color?: string; /** Line on the bar, on the same scale. */ mark?: number }
/** Ranked rows, each with its bar under the name. */
export function BarRows({ rows, max = Math.max(...rows.map((r) => r.value)) || 1 }: { rows: BarRow[]; max?: number }) {
  return (
    <ul className="m-bars">{rows.map((r) => (
      <li key={r.label} style={{ '--c': r.color } as CSSProperties}>
        <p><span>{r.label}</span><b>{r.text}</b></p>
        <div aria-hidden><i style={{ width: `${Math.min(100, (r.value / max) * 100)}%` }} />{r.mark !== undefined && <em style={{ left: `${(r.mark / max) * 100}%` }} />}</div>
        {r.note && <small>{r.note}</small>}
      </li>
    ))}</ul>
  )
}

type Choice<T extends string> = { value: T; label: string; note?: string }
/** One choice from a list: a button that says what is chosen, and a sheet to change it. */
export function PickSheet<T extends string>({ label, options, value, onChange, placeholder, unit }: { label: string; options: Choice<T>[]; value: T; onChange: (v: T) => void; /** Shown while nothing is chosen. */ placeholder?: string; /** Of the figures the choice puts in the list. */ unit?: string }) {
  const [open, setOpen] = useState(false)
  const chosen = options.find((o) => o.value === value)
  /** The button and the sheet already say the label, so a choice does not repeat it: "Compare with none" reads "None". */
  const text = (s: string) => (s.startsWith(`${label} `) ? s.slice(label.length + 1).replace(/^./, (c) => c.toUpperCase()) : s)
  return (
    <>
      <button type="button" className="m-pick" aria-haspopup="dialog" onClick={() => setOpen(true)}><span><small>{label}</small><b>{chosen ? text(chosen.label) : placeholder}{unit && <i>{unit}</i>}</b></span><ChevronDown size={18} aria-hidden /></button>
      {open && (
        <Dialog title={label} onClose={() => setOpen(false)}>
          <ul className="m-choices">{options.map((o) => (
            <li key={o.value}><button type="button" aria-pressed={o.value === value} onClick={() => { onChange(o.value); history.back() }}><span>{text(o.label)}{o.note && <small>{o.note}</small>}</span><i aria-hidden>{o.value === value && <Check size={14} strokeWidth={3} />}</i></button></li>
          ))}</ul>
        </Dialog>
      )}
    </>
  )
}

/** Levels side by side, each a tank filled to its share, with a line where it normally stands. */
export const Tanks = ({ items }: { items: { label: string; pct: number; normal: number }[] }) => (
  <ul className="m-tanks">{items.map((t) => {
    const off = t.pct - t.normal
    return (
      <li key={t.label}>
        <b>{fmt(t.pct)}%</b>
        <div aria-hidden><i style={{ height: `${t.pct}%` }} /><em style={{ bottom: `${t.normal}%` }} /></div>
        <span>{t.label}</span>
        <small className={off < 0 ? 'bad' : 'good'}>{fmtSigned(off)}<span className="sr"> points against the 10-year normal of {fmt(t.normal, 1)}%</span></small>
      </li>
    )
  })}</ul>
)

/** Half-circle dial for one share of 100, with what it means beside it. */
export const Dial = ({ pct, label, children }: { pct: number; label: string; children: ReactNode }) => (
  <div className="m-dial">
    <div><svg viewBox="0 0 120 68" aria-hidden><path d="M10 60a50 50 0 0 1 100 0" pathLength={100} /><path className="on" d="M10 60a50 50 0 0 1 100 0" pathLength={100} style={{ strokeDashoffset: 100 - Math.min(100, pct) }} /></svg><p><b>{fmt(pct)}%</b><small>{label}</small></p></div>
    <dl>{children}</dl>
  </div>
)

export type Part = { label: string; color: string; value: number; text?: string }
/** Parts of a whole: one split bar, then each part with its share. */
export function Split({ parts, digits = 0, unit }: { parts: Part[]; digits?: number; unit: string }) {
  const total = sum(parts.map((p) => p.value))
  return (
    <div className="m-split">
      <div aria-hidden>{parts.filter((p) => p.value > 0).map((p) => <i key={p.label} style={{ flexGrow: p.value, background: p.color }} />)}</div>
      <ul>{parts.map((p) => <li key={p.label}><i aria-hidden style={{ background: p.color }} /><span>{p.label}</span><b>{fmt(p.value, digits)} <small>{unit}</small></b><em>{fmt((p.value / total) * 100, 1)}%</em></li>)}</ul>
    </div>
  )
}

/* ---------- Phone versions of the shared PageBody and DataTable ---------- */

/** Full view: figures, then every pane one under the other. The page scrolls, so nothing hides behind a toggle. */
export const PhoneBody = ({ filters, filtersBelow, kpis, panes }: { filters?: ReactNode; filtersBelow?: boolean; kpis: Kpi[]; panes: Pane[] }) => {
  const tools = filters && <div className="filters">{filters}</div>
  return <div className="m-stack">{!filtersBelow && tools}<StatGrid items={kpis} />{filtersBelow && tools}{panes.map((p) => <div key={p.id} className="m-pane">{p.node}</div>)}</div>
}

type Row = Record<string, Cell>
type Col = Column<never>
const isNumber = (c: Col) => c.kind === 'num' || c.kind === 'signed'
const cellText = (c: Col, v: Cell) => (v == null || v === '' ? '—' : c.kind === 'signed' ? fmtSigned(v as number, c.digits ?? 1) : c.kind === 'num' ? fmt(v as number, c.digits ?? 0) : dateText(String(v)))
const STEP = 12
/**
 * Records as a list. Each row shows its name and the figure the list is sorted by, so choosing
 * another sort also chooses what to read. Tap a row for every value.
 */
export function RecordList({ rows, columns, initialSort, onOpen, openLabel, direct }: { rows: object[]; columns: Col[]; initialSort?: Sort; onOpen?: (r: never) => void; openLabel?: string; direct?: boolean }) {
  const [name, ...rest] = columns.filter((c) => c.label !== '#') // a rank is not a name, and the order of the list says it
  const numbers = rest.filter(isNumber)
  const [sort, setSort] = useState<Sort | undefined>(initialSort)
  const [count, setCount] = useState(STEP)
  const [detail, setDetail] = useState<Row | null>(null)
  if (!rows.length) return <p className="empty">No results found. Pick another date or remove a filter.</p>
  const sorted = sortRows(rows as Row[], sort)
  const shown = numbers.find((c) => c.key === sort?.key) ?? numbers[0]
  const badge = rest.find((c) => c.kind === 'badge')
  const sortable = numbers.length > 1 || (numbers.length === 1 && !initialSort)
  const notes = rest.filter((c) => !isNumber(c) && c !== badge).slice(0, 2)
  const bar = shown?.bar
  const nameOf = (r: Row) => (isNumber(name) ? `${name.label} ` : '') + cellText(name, r[name.key])
  /** What else to say under the name, each thing once. */
  const noteOf = (r: Row) => [...new Set(notes.filter((c) => r[c.key] != null && r[c.key] !== '').map((c) => cellText(c, r[c.key])))].join(', ')
  const line = (r: Row) => {
    if (!bar || r[shown.key] == null) return null
    const pct = (v: number) => Math.min(100, (v / bar.max) * 100)
    const [from, to] = (bar.span?.(r as never) ?? [0, r[shown.key] as number]).map(pct)
    return <span className="m-line" aria-hidden><i style={{ marginLeft: `${from}%`, width: `${to - from}%`, background: bar.color?.(r as never) }} />{bar.mark && <em style={{ left: `${pct(bar.mark(r as never))}%` }} />}</span>
  }
  return (
    <div className="m-list">
      {sortable && (
        <div className="m-sort">
          <PickSheet label="Sort by" unit={shown?.key === sort?.key ? shown?.unit : undefined} value={sort?.key ?? ''} placeholder="Default order" onChange={(v) => setSort({ key: v, dir: isNumber(columns.find((c) => c.key === v)!) ? -1 : 1 })} options={columns.map((c) => ({ value: c.key, label: c.label, note: c.unit }))} />
          <button type="button" disabled={!sort} aria-label={sort?.dir === 1 ? 'Sorted low to high. Reverse' : 'Sorted high to low. Reverse'} onClick={() => sort && setSort({ ...sort, dir: -sort.dir as 1 | -1 })}>{sort?.dir === 1 ? <ArrowUpNarrowWide size={18} aria-hidden /> : <ArrowDownWideNarrow size={18} aria-hidden />}</button>
        </div>
      )}
      <ul>{sorted.slice(0, count).map((r, i) => (
        <li key={i}><button type="button" onClick={() => (direct && onOpen ? onOpen(r as never) : setDetail(r))}>
          <span className="m-name"><b>{nameOf(r)}</b>{noteOf(r) && <small>{noteOf(r)}</small>}</span>
          <span className="m-value">{shown && <b>{cellText(shown, r[shown.key])} {r[shown.key] != null && !(sortable && shown.key === sort?.key) && <small>{shown.unit}</small>}</b>}{badge && r[badge.key] != null && <Badge>{String(r[badge.key])}</Badge>}</span>
          {line(r)}
        </button></li>
      ))}</ul>
      {sorted.length > count && <button type="button" className="m-more" onClick={() => setCount(count + 24)}>Show more <span>{count} of {sorted.length}</span></button>}
      {detail && (
        <Dialog title={nameOf(detail)} onClose={() => setDetail(null)}>
          <dl className="m-facts">{rest.map((c) => <div key={c.key}><dt>{c.label}</dt><dd>{detail[c.key] == null ? <span className="missing">Not provided</span> : c.kind === 'badge' ? <Badge>{String(detail[c.key])}</Badge> : <>{cellText(c, detail[c.key])} <small>{c.unit}</small></>}</dd></div>)}</dl>
          {onOpen && <button type="button" className="btn btn-primary wide" onClick={() => { setDetail(null); history.back(); onOpen(detail as never) }}>{openLabel}</button>}
        </Dialog>
      )}
    </div>
  )
}
