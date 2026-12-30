import { useId, type CSSProperties, type Key } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { runsOf } from '../lib/blocks.ts'
import { fmt, sum } from '../lib/format.ts'
import { useSize, usePhone } from '../lib/hooks.ts'
import { DayPlot } from '../mobile/kit.tsx'

/** Series colours 1-5, in fixed order. */
export const C = ['var(--series, #34656D)', '#F18E52', '#0A9FD8', '#16A34A', '#64748B'] as const
const GRID = 'rgb(163 177 198 / .35)'
const GOOD = '#2E8B57', BAD = '#D64545' // --success, --destructive
const BLOCK_TICKS = [1, 12, 24, 36, 48, 60, 72, 84, 96]
const AXIS = { fontSize: 11, fill: '#6B7280' }

export type Series = { key: string; name: string; color: string; type?: 'line' | 'area' | /** One area on its own: a line over a fading fill. */ 'soft' | 'bar' | 'band'; dashed?: boolean; stack?: boolean; /** Round the outer end of a stacked bar. Only where a column shows one series on each side of zero. */ round?: boolean; negative?: string; right?: boolean }
type Props = { data: object[]; /** Blocks (0-95) to tint, on a 'block' or 'time' axis, and what to call them. */ marks?: number[] | null; markName?: string; /** Axis names. The y name is printed with the unit. */ xName?: string; yName?: string; /** 'time' and 'block' (1-96) get a day axis; a row's `title` replaces the x value in the tooltip. */ x: string; series: Series[]; unit: string; digits?: number; domain?: [number | 'auto', number | 'auto']; ticks?: number[]; label: string; refY?: { y: number; label: string }; /** Allowed range on the y-axis: shaded, with a dashed line at each limit. */ band?: [number, number]; /** Shaded parts of a 'time' axis, named at the top. */ zones?: { from: string; to: string; name: string; color: string }[]; step?: boolean; /** Marks this block on a `continuous` axis. */ now?: number; /** Row being pointed at, or null when the pointer leaves. */ onPoint?: (row: number | null) => void; /** Number the 'block' axis 1 to 96 instead of naming ranges of blocks. */ continuous?: boolean; /** A dot where each line ends. */ ends?: boolean; /** Second y-axis, for series marked `right`. Only where two units must share one plot. */ right?: { unit: string; digits: number; domain: [number, number]; ticks: number[]; /** Target value, and the allowed range around it. */ centre: number; band: [number, number]; bandName: string } }

type TipProps = { active?: boolean; label?: string | number; payload?: readonly { payload?: Record<string, unknown> }[] }
function Tip({ active, label, payload, series, unit, digits, right }: TipProps & Pick<Props, 'series' | 'unit' | 'digits' | 'right'>) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  const show = (v: unknown, d = digits) => (Array.isArray(v) ? v.map((n) => fmt(n, d)).join(' – ') : fmt(v as number, d))
  const side = (v: number) => (!right ? '' : v < right.band[0] ? ', below band' : v > right.band[1] ? ', above band' : '')
  return (
    <div className="tip"><b>{(row.title as string) ?? label}</b>
      {series.map((s) => <div key={s.key}><i style={{ background: s.color }} /><span>{s.name}</span><strong>{s.right && right ? `${show(row[s.key], right.digits)} ${right.unit}${side(row[s.key] as number)}` : `${show(row[s.key])} ${unit}`}</strong></div>)}
    </div>
  )
}

export function Legend({ series }: { series: Pick<Series, 'name' | 'color' | 'type' | 'dashed'>[] }) {
  return <ul className="legend">{series.map((s) => <li key={s.name}><i className={s.type === 'line' || !s.type ? (s.dashed ? 'dash' : 'line') : ''} style={{ color: s.color, opacity: s.type === 'band' ? 0.25 : 1 }} />{s.name}</li>)}</ul>
}

