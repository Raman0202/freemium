import { useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { ChartSpline, Check, ChevronDown, Search, Table2, type LucideIcon } from 'lucide-react'
import { usePhone } from '../lib/hooks.ts'
import { PickSheet } from '../mobile/kit.tsx'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'soft' | 'ghost'; icon?: LucideIcon }
export function Button({ variant = 'outline', icon: Icon, children, className = '', ...rest }: ButtonProps) {
  return <button type="button" className={`btn btn-${variant} ${className}`} {...rest}>{Icon && <Icon size={14} aria-hidden />}{children}</button>
}

export function IconButton({ label, icon: Icon, children, className = '', ...rest }: Omit<ButtonProps, 'variant'> & { label: string; icon: LucideIcon }) {
  return <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}><Icon size={16} aria-hidden />{children}</button>
}

export type Tone = 'soft' | 'secondary' | 'success' | 'destructive' | 'warning' | 'info'
const STATUS_TONE: Record<string, Tone> = {
  Critical: 'destructive', Mismatch: 'destructive', Failed: 'destructive', Denied: 'destructive', Revoked: 'destructive',
  'Below norm': 'warning', 'Under construction': 'soft', Active: 'soft',
  Adequate: 'success', Verified: 'success', Available: 'success', Approved: 'success', Operational: 'success', Published: 'success', Success: 'success', Open: 'success',
  Mapped: 'success', 'Semi mapped': 'soft', Ambiguous: 'warning', Unmapped: 'destructive', 'Mapping pending': 'info', New: 'success', 'No longer': 'destructive',
  Accepted: 'success', Rejected: 'destructive', 'Awaiting result': 'info',
  Consent: 'info', Grant: 'info',
}
/** Every status word maps to one colour here; unknown words are grey. */
export const toneOf = (status: string): Tone => STATUS_TONE[status] ?? 'secondary'
export const Badge = ({ children, tone }: { children: string; tone?: Tone }) => <span className={`badge badge-${tone ?? toneOf(children)}`}>{children}</span>

export type Option<T extends string> = { value: T; label: string; icon?: LucideIcon }
/** Segmented toggle with a sliding pill. `variant="bar"` is the full-width top bar. `variant="pages"` is the level under it: it looks like any toggle, but is navigation. */
type SegmentedProps<T extends string> = { options: Option<T>[]; value: T; onChange: (v: T) => void; label: string; variant?: 'track' | 'bar' | 'pages' }
/** On phones, five or more long names do not fit side by side: they become a button with a sheet, so none is cut off. */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const { options, value, onChange, label } = props, letters = options.reduce((n, o) => n + o.label.length, 0)
  return usePhone() && options.length > 4 && letters > 32 ? <PickSheet label={label} options={options} value={value} onChange={onChange} /> : <Track {...props} />
}
/** Toggles that only apply to some choices of the toggle after them. They slide in and out on its left, so that one stays in place; on phones they go under it. */
export const SubToggles = ({ open, children }: { open: boolean; children: ReactNode }) => <div className="sub-toggles" inert={!open}><div>{children}</div></div>
export type TableOrChart = 'table' | 'chart'
/** Switches a panel between its table, which comes first, and its chart. */
export const ViewToggle = ({ value, onChange }: { value: TableOrChart; onChange: (v: TableOrChart) => void }) => <Segmented label="View" value={value} onChange={onChange} options={[{ value: 'table', label: 'Table', icon: Table2 }, { value: 'chart', label: 'Chart', icon: ChartSpline }]} />
function Track<T extends string>({ options, value, onChange, label, variant = 'track' }: SegmentedProps<T>) {
  const track = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState({ x: 0, w: 0 })
  useLayoutEffect(() => {
    const el = track.current!
    const place = () => {
      const on = el.querySelector<HTMLElement>('[data-on]')
      setPill(on ? { x: on.offsetLeft, w: on.offsetWidth } : { x: 0, w: 0 }) // no pill when the page has no tab
    }
    place()
    const on = el.querySelector<HTMLElement>('[data-on]')
    if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2
    const ro = new ResizeObserver(place)
    ro.observe(el)
    for (const c of el.children) ro.observe(c)
    return () => ro.disconnect()
  }, [value, options.length])
  const nav = variant !== 'track'
  return (
    <div ref={track} className={`seg seg-${variant === 'pages' ? 'track seg-pages' : variant}`} role={nav ? 'navigation' : 'group'} aria-label={label}>
      <span className="seg-pill" style={{ transform: `translateX(${pill.x}px)`, width: pill.w }} aria-hidden />
      {options.map(({ value: v, label: l, icon: Icon }) => {
        const on = v === value
        return (
          <button key={v} type="button" data-on={on || undefined} {...(nav ? { 'aria-current': on ? 'page' : undefined } : { 'aria-pressed': on })} onClick={() => onChange(v)}>
            {Icon && <Icon size={14} aria-hidden />}<span>{l}</span>
          </button>
        )
      })}
    </div>
  )
}

