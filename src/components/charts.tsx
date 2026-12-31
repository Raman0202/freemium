import { useId, useMemo, useState, type CSSProperties, type Key } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Area, Bar, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { runsOf } from '../lib/blocks.ts'
import { chartFilters, filterRows, inUse, type Picks, type Point } from '../lib/filters.ts'
import { fmt, sum } from '../lib/format.ts'
import { useSize, usePhone } from '../lib/hooks.ts'
import { ColumnChart, DayPlot } from '../mobile/kit.tsx'
import { ChartFilter, useFilter } from './Filters.tsx'

/** Series colours 1-5, in fixed order. */
export const C = ['var(--series, #34656D)', '#F18E52', '#0A9FD8', '#16A34A', '#64748B'] as const
const GRID = 'rgb(163 177 198 / .35)'
const GOOD = '#2E8B57', BAD = '#D64545' // --success, --destructive
const BLOCK_TICKS = [1, 12, 24, 36, 48, 60, 72, 84, 96]
const AXIS = { fontSize: 11, fill: '#6B7280' }
/** Axis titles, for charts that do not name their own. */
const Y_NAME: Record<string, string> = { '₹/MWh': 'Price', '₹/kWh': 'Price', MW: 'Power', MU: 'Energy', Hz: 'Frequency' }
/** An axis title with its unit, along the axis. */
const along = (name: string | undefined, unit: string, right?: boolean) => ({ value: name ? `${name} (${unit})` : unit, angle: right ? 90 : -90, position: right ? 'insideRight' as const : 'insideLeft' as const, offset: 8, style: { ...AXIS, textAnchor: 'middle' as const } })
const X_NAME: Record<string, string> = { time: 'Time of day', block: 'Time block (15 min each)', day: 'Date', month: 'Month', region: 'Region', band: 'Price (₹/kWh)' }

export type Series = { key: string; name: string; color: string; type?: 'line' | 'area' | /** One area on its own: a line over a fading fill. */ 'soft' | 'bar' | 'band'; dashed?: boolean; stack?: boolean; /** Round the outer end of a stacked bar. Only where a column shows one series on each side of zero. */ round?: boolean; negative?: string; right?: boolean }
type Props = { data: object[]; /** Wide bars, each with its value on top. For a few bars of one series. */ values?: boolean; /** Blocks (0-95) to tint, on a 'block' or 'time' axis, and what to call them. */ marks?: number[] | null; markName?: string; /** Axis titles, in place of the usual ones for the unit and for x. The y title is printed with the unit. */ xName?: string; yName?: string; /** 'time' and 'block' (1-96) get a day axis; a row's `title` replaces the x value in the tooltip. */ x: string; series: Series[]; unit: string; digits?: number; domain?: [number | 'auto', number | 'auto']; ticks?: number[]; label: string; refY?: { y: number; label: string }; /** Allowed range on the y-axis: shaded, with a dashed line at each limit. */ band?: [number, number]; /** Shaded parts of a 'time' axis, named at the top. */ zones?: { from: string; to: string; name: string; color: string }[]; step?: boolean; /** Marks this block on a `continuous` axis. */ now?: number; /** Row being pointed at, or null when the pointer leaves. */ onPoint?: (row: number | null) => void; /** A dot where each line ends. */ /** Zoom the 'block' axis to the blocks in `data`. */ cut?: boolean; ends?: boolean; /** Second y-axis, for series marked `right`. Only where two units must share one plot. */ right?: { unit: string; digits: number; domain: [number, number]; ticks: number[]; /** Target value, and the allowed range around it. */ centre: number; band: [number, number]; bandName: string } }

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