/** One chart for every x-axis series: lines, stacked areas, bars and a low-high band. One y-axis, plus an optional right one. */
export function Chart(props: Props) {
  return usePhone() && wholeDay(props) ? <TouchDay {...props} /> : <PlainChart {...props} />
}
/** All 96 blocks of a day, with nothing drawn that the phone's day chart does not know. */
const wholeDay = ({ data, x, series, zones, refY, right, band }: Props) => (x === 'block' || x === 'time') && data.length === 96 && !zones && !refY && !right && !band && series.every((s) => s.type !== 'band' && s.type !== 'bar' && data.every((r) => typeof (r as Record<string, unknown>)[s.key] === 'number'))
/** On phones a day is read by finger, and the figures stand above the plot. */
const TouchDay = ({ data, series, unit, digits, label, domain }: Props) => (
  <DayPlot label={label} unit={unit} digits={digits} height={260} stack={series.some((s) => s.type === 'area')} fit={domain?.[0] === 'auto'}
    traces={series.map((s) => ({ name: s.name, color: s.color, dashed: s.dashed, values: data.map((r) => (r as Record<string, number>)[s.key]) }))} />
)
function PlainChart({ data, x, series, unit, digits = 0, domain, ticks: yTicks, label, refY, band, zones, step, now, marks, markName, onPoint, continuous, ends, right, xName, yName }: Props) {
  const compact = (v: number) => (Math.abs(v) >= 1000 ? `${fmt(v / 1000, Number.isInteger(v / 1000) ? 0 : 1)}k` : fmt(v, Number.isInteger(v) ? 0 : 1))
  const time = x === 'time', id = useId()
  const [plot, width] = useSize<HTMLDivElement>()
  const every = width < 420 ? 6 : 3 // hours between labels
  const skip = data.length > 6 && width ? Math.max(0, Math.ceil((data.length * 18) / Math.max(1, width - 60)) - 1) : 0 // slanted labels need 18px each
  // Few labels, but long ones: slant them too when they would touch.
  const tight = !time && x !== 'block' && width > 0 && Math.max(...data.map((r) => String((r as Record<string, unknown>)[x]).length)) * 6.5 > (width - 54) / data.length
  const ticks = time ? (data as { time: string }[]).map((r) => r.time).filter((t) => t.endsWith(':00') && +t.slice(0, 2) % every === 0) : undefined
  const bin = width < 420 ? 24 : width < 620 ? 16 : 8 // blocks per bin on the 'block' axis
  const bins = Array.from({ length: 96 / bin }, (_, i) => i * bin)
  const edge = (b: number, end: 0 | 1) => (time ? (data as { time: string }[])[b].time : continuous ? Math.max(1, Math.min(96, b + 0.5 + end)) : b + end)
  const tints = marks && marks.length < 96 ? runsOf(marks) : []
  return (
    <div className="chart" role="group" aria-label={label}>
      <div className="chart-top"><span>{yName ? `${yName} (${unit})` : unit}</span>{series.length > 1 && <Legend series={right ? [...series, { name: `${right.bandName} ${right.band.map((v) => fmt(v, right.digits)).join('–')}`, color: GOOD, type: 'band' }] : series} />}{right && <span>{right.unit}</span>}</div>
      <div ref={plot} className="chart-plot">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart onMouseMove={onPoint && ((e) => onPoint(e.isTooltipActive && e.activeTooltipIndex != null ? Number(e.activeTooltipIndex) : null))} onMouseLeave={onPoint && (() => onPoint(null))} data={data} margin={{ top: 8, right: right ? 0 : 12, bottom: 0, left: 0 }} stackOffset="sign" barCategoryGap="18%">
            {zones?.map((z) => <ReferenceArea key={z.name} x1={z.from} x2={z.to} fill={z.color} fillOpacity={0.09} label={{ value: z.name, position: 'insideTop', fontSize: 11, fontWeight: 600, fill: z.color }} />)}
            <CartesianGrid vertical={false} stroke={GRID} />
            {x === 'block' && continuous ? (
              <XAxis type="number" dataKey="block" domain={[1, 96]} ticks={BLOCK_TICKS} interval={0} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
            ) : x === 'block' ? (
              <XAxis type="number" dataKey={(r) => r.block - 0.5} domain={[0, 96]} ticks={bins.map((b) => b + bin / 2)} interval={0} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} tickFormatter={(mid: number) => `${mid - bin / 2 + 1}–${mid + bin / 2}`} />
            ) : <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} ticks={ticks} minTickGap={12} {...(!time && { interval: skip, ...((data.length > 6 || tight) && { angle: -35, textAnchor: 'end', height: tight ? 66 : 52 }) })} />}
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={42} tickFormatter={band ? (v: number) => fmt(v, digits) : compact} domain={domain} ticks={yTicks} interval={band ? 0 : undefined} />
            {right && <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} width={42} domain={right.domain} ticks={right.ticks} interval={0}
              tick={({ x, y, payload }) => <text x={x} y={y} dy={4} fontSize={11} fontWeight={600} fill={payload.value === right.centre ? GOOD : payload.value <= right.band[0] || payload.value >= right.band[1] ? BAD : AXIS.fill}>{fmt(payload.value, right.digits)}</text>} />}
            {band && <ReferenceArea y1={band[0]} y2={band[1]} fill={GOOD} fillOpacity={0.12} />}
            {band?.map((v) => <ReferenceLine key={v} y={v} stroke={GOOD} strokeOpacity={0.7} strokeWidth={1} strokeDasharray="4 4" />)}
            {right && <ReferenceArea yAxisId="right" y1={right.band[0]} y2={right.band[1]} fill={GOOD} fillOpacity={0.1} />}
            {right && <ReferenceLine yAxisId="right" y={right.centre} stroke={GOOD} strokeWidth={1} />}
            {right?.band.map((v) => <ReferenceLine key={v} yAxisId="right" y={v} stroke={BAD} strokeWidth={1} strokeDasharray="4 4" />)}
            {x === 'block' && (continuous ? BLOCK_TICKS : [...bins, 96]).map((b) => <ReferenceLine key={b} x={b} stroke={GRID} />)}
            <Tooltip isAnimationActive={false} cursor={{ stroke: '#9CA3AF', fill: 'rgb(52 101 109 / .06)' }} content={(p) => <Tip {...(p as unknown as TipProps)} series={series} unit={unit} digits={digits} right={right} />} />
            {tints.map(([a, b], i) => {
              const words = i ? undefined : { value: markName, position: a > 80 ? 'insideTopRight' as const : 'insideTopLeft' as const, fontSize: 11, fontWeight: 600, fill: '#C8642B' }
              return time && a === b ? <ReferenceLine key={a} x={edge(a, 0)} stroke="#F18E52" strokeWidth={1.5} label={words} /> : <ReferenceArea key={a} x1={edge(a, 0)} x2={edge(b, 1 - +time as 0 | 1)} fill="#F18E52" fillOpacity={0.16} stroke="#F18E52" strokeOpacity={0.7} strokeDasharray="4 3" label={words} />
            })}
            {now && <ReferenceLine x={now} stroke="#F18E52" strokeWidth={1.5} strokeDasharray="4 3" label={{ value: 'Now', position: now > 88 ? 'insideTopRight' : 'insideTopLeft', fontSize: 11, fontWeight: 600, fill: '#C8642B' }} />}
            {refY && <ReferenceLine y={refY.y} stroke="#6B7280" strokeWidth={1} label={{ value: refY.label, position: /* above the line where the plot has room there, clear of the data */ typeof domain?.[1] === 'number' && domain[1] > refY.y ? 'insideBottomLeft' : 'insideTopLeft', fontSize: 11, fill: '#6B7280' }} />}
            <defs>{series.filter((s) => s.type === 'soft').map((s) => <linearGradient key={s.key} id={id + s.key} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity={0.42} /><stop offset="1" stopColor={s.color} stopOpacity={0.04} /></linearGradient>)}</defs>
            {series.map((s) => {
              const p = { key: s.key, dataKey: s.key, name: s.name, isAnimationActive: false }
              const curve = step ? 'stepAfter' : 'monotone'
              const dot = ends && (({ key, cx, cy, index }: { key?: Key | null; cx?: number; cy?: number; index?: number }) => index === data.length - 1 ? <circle key={key} cx={cx} cy={cy} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} /> : <g key={key} />)
              if (s.type === 'band') return <Area {...p} key={s.key} type={curve} stroke="none" fill={s.color} fillOpacity={0.16} activeDot={false} />
              if (s.type === 'soft') return <Area {...p} key={s.key} type={curve} stroke={s.color} strokeWidth={2.5} fill={`url(#${id + s.key})`} fillOpacity={1} dot={dot} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} />
              if (s.type === 'area') return <Area {...p} key={s.key} type={curve} stackId="a" stroke="#fff" strokeWidth={1} fill={s.color} fillOpacity={0.88} activeDot={false} />
              if (s.type === 'bar') return (
                <Bar {...p} key={s.key} stackId={s.stack ? 'b' : undefined} fill={s.color} maxBarSize={26} radius={s.stack && !s.round ? 0 : [4, 4, 0, 0]}>
                  {s.negative && data.map((d, i) => <Cell key={i} fill={((d as Record<string, number>)[s.key] ?? 0) < 0 ? s.negative : s.color} />)}
                </Bar>
              )
              return <Line {...p} key={s.key} yAxisId={s.right ? 'right' : 0} type={curve} stroke={s.color} strokeWidth={s.right ? 1.5 : 2} strokeDasharray={s.dashed ? '5 4' : undefined} dot={dot || false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} />
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {xName && <p className="chart-x">{xName}</p>}
    </div>
  )
}

