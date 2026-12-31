import { createContext, useContext, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SlidersHorizontal } from 'lucide-react'
import { filterRows, inUse, optionsOf, type Filter, type Picks } from '../lib/filters.ts'
import { fmt } from '../lib/format.ts'
import { usePhone } from '../lib/hooks.ts'
import { Button, SearchField } from './controls.tsx'
import { Dialog } from './Dialog.tsx'

type Props<R> = { rows: R[]; filters: Filter<R>[]; picks: Picks; onChange: (p: Picks) => void; /** What the rows are, where it is not a table. */ noun?: string }

/** Where a chart puts its Filters button: the header of its panel. Undefined is on the chart itself, and null is nowhere. */
export const FilterPlace = createContext<HTMLElement | null | undefined>(undefined)
/** The Filters button of a chart. */
export function ChartFilter<R>(props: Props<R> & { title: string }) {
  const place = useContext(FilterPlace)
  if (!props.filters.length || place === null) return null
  return place ? createPortal(<FilterButton {...props} />, place) : <div className="chart-filter"><FilterButton {...props} /></div>
}

/** The rows that the filters leave, and the Filters button, for a table or chart that draws itself. */
export function useFilter<R>(title: string, rows: R[], filters: Filter<R>[], noun?: string) {
  const [picks, setPicks] = useState<Picks>({})
  return [filterRows(rows, filters, picks), <ChartFilter key="filter" title={title} noun={noun} rows={rows} filters={filters} picks={picks} onChange={setPicks} />] as const
}

const SEARCH_FROM = 10 // more options than this get a search field
const WIDTH = 300, WIDE = 480 // px, of the popover with one filter and with a list of them
/** Button with the filters of one table: in a popover, or in a sheet on phones. */
export function FilterButton<R>({ title, ...props }: Props<R> & { title: string }) {
  const phone = usePhone(), id = useId()
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const used = props.filters.filter((f) => inUse(f, props.picks)).length
  const width = props.filters.length > 1 ? WIDE : WIDTH
  const place = () => {
    const r = btn.current!.getBoundingClientRect(), s = pop.current!.style
    const below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < 380 && above > below
    s.top = up ? 'auto' : `${r.bottom + 6}px`
    s.bottom = up ? `${innerHeight - r.top + 6}px` : 'auto'
    s.left = `${Math.max(8, r.left + width + 8 > innerWidth ? r.right - width : r.left)}px`
    s.width = `${width}px`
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

function Choices<R>({ rows, filters, picks, onChange, noun = 'row', onDone }: Props<R> & { onDone: () => void }) {
  const [at, setAt] = useState(filters[0].id)
  const f = filters.find((x) => x.id === at) ?? filters[0]
  const set = (v: string[]) => onChange({ ...picks, [f.id]: v })
  const left = filterRows(rows, filters, picks).length
  return (
    <div className="filter-list">
      <header><b>{filters.length > 1 ? 'Filters' : f.label}</b><span aria-live="polite">{left === rows.length ? '' : `${fmt(left)} of `}{fmt(rows.length)} {noun}{rows.length === 1 ? '' : 's'}</span></header>
      <div className={filters.length > 1 ? 'filter-body many' : 'filter-body'}>
        {filters.length > 1 && <div className="filter-names" role="group" aria-label="Filter by">{filters.map((x) => (
          <button key={x.id} type="button" aria-pressed={x === f} onClick={() => setAt(x.id)}><span>{x.label}</span>{inUse(x, picks) && <em>{x.range ? 1 : picks[x.id].length}</em>}</button>
        ))}</div>}
        {f.range ? <Range key={f.id} label={f.label} unit={f.unit} values={rows.map(f.range).filter((v) => v !== null)} value={picks[f.id] ?? ['', '']} onChange={set} />
          : <FilterTicks key={f.id} label={f.label} options={optionsOf(rows, filters, picks, f)} value={picks[f.id] ?? []} onChange={set} />}
      </div>
      <footer>
        {filters.some((x) => inUse(x, picks)) && <button type="button" onClick={() => onChange({})}>Clear all</button>}
        <Button variant="primary" onClick={onDone}>Done</Button>
      </footer>
    </div>
  )
}

/** Values to tick, with a search when there are many. */
export function FilterTicks({ label, options, value, onChange }: { label: string; options: ReturnType<typeof optionsOf>; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase(), shown = options.filter((o) => o.label.toLowerCase().includes(needle)), names = shown.map((o) => o.value)
  const picked = names.filter((v) => value.includes(v)).length, every = picked === names.length, long = options.length > SEARCH_FROM || !!q
  return (
    <div className="filter-ticks">
      {long && <SearchField value={q} onChange={setQ} label={`Search ${label}`} />}
      <ul className={long ? 'long' : undefined}>
        {shown.length > 1 && <li className="every"><label className="all">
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