/** One chart for every x-axis series: lines, stacked areas, bars and a low-high band. One y-axis, plus an optional right one. Phones never get this drawing made smaller: they have charts of their own, read by finger. */
export function Chart(all: Props) {
  const phone = usePhone(), { data, series, x, label } = all
  const [picks, setPicks] = useState<Picks>({})
  const blocks = x === 'block' || (x === 'time' && data.length === 96)
  const filters = chartFilters(series.map((s) => s.name), data.map((r) => String((r as Record<string, unknown>)[x])), blocks, X_NAME[x]?.replace(/ \(.*/, '') ?? 'Group')
  const points = useMemo(() => Array.from({ length: data.length * series.length }, (_, i): Point => ({ at: Math.floor(i / series.length), series: i % series.length })), [data.length, series.length])
  const props = filters.some((f) => inUse(f, picks)) ? narrowed(all, filterRows(points, filters, picks)) : all
  return (
    <div className="chart-box">
      {data.length && !props.data.length ? <p className="empty">No results found.</p> : !phone || !data.length ? <PlainChart {...props} /> : isDay(props) ? <TouchDay {...props} /> : <TouchColumns {...props} />}
      <ChartFilter title={label} noun="value" rows={points} filters={filters} picks={picks} onChange={setPicks} />
    </div>
  )
}
/** A chart with only the points its filters leave. What is placed by block or time moves along. */
function narrowed(all: Props, left: Point[]): Props {
  const at = [...new Set(left.map((p) => p.at))], shown = new Set(left.map((p) => p.series)), data = at.map((i) => all.data[i])
  const time = all.x === 'time', first = (data[0] as { time: string } | undefined)?.time ?? '', last = (data.at(-1) as { time: string } | undefined)?.time ?? ''
  return {
    ...all, data, cut: at.length < all.data.length, series: all.series.filter((_, i) => shown.has(i)),
    marks: time ? all.marks?.map((b) => at.indexOf(b)).filter((i) => i >= 0) : all.marks,
    zones: time ? all.zones?.filter((z) => z.from <= last && z.to >= first).map((z) => ({ ...z, from: z.from < first ? first : z.from, to: z.to > last ? last : z.to })) : all.zones,
    onPoint: all.onPoint && ((i) => all.onPoint!(i === null ? null : at[i])),
  }
}
type Rows = Record<string, unknown>[]
/** A day of blocks, whole or from its start to now, with a figure in every block. */
const isDay = ({ data, x, series }: Props) => (data.length === 96 || (x === 'block' && data.length > 1 && data.length < 96 && (data as Rows).every((r, i) => r.block === i + 1))) && (x === 'block' || x === 'time')
  && series.every((s) => s.type !== 'bar' && (data as Rows).every((r) => (s.type === 'band' ? Array.isArray(r[s.key]) : typeof r[s.key] === 'number')))
const blockOf = (time: string) => +time.slice(0, 2) * 4 + +time.slice(3) / 15
/** The day chart of the phone app. A second unit has no place on it, so series of the right axis stay out. */
function TouchDay({ data, series, unit, digits, label, domain, ticks, zones, refY, band, marks }: Props) {
  const range = series.find((s) => s.type === 'band'), drawn = series.filter((s) => s !== range && !s.right), main = drawn.findIndex((s) => !s.dashed)
  const [low, high] = domain ?? []
  return <DayPlot label={label} unit={unit} digits={digits} height={260} stack={drawn.some((s) => s.type === 'area')} fit={low === 'auto'} ticks={ticks} domain={typeof low === 'number' && typeof high === 'number' ? [low, high] : undefined}
    target={band} limit={refY} marks={marks} zones={zones?.map((z) => ({ ...z, from: blockOf(z.from), to: blockOf(z.to) + 1 }))}
    traces={drawn.map((s, i) => ({ name: s.name, color: s.color, dashed: s.dashed, values: (data as Rows).map((r) => r[s.key] as number), ...(range && i === main && { band: (data as Rows).map((r) => r[range.key] as [number, number]), bandName: range.name }) }))} />
}
/** Everything else on phones: days and months open at the latest, other groups at the largest. */
function TouchColumns({ data, x, series, unit, digits, label, ticks, refY }: Props) {
  const rows = data as Rows, value = (r: Rows[number], key: string) => (typeof r[key] === 'number' ? r[key] : null)
  const sizes = rows.map((r) => sum(series.map((s) => Math.abs(value(r, s.key) ?? 0))))
  return <ColumnChart label={label} unit={unit} digits={digits} ticks={ticks} limit={refY} start={x === 'day' || x === 'month' ? rows.length - 1 : sizes.indexOf(Math.max(...sizes))} names={rows.map((r) => ({ short: String(r[x]), full: String(r.title ?? r[x]) }))}
    series={series.map((s) => ({ name: s.name, color: s.color, dashed: s.dashed, line: s.type !== 'bar', stack: s.stack, below: s.negative, values: rows.map((r) => value(r, s.key)) }))} />
}
function PlainChart({ data, x, series, unit, digits = 0, domain, ticks: yTicks, label, refY, band, zones, step, now, marks, markName, onPoint, ends, cut, right, values, xName = X_NAME[x], yName = Y_NAME[unit] }: Props) {
  const compact = (v: number) => (Math.abs(v) >= 1000 ? `${fmt(v / 1000, Number.isInteger(v / 1000) ? 0 : 1)}k` : fmt(v, Number.isInteger(v) ? 0 : 1))
  const time = x === 'time', id = useId()
  const [from, to] = cut && x === 'block' ? [data[0], data.at(-1)!].map((r) => (r as { block: number }).block) : [1, 96]
  const blockTicks = cut ? [...new Set([from, ...BLOCK_TICKS.filter((b) => b - from > 2 && to - b > 2), to])] : BLOCK_TICKS
  const [plot, width] = useSize<HTMLDivElement>()
  const every = width < 420 ? 6 : 3 // hours between labels
  const skip = data.length > 6 && width ? Math.max(0, Math.ceil((data.length * 18) / Math.max(1, width - 60)) - 1) : 0 // slanted labels need 18px each
  // Few labels, but long ones: slant them too when they would touch.
  const tight = !time && x !== 'block' && width > 0 && Math.max(...data.map((r) => String((r as Record<string, unknown>)[x]).length)) * 6.5 > (width - 54) / data.length
  const ticks = time ? (data as { time: string }[]).map((r) => r.time).filter((t) => t.endsWith(':00') && +t.slice(0, 2) % every === 0) : undefined
  const edge = (b: number, end: 0 | 1) => (time ? (data as { time: string }[])[b].time : Math.max(from, Math.min(to, b + 0.5 + end)))
  const tints = marks && marks.length < 96 ? runsOf(marks).filter(([a, b]) => time || (b + 1 >= from && a + 1 <= to)) : []
  return (
    <div className="chart" role="group" aria-label={label}>
      <div ref={plot} className="chart-plot">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart onMouseMove={onPoint && ((e) => onPoint(e.isTooltipActive && e.activeTooltipIndex != null ? Number(e.activeTooltipIndex) : null))} onMouseLeave={onPoint && (() => onPoint(null))} data={data} margin={{ top: values ? 22 : 8, right: right ? 0 : 8, bottom: 0, left: 0 }} stackOffset="sign" barCategoryGap="18%">
            {zones?.map((z) => <ReferenceArea key={z.name} x1={z.from} x2={z.to} fill={z.color} fillOpacity={0.09} label={{ value: z.name, position: 'insideTop', fontSize: 11, fontWeight: 600, fill: z.color }} />)}
            <CartesianGrid vertical={false} stroke={GRID} />
            {x === 'block' ? (
              <XAxis type="number" dataKey="block" domain={[from, to]} ticks={blockTicks} interval={0} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
            ) : <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} ticks={ticks} minTickGap={12} {...(!time && { interval: skip, ...(((data.length > 6 && !values) || tight) && { angle: -35, textAnchor: 'end', height: tight ? 66 : 52 }) })} />}
            <YAxis label={along(yName, unit)} tick={AXIS} tickLine={false} axisLine={false} width={band ? 60 : 54} tickFormatter={band ? (v: number) => fmt(v, digits) : compact} domain={domain} ticks={yTicks} interval={band ? 0 : undefined} />
            {right && <YAxis yAxisId="right" orientation="right" label={along(Y_NAME[right.unit], right.unit, true)} tickLine={false} axisLine={false} width={60} domain={right.domain} ticks={right.ticks} interval={0}
              tick={({ x, y, payload }) => <text x={x} y={y} dy={4} fontSize={11} fontWeight={600} fill={payload.value === right.centre ? GOOD : payload.value <= right.band[0] || payload.value >= right.band[1] ? BAD : AXIS.fill}>{fmt(payload.value, right.digits)}</text>} />}
            {band && <ReferenceArea y1={band[0]} y2={band[1]} fill={GOOD} fillOpacity={0.12} />}
            {band?.map((v) => <ReferenceLine key={v} y={v} stroke={GOOD} strokeOpacity={0.7} strokeWidth={1} strokeDasharray="4 4" />)}
            {right && <ReferenceArea yAxisId="right" y1={right.band[0]} y2={right.band[1]} fill={GOOD} fillOpacity={0.1} />}
            {right && <ReferenceLine yAxisId="right" y={right.centre} stroke={GOOD} strokeWidth={1} />}
            {right?.band.map((v) => <ReferenceLine key={v} yAxisId="right" y={v} stroke={BAD} strokeWidth={1} strokeDasharray="4 4" />)}
            {x === 'block' && blockTicks.map((b) => <ReferenceLine key={b} x={b} stroke={GRID} />)}
            <Tooltip isAnimationActive={false} cursor={{ stroke: '#9CA3AF', fill: 'rgb(52 101 109 / .06)' }} content={(p) => <Tip {...(p as unknown as TipProps)} series={series} unit={unit} digits={digits} right={right} />} />
            {tints.map(([a, b], i) => {
              const words = i ? undefined : { value: markName, position: (time ? a > 80 : a > to - (to - from) * 0.16) ? 'insideTopRight' as const : 'insideTopLeft' as const, fontSize: 11, fontWeight: 600, fill: '#C8642B' }
              return time && a === b ? <ReferenceLine key={a} x={edge(a, 0)} stroke="#F18E52" strokeWidth={1.5} label={words} /> : <ReferenceArea key={a} x1={edge(a, 0)} x2={edge(b, 1 - +time as 0 | 1)} fill="#F18E52" fillOpacity={0.16} stroke="#F18E52" strokeOpacity={0.7} strokeDasharray="4 3" label={words} />
            })}
            {now && <ReferenceLine x={now} stroke="#F18E52" strokeWidth={1.5} strokeDasharray="4 3" label={{ value: 'Now', position: now > to - (to - from) * 0.08 ? 'insideTopRight' : 'insideTopLeft', fontSize: 11, fontWeight: 600, fill: '#C8642B' }} />}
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
                <Bar {...p} key={s.key} stackId={s.stack ? 'b' : undefined} fill={s.color} maxBarSize={values ? 56 : 26} radius={s.stack && !s.round ? 0 : [4, 4, 0, 0]}>
                  {values && <LabelList dataKey={s.key} position="top" fontSize={12} fontWeight={600} fill="var(--headline)" stroke="#fff" strokeWidth={4} style={{ paintOrder: 'stroke' }} formatter={(v) => fmt(Number(v), digits)} />}
                  {s.negative && data.map((d, i) => <Cell key={i} fill={((d as Record<string, number>)[s.key] ?? 0) < 0 ? s.negative : s.color} />)}
                </Bar>
              )
              return <Line {...p} key={s.key} yAxisId={s.right ? 'right' : 0} type={curve} stroke={s.color} strokeWidth={s.right ? 1.5 : 2} strokeDasharray={s.dashed ? '5 4' : undefined} dot={dot || false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} />
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {xName && <p className="chart-x">{xName}</p>}
      {series.length > 1 && <Legend series={right ? [...series, { name: `${right.bandName} ${right.band.map((v) => fmt(v, right.digits)).join('–')}`, color: GOOD, type: 'band' }] : series} />}
    </div>
  )
}

export type ShareItem = { label: string; value: number; color: string }
/** The parts ticked by name, and the button to do so. */
const usePartFilter = <P extends { label: string }>(all: P[], name: string) => useFilter(name, all, all.length < 2 ? [] : [{ id: 'label', label: name, of: (p: P) => p.label }], 'value')
const shareOf = (items: ShareItem[]) => { const total = sum(items.map((i) => i.value)); return (v: number) => (total ? (v / total) * 100 : 0) }

/** Parts of a whole: a ring with the total in the middle, and every share printed beside it. */
export function Donut({ items: all, name, valueName, unit, digits = 1 }: { items: ShareItem[]; /** Column headings: the parts, and their values. */ name: string; valueName: string; unit: string; digits?: number }) {
  const [items, filter] = usePartFilter(all, name)
  const share = shareOf(items)
  return (
    <div className="donut">{filter}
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
export function BarList({ items: all, unit, digits = 1, total }: { items: BarItem[]; unit: string; digits?: number | ((v: number) => number); total?: number }) {
  const [items, filter] = usePartFilter(all, 'Name')
  const max = Math.max(...items.map((i) => i.value)) || 1
  return (
    <div className="barlist">
      <div className="chart-top"><span>{unit}</span>{filter}</div>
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
