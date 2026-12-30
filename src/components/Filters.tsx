import { useId, useRef, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { filterRows, inUse, nameOf, optionsOf, type Filter, type Picks } from '../lib/filters.ts'
import { fmt } from '../lib/format.ts'
import { usePhone } from '../lib/hooks.ts'
import { Button, SearchField } from './controls.tsx'
import { Dialog } from './Dialog.tsx'

type Props<R> = { rows: R[]; filters: Filter<R>[]; picks: Picks; onChange: (p: Picks) => void }

const SEARCH_FROM = 10 // more options than this get a search field
const WIDTH = 300 // of the popover, in px. Must match styles.css.
/** Button with the filters of one table: in a popover, or in a sheet on phones. */
export function FilterButton<R>({ title, ...props }: Props<R> & { title: string }) {
  const phone = usePhone(), id = useId()
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const used = props.filters.filter((f) => inUse(f, props.picks)).length
  const place = () => {
    const r = btn.current!.getBoundingClientRect(), s = pop.current!.style
    const below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < 380 && above > below
    s.top = up ? 'auto' : `${r.bottom + 6}px`
    s.bottom = up ? `${innerHeight - r.top + 6}px` : 'auto'
    s.left = `${Math.max(8, r.left + WIDTH + 8 > innerWidth ? r.right - WIDTH : r.left)}px`
    s.maxHeight = `${Math.min(420, up ? above : below)}px`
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
  const [at, setAt] = useState(filters[0].id)
  const f = filters.find((x) => x.id === at) ?? filters[0]
  const set = (v: string[]) => onChange({ ...picks, [f.id]: v })
  const left = filterRows(rows, filters, picks).length
  return (
    <div className="filter-list">
      {filters.length > 1 ? <div className="filter-names" role="group" aria-label="Filter by">{filters.map((x) => (
        <button key={x.id} type="button" aria-pressed={x === f} onClick={() => setAt(x.id)}>{x.label}{inUse(x, picks) && <em>{x.range ? 1 : picks[x.id].length}</em>}</button>
      ))}</div> : <b className="filter-name">{f.label}</b>}
      {f.range ? <Range key={f.id} label={f.label} unit={f.unit} values={rows.map(f.range).filter((v) => v !== null)} value={picks[f.id] ?? ['', '']} onChange={set} />
        : <Ticks key={f.id} label={f.label} options={optionsOf(rows, filters, picks, f)} value={picks[f.id] ?? []} onChange={set} />}
      <footer>
        <span aria-live="polite">{left === rows.length ? '' : `${fmt(left)} of `}{fmt(rows.length)} {rows.length === 1 ? 'row' : 'rows'}</span>
        {filters.some((x) => inUse(x, picks)) && <button type="button" onClick={() => onChange({})}>Clear all</button>}
        <Button variant="soft" onClick={onDone}>Done</Button>
      </footer>
    </div>
  )
}

function Ticks({ label, options, value, onChange }: { label: string; options: ReturnType<typeof optionsOf>; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase(), shown = options.filter((o) => o.label.toLowerCase().includes(needle)), names = shown.map((o) => o.value)
  const picked = names.filter((v) => value.includes(v)).length, every = picked === names.length, long = options.length > SEARCH_FROM || !!q
  return (
    <div className="filter-ticks">
      {long && <SearchField value={q} onChange={setQ} label={`Search ${label}`} />}
      <ul className={long ? 'long' : undefined}>
        {shown.length > 1 && <li><label className="all">
          <input type="checkbox" checked={every} ref={(el) => { if (el) el.indeterminate = picked > 0 && !every }} onChange={() => onChange(every ? value.filter((v) => !names.includes(v)) : [...new Set([...value, ...names])])} /><span>Select all</span>
        </label></li>}
        {shown.map((o) => (
          <li key={o.value}><label>
            <input type="checkbox" checked={value.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))} /><span>{o.label}</span><small>{fmt(o.count)}</small>
          </label></li>
        ))}
        {!shown.length && <li className="none">No results found.</li>}
      </ul>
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
