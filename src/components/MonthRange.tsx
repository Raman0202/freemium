import { useState } from 'react'
import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react'
import { Picker } from './When.tsx'

/** The first and the last month, as 2026-08. */
export type Range = { from: string; to: string }
const word = (month: string, year = true) => new Date(month).toLocaleDateString('en-GB', { month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' })
export const rangeName = ({ from, to }: Range) => (from === to ? word(from) : `${word(from)} – ${word(to)}`)

function Panel({ months, value, onPick }: { months: string[]; value: Range; onPick: (r: Range) => void }) {
  const years = [...new Set(months.map((q) => q.slice(0, 4)))], last = months.at(-1)!
  const [at, setAt] = useState(() => Math.max(0, Math.min(years.indexOf(value.from.slice(0, 4)), years.length - 2)))
  /** The first month of a new range, and the month under the pointer. */
  const [start, setStart] = useState<string | null>(null), [over, setOver] = useState<string | null>(null)
  const order = (a: string, b: string): Range => (a < b ? { from: a, to: b } : { from: b, to: a }), shown = start ? order(start, over ?? start) : value
  const latest = (n: number): Range => ({ from: months.at(-n)!, to: last })
  const lastYear = +last.slice(0, 4) - (+last.slice(5) < 4 ? 1 : 0)
  const presets = ([['Latest month', latest(1)], ['3 months', latest(3)], ['6 months', latest(6)], ['12 months', latest(12)], ...[1, 2].map((n): [string, Range] => [`FY ${(lastYear - n) % 100}-${(lastYear - n + 1) % 100}`, { from: `${lastYear - n}-04`, to: `${lastYear - n + 1}-03` }]), ['All months', { from: months[0], to: last }]] as [string, Range][]).filter(([, r], i, all) => r.from >= months[0] && all.findIndex(([, q]) => q.from === r.from && q.to === r.to) === i) // only what can be picked, each once
  return (
    <div className="month-range">
      <div role="group" aria-label="Periods">{presets.map(([name, r]) => <button key={name} type="button" aria-pressed={!start && r.from === value.from && r.to === value.to} onClick={() => onPick(r)}>{name}</button>)}</div>
      <p aria-live="polite"><span data-now={!start || undefined}><small>From</small><b>{word(shown.from)}</b></span><i aria-hidden /><span data-now={!!start || undefined}><small>To</small><b>{start && !over ? '—' : word(shown.to)}</b></span></p>
      <div className="month-years" onPointerLeave={() => setOver(null)}>
        <button type="button" aria-label="Earlier year" disabled={!at} onClick={() => setAt(at - 1)}><ChevronLeft size={16} aria-hidden /></button>
        <button type="button" aria-label="Later year" disabled={at >= years.length - 2} onClick={() => setAt(at + 1)}><ChevronRight size={16} aria-hidden /></button>
        {years.slice(at, at + 2).map((y) => (
          <section key={y} aria-label={y}><h4>{y}</h4><div>{Array.from({ length: 12 }, (_, i) => {
            const month = `${y}-${String(i + 1).padStart(2, '0')}`, inside = month >= shown.from && month <= shown.to
            return <button key={month} type="button" disabled={!months.includes(month)} aria-label={word(month)} aria-pressed={inside} data-end={(inside && (month === shown.from || month === shown.to)) || undefined} onPointerEnter={() => setOver(month)} onFocus={() => setOver(month)} onClick={() => { if (start) onPick(order(start, month)); else { setStart(month); setOver(null) } }}>{word(month, false)}</button>
          })}</div></section>
        ))}
      </div>
    </div>
  )
}
/** A button with a range of months: click the first, then the last, or take one of the usual periods. */
export function MonthRange({ months, value, on, onChange }: { /** All that can be picked, in order. */ months: string[]; value: Range; /** Not the usual period. */ on: boolean; onChange: (r: Range) => void }) {
  return <Picker label="Period" icon={CalendarRange} on={on} text={rangeName(value)}>{(close) => <Panel months={months} value={value} onPick={(r) => { onChange(r); close() }} />}</Picker>
}
