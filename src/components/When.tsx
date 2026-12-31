import { createContext, useContext, useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock3, Info, Moon, Sun, Sunrise, Sunset, type LucideIcon } from 'lucide-react'
import { allBut, fits, spanHours, spanOf, type Mode } from '../lib/blocks.ts'
import { blockTime, fmt } from '../lib/format.ts'
import { usePhone } from '../lib/hooks.ts'
import { Dialog, InBarEnd } from './Dialog.tsx'

/** What a page is narrowed to. No date is all of them. */
export type When = {
  date: string
  /** For figures of single blocks: the blocks to use, never none. Null is the whole day. */
  blocks: number[] | null
  /** The choice of blocks in words, such as "06:00–10:00" or "overlapping 06:00–10:00". Empty without one. */
  name: string
  /** For rows with hours of their own: whether they match the choice. */
  fits: (hours: string | null | undefined) => boolean
}
const ALL: When = { date: '', blocks: null, name: '', fits: () => true }
const WhenContext = createContext<When>(ALL)
export const useWhen = () => useContext(WhenContext)

export type Span = { from: number; to: number }
/** The parts of the day, in the hours the market pages use. */
const PARTS: [name: string, Icon: LucideIcon, from: number, to: number, short?: string][] = [['Morning', Sunrise, 24, 39], ['Solar', Sun, 40, 71], ['Evening', Sunset, 72, 87], ['Night', Moon, 88, 23], ['Round the clock', Clock3, 0, 95, 'RTC']]
/** `rows` and `blocks` say what the match does on a page of rows with hours, and on one with a figure for each block. */
const MODES: { id: Mode; label: string; word: string; rows: string; blocks?: string }[] = [
  { id: 'include', label: 'Including', word: 'covering', rows: 'Runs through all of', blocks: 'Only the blocks in' },
  { id: 'exclude', label: 'Excluding', word: 'outside', rows: 'Does not run at any time in', blocks: 'Every block except' },
  { id: 'overlap', label: 'Overlapping', word: 'overlapping', rows: 'Runs for at least part of' },
  { id: 'within', label: 'Subset', word: 'within', rows: 'Starts and ends within' },
  { id: 'exact', label: 'Exactly', word: 'exactly', rows: 'Runs only and fully in' },
]

