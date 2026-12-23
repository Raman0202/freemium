import { Fragment, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown, Search, type LucideIcon } from 'lucide-react'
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
  Consent: 'info', Grant: 'info',
}
/** Every status word maps to one colour here; unknown words are grey. */
export const toneOf = (status: string): Tone => STATUS_TONE[status] ?? 'secondary'
export const Badge = ({ children, tone }: { children: string; tone?: Tone }) => <span className={`badge badge-${tone ?? toneOf(children)}`}>{children}</span>

export type Option<T extends string> = { value: T; label: string; icon?: LucideIcon; group?: string }
/** Segmented toggle with a sliding pill. `variant="bar"` is the full-width top bar. */
export function Segmented<T extends string>({ options, value, onChange, label, variant = 'track' }: { options: Option<T>[]; value: T; onChange: (v: T) => void; label: string; variant?: 'track' | 'bar' }) {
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
    <div ref={track} className={`seg seg-${variant}`} role={nav ? 'navigation' : 'group'} aria-label={label}>
      <span className="seg-pill" style={{ transform: `translateX(${pill.x}px)`, width: pill.w }} aria-hidden />
      {options.map(({ value: v, label: l, icon: Icon, group }) => {
        const on = v === value
        return (
          <Fragment key={v}>
            {group && <span className="seg-group" data-group={group}>{group}</span>}
            <button type="button" data-on={on || undefined} {...(nav ? { 'aria-current': on ? 'page' : undefined } : { 'aria-pressed': on })} onClick={() => onChange(v)}>
              {Icon && <Icon size={14} aria-hidden />}<span>{l}</span>
            </button>
          </Fragment>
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
  const place = () => {
    const r = btn.current!.getBoundingClientRect()
    const s = pop.current!.style
    s.top = `${r.bottom + 4}px`
    s.left = `${Math.max(8, Math.min(r.left, innerWidth - 208))}px`
    s.maxHeight = `${innerHeight - r.bottom - 16}px`
  }
  const keys = (e: KeyboardEvent) => {
    const items = [...pop.current!.querySelectorAll<HTMLElement>('button')]
    const i = items.indexOf(document.activeElement as HTMLElement)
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
      <div ref={pop} id={id} popover="auto" className="menu" role="listbox" aria-label={label} onKeyDown={keys}
        onBeforeToggle={place} onToggle={(e) => { if (e.newState === 'open') pop.current!.querySelector<HTMLElement>('[aria-selected=true]')?.focus() }}>
        {options.map((o) => (
          <button key={o.value} type="button" role="option" aria-selected={o.value === value} onClick={() => { onChange(o.value); pop.current!.hidePopover() }}>
            {o.label}{o.value === value && <Check size={14} aria-hidden />}
          </button>
        ))}
      </div>
    </>
  )
}

export function SearchField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <label className="search"><Search size={14} aria-hidden /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Search" aria-label={label} /></label>
}

/** Number input with inline validation; only valid values reach the caller. */
export function NumberField({ label, unit, value, min, max, step = 1, onChange }: { label: string; unit: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const id = useId()
  const [text, setText] = useState(String(value))
  const [error, setError] = useState('')
  const check = (t: string) => {
    setText(t)
    const n = Number(t)
    const off = Math.abs(n / step - Math.round(n / step)) > 1e-9
    const bad = t.trim() === '' || !(n >= min && n <= max) ? `Enter ${min} to ${max}` : off ? `Use steps of ${step}` : ''
    setError(bad)
    if (!bad) onChange(n)
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label} <span>({unit})</span></label>
      <input id={id} type="text" inputMode="decimal" value={text} onChange={(e) => check(e.target.value)} aria-invalid={!!error} aria-describedby={`${id}e`} />
      <p id={`${id}e`} className="field-error" role="status">{error}</p>
    </div>
  )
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
