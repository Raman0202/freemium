import { useId, useRef, useState } from 'react'
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { filterRows, inUse, nameOf, optionsOf, type Filter, type Picks } from '../lib/filters.ts'
import { fmt } from '../lib/format.ts'
import { usePhone } from '../lib/hooks.ts'
import { Button, SearchField } from './controls.tsx'
import { Dialog } from './Dialog.tsx'

type Props<R> = { rows: R[]; filters: Filter<R>[]; picks: Picks; onChange: (p: Picks) => void }

/** Button with the filters of one table: in a popover, or in a sheet on phones. */
export function FilterButton<R>({ title, ...props }: Props<R> & { title: string }) {
  const phone = usePhone(), id = useId()
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const used = props.filters.filter((f) => inUse(f, props.picks)).length
  const place = () => {
    const r = btn.current!.getBoundingClientRect(), s = pop.current!.style
    const below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < 300 && above > below, height = Math.min(400, up ? above : below)
    s.top = `${up ? r.top - 6 - height : r.bottom + 6}px`
    s.left = `${Math.max(8, Math.min(r.left, innerWidth - 468))}px`
    s.height = `${height}px`
  }
  return (
    <>
      <button ref={btn} type="button" className={used ? 'filter-btn on' : 'filter-btn'} aria-haspopup="dialog" aria-label={`Filters: ${title}${used ? `, ${used} in use` : ''}`} {...(phone ? { onClick: () => setOpen(true) } : { popoverTarget: id })}>
        <SlidersHorizontal size={14} aria-hidden /><span>Filters</span>{used > 0 && <em>{used}</em>}
      </button>
      {phone ? open && <Dialog title="Filters" onClose={() => setOpen(false)}><Choices {...props} onDone={() => history.back()} /></Dialog> : (
        <div ref={pop} id={id} popover="auto" className="filter-pop" role="dialog" aria-label={`Filters: ${title}`} onBeforeToggle={place} onToggle={(e) => setOpen(e.newState === 'open')}>
          {open && <Choices {...props} onDone={() => pop.current!.hidePopover()} />}
        </div>
      )}
    </>
  )
}

function Choices<R>({ rows, filters, picks, onChange, onDone }: Props<R> & { onDone: () => void }) {
  const phone = usePhone(), id = useId()
  const [at, setAt] = useState<string | null>(filters[0].id)
  const left = filterRows(rows, filters, picks).length
  return (
    <div className="filter-list">
      <ul>{filters.map((f) => {
        const set = (v: string[]) => onChange({ ...picks, [f.id]: v })
        const on = at === f.id
        return (
          <li key={f.id}>
            <button type="button" aria-expanded={on} aria-controls={id} onClick={() => setAt(on && phone ? null : f.id)}><span>{f.label}</span>{inUse(f, picks) && <em>{f.range ? 1 : picks[f.id].length}</em>}<ChevronDown size={14} aria-hidden /></button>
            {on && <div id={id} className="filter-pane">{f.range ? <Range label={f.label} unit={f.unit} values={rows.map(f.range).filter((v) => v !== null)} value={picks[f.id] ?? ['', '']} onChange={set} />
              : <Ticks label={f.label} options={optionsOf(rows, filters, picks, f)} value={picks[f.id] ?? []} onChange={set} />}</div>}
          </li>
        )
      })}</ul>
      <footer>
        <Button variant="ghost" disabled={!filters.some((f) => inUse(f, picks))} onClick={() => onChange({})}>Clear all</Button>
        <Button variant="primary" onClick={onDone}>Show {fmt(left)} {left === 1 ? 'row' : 'rows'}</Button>
      </footer>
    </div>
  )
}

function Ticks({ label, options, value, onChange }: { label: string; options: ReturnType<typeof optionsOf>; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase(), shown = options.filter((o) => o.label.toLowerCase().includes(needle))
  return (
    <div className="filter-ticks">
      {(options.length > 10 || q) && <SearchField value={q} onChange={setQ} label={`Search ${label}`} />}
      <ul>{shown.map((o) => (
        <li key={o.value}><label>
          <input type="checkbox" checked={value.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))} />
          <span>{o.label}</span><small>{fmt(o.count)}</small>
        </label></li>
      ))}</ul>
      {!shown.length && <p>No results found.</p>}
    </div>
  )
}

function Range({ label, unit, values, value, onChange }: { label: string; unit: string; values: number[]; value: string[]; onChange: (v: string[]) => void }) {
  const ends = values.length ? [Math.min(...values), Math.max(...values)] : [0, 0]
  return (
    <div className="filter-range">
      {['From', 'To'].map((end, i) => (
        <label key={end}><span>{end}</span><input type="number" inputMode="decimal" step="any" value={value[i]} placeholder={String(+ends[i].toFixed(2))} aria-label={`${label} ${end.toLowerCase()}, ${unit}`} onChange={(e) => onChange(value.with(i, e.target.value))} /></label>
      ))}
      <span>{unit}</span>
    </div>
  )
}

/** The filters in use, each with a way to take it off. */
export function FilterChips<R>({ rows, filters, picks, onChange }: Props<R>) {
  const used = filters.filter((f) => inUse(f, picks))
  if (!used.length) return null
  const chips = used.flatMap((f) => {
    if (!f.range) return picks[f.id].map((v) => ({ id: f.id, text: `${f.label}: ${nameOf(f, v)}`, rest: picks[f.id].filter((x) => x !== v) }))
    const [from, to] = picks[f.id]
    return [{ id: f.id, text: `${f.label}: ${from === '' ? `up to ${to}` : to === '' ? `from ${from}` : `${from} to ${to}`} ${f.unit}`, rest: [] as string[] }]
  })
  return (
    <div className="filter-chips">
      <b aria-live="polite">{fmt(filterRows(rows, filters, picks).length)} of {fmt(rows.length)}</b>
      <ul>{chips.map((c) => <li key={c.text}><button type="button" aria-label={`Remove filter ${c.text}`} onClick={() => onChange({ ...picks, [c.id]: c.rest })}><span>{c.text}</span><X size={12} aria-hidden /></button></li>)}</ul>
      <button type="button" onClick={() => onChange({})}>Clear all</button>
    </div>
  )
}