/** A button that opens a panel: a popover, or a sheet on phones. */
export function Picker({ label, text, icon: Icon, on, children }: { label: string; text: string; icon: LucideIcon; /** A choice is in use. */ on: boolean; children: (close: () => void) => ReactNode }) {
  const phone = usePhone(), id = useId()
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  if (phone) return <>
    <button type="button" className="m-pick" aria-haspopup="dialog" onClick={() => setOpen(true)}><span><small>{label}</small><b>{text}</b></span><ChevronDown size={18} aria-hidden /></button>
    {open && <Dialog title={label} onClose={() => setOpen(false)}><div className="when-sheet">{children(() => history.back())}</div></Dialog>}
  </>
  const place = () => {
    const r = btn.current!.getBoundingClientRect(), s = pop.current!.style
    s.top = `${r.bottom + 6}px`
    const left = r.left < innerWidth / 2 // in line with the side of the button that leaves more room
    s.left = left ? `${r.left}px` : 'auto'
    s.right = left ? 'auto' : `${Math.max(8, innerWidth - r.right)}px`
    s.maxHeight = `${innerHeight - r.bottom - 16}px`
  }
  return <>
    <button ref={btn} type="button" className="when-btn" data-on={on || undefined} popoverTarget={id} aria-haspopup="dialog" aria-label={`${label}: ${text}`}><Icon size={14} aria-hidden /><span>{text}</span><ChevronDown size={14} aria-hidden /></button>
    <div ref={pop} id={id} popover="auto" className="when-pop" role="dialog" aria-label={label} onBeforeToggle={place} onToggle={(e) => setOpen(e.newState === 'open')}>{open && children(() => pop.current!.hidePopover())}</div>
  </>
}

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)
const inWords = (date: string, options: Intl.DateTimeFormatOptions) => new Date(date).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
/** One month of days at a time, or one year of months where the dates are months. Only those with figures can be picked. */
function Calendar({ dates, value, period, onPick }: { dates: string[]; value: string; period: string; onPick: (date: string) => void }) {
  const monthly = dates[0].length === 7, cut = monthly ? 4 : 7
  const pages = useMemo(() => [...new Set(dates.map((d) => d.slice(0, cut)))].sort(), [dates, cut])
  const [at, setAt] = useState(() => Math.max(0, pages.indexOf((value || dates.toSorted().at(-1)!).slice(0, cut))))
  const [y, m = 1] = pages[at].split('-').map(Number), lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return (
    <div className="when-cal">
      <header>
        <button type="button" aria-label={monthly ? 'Earlier year' : 'Earlier month'} disabled={!at} onClick={() => setAt(at - 1)}><ChevronLeft size={16} aria-hidden /></button>
        <b aria-live="polite">{monthly ? y : inWords(pages[at], { month: 'long', year: 'numeric' })}</b>
        <button type="button" aria-label={monthly ? 'Later year' : 'Later month'} disabled={at === pages.length - 1} onClick={() => setAt(at + 1)}><ChevronRight size={16} aria-hidden /></button>
      </header>
      {monthly ? <div className="when-days when-months">{Array.from({ length: 12 }, (_, i) => {
        const month = iso(y, i, 1).slice(0, 7)
        return <button key={month} type="button" disabled={!dates.includes(month)} aria-pressed={month === value} aria-label={inWords(month, { month: 'long', year: 'numeric' })} onClick={() => onPick(month)}>{inWords(month, { month: 'short' })}</button>
      })}</div> : <div className="when-days">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <small key={d} aria-hidden>{d}</small>)}
        {Array.from({ length: count }, (_, i) => {
          const date = iso(y, m - 1, i + 1)
          return <button key={date} type="button" style={i ? undefined : { gridColumnStart: lead + 1 }} disabled={!dates.includes(date)} aria-pressed={date === value} aria-label={inWords(date, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => onPick(date)}>{i + 1}</button>
        })}
      </div>}
      <button type="button" className="when-all" aria-pressed={!value} onClick={() => onPick('')}>{monthly ? 'All months' : 'All dates'}<small>{period}</small></button>
    </div>
  )
}