type SelectProps<T extends string> = { options: Option<T>[]; value: T; onChange: (v: T) => void; label: string }
/** One choice from a list: a dropdown, or a bottom sheet on phones. */
export function Select<T extends string>(props: SelectProps<T>) {
  return usePhone() ? <PickSheet {...props} /> : <Dropdown {...props} />
}

/** Custom dropdown on the native popover (top layer, light dismiss, Esc). */
function Dropdown<T extends string>({ options, value, onChange, label }: SelectProps<T>) {
  const id = useId()
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  const long = options.length > 8, needle = q.trim().toLowerCase(), found = options.filter((o) => o.label.toLowerCase().includes(needle))
  const place = () => {
    const r = btn.current!.getBoundingClientRect()
    const s = pop.current!.style, width = Math.max(r.width, long ? 320 : 200)
    s.width = `${width}px`
    s.top = `${r.bottom + 6}px`
    s.left = `${Math.max(8, Math.min(r.left, innerWidth - width - 8))}px`
    s.maxHeight = `${Math.min(420, innerHeight - r.bottom - 16)}px`
  }
  const keys = (e: KeyboardEvent) => {
    const items = [...pop.current!.querySelectorAll<HTMLElement>('button')]
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (i < 0 && e.key === 'Enter') items[0]?.click()
    if (!items.length || (i < 0 && e.key !== 'ArrowDown')) return // typing in the search
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    items[Math.max(0, Math.min(items.length - 1, next))].focus()
  }
  return (
    <>
      <button ref={btn} type="button" className="select" popoverTarget={id} aria-haspopup="listbox" aria-label={label}>
        <span>{options.find((o) => o.value === value)?.label}</span><ChevronDown size={14} aria-hidden />
      </button>
      <div ref={pop} id={id} popover="auto" className="menu" onKeyDown={keys}
        onBeforeToggle={place} onToggle={(e) => { if (e.newState !== 'open') return setQ(''); const on = pop.current!.querySelector<HTMLElement>('[aria-selected=true]'); on?.scrollIntoView({ block: 'center' }); (pop.current!.querySelector('input') ?? on)?.focus() }}>
        {long && <div className="search"><Search size={14} aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${options.length}`} aria-label={`Search: ${label}`} /></div>}
        <div role="listbox" aria-label={label}>{found.map((o) => (
          <button key={o.value} type="button" role="option" aria-selected={o.value === value} onClick={() => { onChange(o.value); pop.current!.hidePopover() }}>
            <span>{o.label}</span>{o.value === value && <Check size={15} aria-hidden />}
          </button>
        ))}</div>
        {!found.length && <p>No match for “{q}”</p>}
      </div>
    </>
  )
}

export function SearchField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <label className="search"><Search size={14} aria-hidden /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Search" aria-label={label} /></label>
}

export type Kpi = { label: string; value: string; unit?: string; sub?: ReactNode; icon?: LucideIcon; tone?: 'good' | 'bad' | 'warning' }
/** A value with its bar, and a line at `mark` where there is one. The bar runs from `from` (or 0) to `pct`. All are 0-100. */
export const Meter = ({ pct, from = 0, mark, color, children }: { pct: number; from?: number; mark?: number; color?: string; children: ReactNode }) => (
  <div className="meter"><div aria-hidden><i style={{ marginLeft: `${from}%`, width: `${Math.min(pct, 100) - from}%`, background: color }} />{mark !== undefined && <em style={{ left: `${mark}%` }} />}</div><b>{children}</b></div>
)

export function KpiStrip({ items, twoRows }: { items: Kpi[]; /** Put each note under its value. */ twoRows?: boolean }) {
  return (
    <dl className={twoRows ? 'kpis two-rows' : 'kpis'} tabIndex={0} aria-label="Key figures">
      {items.map((k) => (
        <div key={k.label} className={k.icon ? 'kpi with-icon' : 'kpi'}>
          <dt>{k.icon && <i aria-hidden><k.icon size={18} /></i>}{k.label}</dt>
          <dd><b className={k.tone}>{k.value}</b>{k.unit && <span>{k.unit}</span>}{k.sub && <small>{k.sub}</small>}</dd>
        </div>
      ))}
    </dl>
  )
}