export type ShareItem = { label: string; value: number; color: string }
const shareOf = (items: ShareItem[]) => { const total = sum(items.map((i) => i.value)); return (v: number) => (total ? (v / total) * 100 : 0) }

/** Parts of a whole: a ring with the total in the middle, and every share printed beside it. */
export function Donut({ items, name, valueName, unit, digits = 1 }: { items: ShareItem[]; /** Column headings: the parts, and their values. */ name: string; valueName: string; unit: string; digits?: number }) {
  const share = shareOf(items)
  return (
    <div className="donut">
      <div className="donut-plot" aria-hidden>
        <p><b>{fmt(sum(items.map((i) => i.value)), digits)}</b>{unit}</p>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie data={items.map((i) => ({ ...i, fill: i.color }))} dataKey="value" nameKey="label" outerRadius="98%" innerRadius="66%" startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} isAnimationActive={false} />
            <Tooltip isAnimationActive={false} content={({ active, payload }) => {
              const i = payload?.[0]?.payload as ShareItem | undefined
              return active && i ? <div className="tip"><b>{i.label}</b><div><i style={{ background: i.color }} /><span>{fmt(share(i.value), 1)}%</span><strong>{fmt(i.value, digits)} {unit}</strong></div></div> : null
            }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul><li className="head"><span>{name}</span><small>{valueName}</small><b>Share</b></li>{items.map((i) => <li key={i.label}><i style={{ background: i.color }} /><span>{i.label}</span><small>{fmt(i.value, digits)} {unit}</small><b>{fmt(share(i.value), 1)}%</b></li>)}</ul>
    </div>
  )
}