/** The start and end, parts of the day, a ruler of the 96 blocks and, once there is a choice, how to match it. */
function BlockPanel({ span, mode, rows, onSpan, onMode, onClear, close }: { span: Span | null; mode: Mode; /** The page has rows with hours of their own. */ rows?: boolean; onSpan: (s: Span) => void; onMode: (m: Mode) => void; onClear: () => void; close: () => void }) {
  const first = useRef<Span | null>(null), dragged = useRef<Span | null>(null) // the block or hour that a second click, or a drag, makes a range with
  const [over, setOver] = useState<Span | null>(null) // under the pointer
  const picked = new Set(span ? spanOf(span.from, span.to) : []), size = span ? picked.size : 96
  const range = (a: Span, b: Span) => onSpan({ from: Math.min(a.from, b.from), to: Math.max(a.to, b.to) })
  const same = (a: Span | null, b: Span | null) => a?.from === b?.from && a?.to === b?.to
  /** The block under the pointer, or the whole hour on its label. Looked up by place, since a touch keeps its first element. */
  const spotAt = (e: PointerEvent): Span | null => {
    const { b, h } = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset ?? {}
    return b ? { from: +b, to: +b } : h ? { from: +h * 4, to: +h * 4 + 3 } : null
  }
  const down = (e: PointerEvent) => {
    const at = spotAt(e)
    if (!at) return
    if (first.current && !same(first.current, at)) { range(first.current, at); first.current = dragged.current = null; return }
    onSpan(at)
    first.current = dragged.current = at
  }
  const move = (e: PointerEvent) => {
    const at = spotAt(e)
    if (!same(at, over)) setOver(at)
    if (!at || !(e.buttons & 1) || !dragged.current || (first.current && same(at, dragged.current))) return
    first.current = null
    range(dragged.current, at)
  }
  const drop = () => { dragged.current = null }
  const set = (s: Span) => { first.current = null; onSpan(s) }
  const now = MODES.find((x) => x.id === mode)!
  return (
    <div className="when-blocks">
      <div className="when-span">
        <label><small>From</small><span><select value={span?.from ?? 0} onChange={(e) => set({ from: +e.target.value, to: span?.to ?? 95 })}>{Array.from({ length: 96 }, (_, b) => <option key={b} value={b}>{blockTime(b)}</option>)}</select><ChevronDown size={14} aria-hidden /></span></label>
        <p aria-live="polite"><b>{fmt(size / 4, size % 4 ? 2 : 0)} h</b><i aria-hidden /><small>{!span ? 'All 96 blocks' : size === 1 ? `Block ${span.from + 1}` : `Blocks ${span.from + 1}–${span.to + 1}`}</small></p>
        <label><small>To</small><span><select value={span?.to ?? 95} onChange={(e) => set({ from: span?.from ?? 0, to: +e.target.value })}>{Array.from({ length: 96 }, (_, b) => <option key={b} value={b}>{b === 95 ? '24:00' : blockTime(b + 1)}</option>)}</select><ChevronDown size={14} aria-hidden /></span></label>
      </div>
      <div role="group" aria-label="Time of day" className="when-parts">{PARTS.map(([name, Icon, from, to, short]) => (
        <button key={name} type="button" title={short && name} aria-label={`${name}, ${spanHours(from, to)}`} aria-pressed={span?.from === from && span.to === to} onClick={() => set({ from, to })}><Icon size={18} strokeWidth={1.75} aria-hidden />{short ?? name}<small>{spanHours(from, to)}</small></button>
      ))}</div>
      {/* For the pointer: a ruler of 24 hours, four blocks each. The two lists of times above do the same from the keyboard. */}
      <div className="when-pick" aria-hidden>
        <p>{over ? <><b>{over.from === over.to ? `Block ${over.from + 1}` : `Blocks ${over.from + 1}–${over.to + 1}`}</b>{spanHours(over.from, over.to)}</> : 'Drag over the blocks, or click an hour'}</p>
        <div className="when-ruler" data-out={(!!span && mode === 'exclude') || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onPointerLeave={() => setOver(null)}>
          {Array.from({ length: 24 }, (_, h) => <div key={h}><small data-h={h}>{blockTime(h * 4)}</small><span>{Array.from({ length: 4 }, (_, q) => { const b = h * 4 + q; return <i key={b} data-b={b} data-on={picked.has(b) || undefined} data-end={(span && (b === span.from || b === span.to)) || undefined} /> })}</span></div>)}
        </div>
      </div>
      {/* Before there is a choice it is hidden, or dim on phones: their sheet grows upwards, which would move the ruler under the finger */}
      <div className="when-match" inert={!span}>
        <div className="when-modes" role="group" aria-label="Match">{MODES.filter((x) => rows || x.blocks).map((x) => {
          const off = !rows && x.id === 'exclude' && size === 96 ? 'No block would be left' : undefined
          return <button key={x.id} type="button" aria-pressed={mode === x.id} disabled={!!off} title={off} onClick={() => onMode(x.id)}>{x.label}</button>
        })}</div>
        {/* The picture: the hours picked as a band, and a row that matches as a bar */}
        <p>{rows && <i data-mode={mode} aria-hidden />}<span>{rows ? now.rows : now.blocks} <b>{span ? spanHours(span.from, span.to) : 'the time you pick'}</b></span></p>
      </div>
      <footer>
        {span ? <button type="button" onClick={() => { first.current = null; onClear() }}>Clear</button> : <span />}
        <button type="button" className="btn btn-primary" onClick={close}>Done</button>
      </footer>
    </div>
  )
}

const PART_OF = (span: Span) => PARTS.find(([, , from, to]) => from === span.from && to === span.to)?.[0]
/** The time block button on its own, for rows with hours. `start` is how a choice is matched until another way is picked. */
export function BlockPicker({ span, mode, start, onChange }: { span: Span | null; mode: Mode; start: Mode; onChange: (span: Span | null, mode: Mode) => void }) {
  const part = span && PART_OF(span)
  return (
    <Picker label="Time block" icon={Clock3} on={!!span} text={!span ? 'All time blocks' : `${MODES.find((x) => x.id === mode)!.label} ${part ? `${part}, ` : ''}${spanHours(span.from, span.to)}`}>{(close) => (
      <BlockPanel span={span} mode={mode} rows onSpan={(s) => onChange(s, mode)} onMode={(m) => onChange(span, m)} onClear={() => onChange(null, start)} close={close} />
    )}</Picker>
  )
}

/** `period` is what the date button reads while no date is picked. The notes say what a choice cannot change on the page, and show while it is in use. */
export type Choices = { period: string; what?: string; /** As 2026-12-30, or as 2026-12 for months. Without any, the page has a picker of its own. */ dates: string[]; /** 'rows' have hours of their own to match; 'figures' have one value for each block. */ blocks: 'rows' | 'figures'; dateNote?: string; blockNote?: string; /** While both are in use. */ bothNote?: string }
/** A page with its date and time block pickers, at the right end of the second bar. */
export function Narrow({ period, what = 'Date', dates, blocks, dateNote, blockNote, bothNote, children }: Choices & { children: ReactNode }) {
  const phone = usePhone()
  const [date, setDate] = useState(''), [span, setSpan] = useState<Span | null>(null), [picked, setMode] = useState<Mode>('include')
  const rows = blocks === 'rows', whole = !!span && spanOf(span.from, span.to).length === 96
  const mode = !rows && whole ? 'include' : picked // a page of figures always has a block left
  const when = useMemo((): When => {
    const base = { ...ALL, date }
    if (!span) return base
    const chosen = spanOf(span.from, span.to), hours = spanHours(span.from, span.to)
    return { ...base, blocks: mode === 'exclude' ? allBut(chosen) : chosen, name: rows ? `${MODES.find((x) => x.id === mode)!.word} ${hours}` : mode === 'exclude' ? `all but ${hours}` : hours, fits: (h) => fits(h, chosen, mode) }
  }, [date, span, mode, rows])
  const part = span && PART_OF(span)
  const text = !span ? 'All time blocks' : `${mode === 'include' ? '' : `${MODES.find((x) => x.id === mode)!.label} `}${part ? `${part}, ` : ''}${spanHours(span.from, span.to)}`
  const years = new Set(dates.map((d) => d.slice(0, 4))).size > 1
  const pickers = <>
    {dates.length > 0 && <Picker label={what} icon={CalendarDays} on={!!date} text={date ? inWords(date, { day: date.length === 7 ? undefined : 'numeric', month: 'short', year: years ? 'numeric' : undefined }) : period}>{(close) => <Calendar dates={dates} value={date} period={period} onPick={(d) => { setDate(d); close() }} />}</Picker>}
    <Picker label="Time block" icon={Clock3} on={!!span} text={text}>{(close) => <BlockPanel span={span} mode={mode} rows={rows} onSpan={setSpan} onMode={setMode} onClear={() => { setSpan(null); setMode('include') }} close={close} />}</Picker>
  </>
  const notes = [date && dateNote, span && blockNote, date && span && bothNote].filter(Boolean)
  return (
    <WhenContext value={when}>
      {phone ? <div className="filters">{pickers}</div> : <InBarEnd><div className="pages-when">{pickers}</div></InBarEnd>}
      {notes.length > 0 && <p className="when-note" role="status"><Info size={14} aria-hidden />{notes.join(' ')}</p>}
      {children}
    </WhenContext>
  )
}