/** `note` goes on a second line, under the value. */
export type Fact = [label: string, value: string, unit: string, note?: string]
/** Share of each part: a tile each where there is room, else one compact bar each. `facts` show in the tiles only. */
export function ShareTiles({ items, unit, digits = 1 }: { items: (ShareItem & { icon: LucideIcon; facts: Fact[] })[]; unit: string; digits?: number }) {
  const share = shareOf(items)
  return (
    <ul className="sharetiles">{items.map(({ label, value, color, icon: Icon, facts }) => (
      <li key={label} style={{ '--c': color } as CSSProperties}>
        <span><i aria-hidden><Icon /></i>{label}</span>
        <b>{fmt(share(value), 1)}%</b>
        <small>{fmt(value, digits)} {unit}</small>
        <div aria-hidden><i style={{ width: `${share(value)}%` }} /></div>
        <dl>{([['Generation', fmt(value, digits), unit], ...facts] as Fact[]).map(([k, v, u, note]) => <div key={k}><dt>{k}</dt><dd>{v} <small>{u}</small></dd>{note && <dd className="note">{note}</dd>}</div>)}</dl>
      </li>
    ))}</ul>
  )
}

export type BarItem = { label: string; value: number; color?: string; /** Makes the row a button. */ onOpen?: () => void }
/** Ranked horizontal bars with printed values, and their part of `total` where it is given. */
export function BarList({ items, unit, digits = 1, total }: { items: BarItem[]; unit: string; digits?: number | ((v: number) => number); total?: number }) {
  const max = Math.max(...items.map((i) => i.value)) || 1
  return (
    <div className="barlist">
      <div className="chart-top"><span>{unit}</span></div>
      <ul>{items.map((i, n) => (
        <li key={n}>
          <span title={i.label}>{i.onOpen ? <button type="button" onClick={i.onOpen}>{i.label}</button> : i.label}</span>
          <div><i style={{ width: `${(i.value / max) * 100}%`, background: i.color ?? C[0] }} /></div>
          <b>{fmt(i.value, typeof digits === 'number' ? digits : digits(i.value))}{total ? <small>{fmt((i.value / total) * 100, 1)}%</small> : null}</b>
        </li>
      ))}</ul>
    </div>
  )
}
