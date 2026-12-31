import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight, Building2, Check, Clock3, Droplets, Factory, FileText, Gavel, History, Link2, ListFilter, Lock, MapPin, Search, SearchX, ShoppingCart, Upload, Users, Waves, X, type LucideIcon } from 'lucide-react'
import { docsFor, KINDS, loadFull } from '../data/search.ts'
import { fmt } from '../lib/format.ts'
import { MAX } from '../lib/security.ts'
import { useAccount, usePhone } from '../lib/hooks.ts'
import { buildIndex, completion, explain, marks, NUMS, search, type Doc, type Index, type NumKey, type Plan } from '../lib/search.ts'
import type { Target } from '../lib/target.ts'
import { linksOf, PAGES_IN_ORDER, SECTIONS } from '../nav.ts'
import { Badge, Button, IconButton } from './controls.tsx'
import { Dialog } from './Dialog.tsx'

const ICONS: Record<string, LucideIcon> = { page: FileText, state: MapPin, plant: Factory, reservoir: Waves, hydro: Droplets, trader: Users, utility: Building2, seller: Upload, buyer: ShoppingCart, auction: Gavel, deal: Link2, block: Clock3 }
const PAGE_ICONS = new Map(PAGES_IN_ORDER.flatMap((s) => [[`#/${s.id}`, s.icon] as const, ...linksOf(s).map((v) => [v.path, v.icon] as const)]))
const EXAMPLES = {
  1: ['critical coal plants', 'top 5 demand states', 'reservoirs below normal', 'IEX auctions'],
  2: ['critical coal plants', 'coal plants above 2000 MW', 'cheapest traders', 'top 10 buyers in Gujarat', '6:30 pm price', 'auctions platform:IEX price<6'],
}
/** Records of each type while all types are shown, and when one is picked. */
const FEW = 5, MANY = 100

const RECENT = 'searches', KEPT = 6
const recents = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, KEPT) : []
  } catch { return [] }
}

const Marked = ({ text, plan }: { text: string; plan: Plan }) => marks(text, plan).map(([part, on], i) => (on ? <mark key={i}>{part}</mark> : part))
/** Two figures: the ones the search is about, then the record's own. */
const figuresOf = (d: Doc, plan: Plan) => {
  const asked = [...plan.ranges.map((r) => r.key), plan.sort?.key].filter((k) => k !== undefined)
  return [...new Set([...asked, ...(Object.keys(d.nums ?? {}) as NumKey[])])].filter((k) => d.nums?.[k] != null).slice(0, 2)
}

/** Large energies need no decimals. */
const figure = (v: number, key: NumKey) => fmt(v, key === 'mu' && v >= 100 ? 0 : NUMS[key].digits)
/** What a figure is called for one type of record, where that is not the same for all. */
const NAMES: Record<string, Partial<Record<NumKey, string>>> = {
  state: { mw: 'Peak demand', mu: 'Energy met', change: 'Change in demand' }, plant: { mw: 'Capacity', days: 'Coal stock', pct: 'Of normative stock' }, reservoir: { pct: 'Filled' }, hydro: { mw: 'Capacity', mu: 'Generation' }, trader: { mu: 'Volume', price: 'Sale price', share: 'Market share' },
  utility: { mu: 'Volume bought' }, seller: { mu: 'Energy sold', mw: 'Highest block' }, buyer: { mu: 'Energy bought', mw: 'Highest block' }, auction: { mw: 'Required', price: 'Lowest price' }, deal: { mw: 'Allocated' }, block: { dam: 'DAM forecast', rtm: 'RTM forecast' },
}
/** A figure among all records of its type. Ranks make no sense for a change, which can be negative. */
const standing = (index: Index, d: Doc, key: NumKey) => {
  const all = index.entries.flatMap((e) => (e.doc.kind === d.kind && e.doc.nums?.[key] != null ? [e.doc.nums[key]] : [])), v = d.nums![key]!
  return key === 'change' || all.length < 2 ? null : { place: all.filter((x) => x > v).length + 1, of: all.length, max: Math.max(...all) }
}
/** The chosen result, beside the list: its figures and how they compare. */
function View({ doc: d, index, kind, icon: Icon, locked, onOpen }: { doc: Doc; index: Index; kind: string; icon: LucideIcon; locked: boolean; onOpen: () => void }) {
  const section = SECTIONS.find((s) => s.id === d.path.split('/')[1])!
  const figures = (Object.keys(d.nums ?? {}) as NumKey[]).filter((k) => d.nums![k] != null && !(d.kind === 'block' && k === 'price')).slice(0, 4)
  const points = d.kind === 'page' ? section.enterprise ?? section.deeper ?? [] : []
  const tags = d.note?.split(' · ').filter((t) => t !== d.facets?.status) ?? []
  return (
    <aside className="finder-view" data-kind={d.kind} aria-label="Preview">
      <i aria-hidden><Icon size={22} /></i>
      <small>{kind.replace(/ies$/, 'y').replace(/s$/, '')}</small><h3>{d.title}</h3>
      <ul className="finder-tags">{d.facets?.status && <li><Badge>{d.facets.status}</Badge></li>}{tags.map((t) => <li key={t}>{t}</li>)}</ul>
      {points.length > 0 && <ul className="finder-points">{points.map((t) => <li key={t}><Check size={14} strokeWidth={2.5} aria-hidden />{t}</li>)}</ul>}
      {figures.length > 0 && <dl>{figures.map((k) => {
        const v = d.nums![k]!, at = standing(index, d, k), unit = NUMS[k].unit.replace(/ (share|change|margin)$/, '')
        return <div key={k}><dt>{NAMES[d.kind]?.[k] ?? NUMS[k].label}</dt><dd><b>{k === 'change' && v > 0 ? '+' : ''}{figure(v, k)}</b> {k === 'dam' || k === 'rtm' ? '₹/kWh' : unit}</dd>{at && <><meter value={Math.max(0, v)} max={at.max} aria-hidden /><small>No. {fmt(at.place)} of {fmt(at.of)}, highest first</small></>}</div>
      })}</dl>}
      {locked && <ul className="finder-points"><li><Lock size={14} aria-hidden />Figures and details are Premium.</li></ul>}
      <div className="finder-open"><Button variant="primary" onClick={onOpen}>{locked ? 'See what Premium adds' : 'Open'}<ArrowRight size={15} aria-hidden /></Button></div>
    </aside>
  )
}

/** Search over pages and records. It works by fixed rules, in the browser: see lib/search.ts. */
export default function SearchPalette({ onClose, onGo }: { onClose: () => void; onGo: (path: string, target?: Target) => void }) {
  const { level } = useAccount()
  const phone = usePhone()
  const input = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const [scope, setScope] = useState('all')
  const [recent, setRecent] = useState(recents)
  const [full, setFull] = useState<Doc[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => { if (level === 2) loadFull().then(setFull, () => setFailed(true)) }, [level])
  const index = useMemo(() => buildIndex(docsFor(level, full), KINDS), [level, full])
  const typed = q.trim() !== ''
  const found = useMemo(() => search(index, typed ? q : 'type:page'), [index, q, typed])
  const { plan, fixes, loose } = found
  const few = !typed || scope !== 'all' ? MANY : Math.min(plan.top ?? FEW, 20)
  const groups = (typed ? found.groups : [{ kind: KINDS[0], docs: found.groups[0].docs.filter((d) => d.path.split('/').length === 2) }]).filter((g) => scope === 'all' || g.kind.id === scope).map((g) => ({ ...g, shown: g.docs.slice(0, few) }))
  const hits = groups.flatMap((g) => g.shown)
  const at = Math.min(i, hits.length - 1)
  const rules = typed ? explain(plan) : []
  const rest = completion(index, q)

  const type = (v: string) => { setQ(v); setI(0); setScope('all') }
  const fill = (v: string) => { type(v); input.current?.focus() }
  const pick = (id: string) => { setScope(id); setI(0) }
  const go = (d: Doc) => {
    if (typed) localStorage.setItem(RECENT, JSON.stringify([q.trim(), ...recents().filter((r) => r !== q.trim())].slice(0, KEPT)))
    onGo(d.path, d.target && { path: d.path, ...d.target })
  }
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && hits[at]) { e.preventDefault(); go(hits[at]) }
    if (e.key === 'Tab' && !e.shiftKey && rest && e.currentTarget.selectionStart === q.length) { e.preventDefault(); type(`${q}${rest} `) }
    // The start screen has two columns, so Up and Down move by a row.
    const step = (typed ? { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 } : { ArrowDown: 2, ArrowUp: -2, ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key]
    if (step && hits.length) {
      e.preventDefault()
      const next = Math.abs(step) < 5 ? (at + step + hits.length) % hits.length : Math.max(0, Math.min(hits.length - 1, at + step))
      setI(next)
      document.getElementById(`hit${next}`)?.scrollIntoView({ block: 'nearest' })
    }
  }
  const iconOf = (d: Doc) => PAGE_ICONS.get(d.kind === 'page' ? d.path : '') ?? ICONS[d.kind]
  let n = -1
  const option = (d: Doc) => {
    const k = ++n, Icon = iconOf(d)
    return (
      <li key={`${d.kind}${k}`} id={`hit${k}`} role="option" aria-selected={k === at} data-kind={d.kind} onClick={() => go(d)} onPointerMove={() => k !== at && setI(k)}>
        <i aria-hidden><Icon size={17} /></i>
        <span><b><Marked text={d.title} plan={plan} /></b>{d.note && <em><Marked text={d.note} plan={plan} /></em>}</span>
        {typed && <small>{figuresOf(d, plan).slice(0, 1).map((key) => <span key={key}><b>{figure(d.nums![key]!, key)}</b> {NUMS[key].unit}</span>)}{d.locked && level === 1 && <Lock size={13} aria-label="Premium" />}</small>}
      </li>
    )
  }
  const list = (
    <ul id="hits" role="listbox" aria-label="Results" className="hits">
      {typed ? groups.map((g) => [
        <li key={g.kind.id} role="presentation" className="hits-label">{g.kind.label}{g.docs.length > g.shown.length && (scope === 'all' ? <button type="button" onClick={() => pick(g.kind.id)}>Show {g.docs.length > MANY ? `first ${MANY}` : 'all'} of {fmt(g.docs.length)}</button> : <span>First {MANY} of {fmt(g.docs.length)}</span>)}</li>,
        ...g.shown.map(option),
      ]) : hits.map(option)}
      {!hits.length && <li className="empty"><SearchX size={34} strokeWidth={1.5} aria-hidden /><b>No results</b>Try fewer words, or a wider filter.</li>}
    </ul>
  )
  const chips = (rows: string[], Icon: LucideIcon) => <div className="finder-chips">{rows.map((r) => <button key={r} type="button" onClick={() => fill(r)}><Icon size={14} aria-hidden />{r}</button>)}</div>
  return (
    <Dialog bare title="Search" onClose={onClose}>
      <div className="finder">
        <div className="palette-input">
          <Search size={21} aria-hidden />
          <div>
            <input ref={input} autoFocus maxLength={MAX.search} value={q} placeholder={phone ? 'Search anything' : 'Search pages, plants, states, traders, auctions'} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => type(e.target.value)} onKeyDown={keys} role="combobox" aria-expanded aria-controls="hits" aria-autocomplete="list" aria-activedescendant={hits[at] ? `hit${at}` : undefined} aria-label="Search" />
            {rest && <span className="ghost" aria-hidden>{q}<i>{rest}</i></span>}
          </div>
          {q && <IconButton label="Clear" icon={X} onClick={() => fill('')} />}
        </div>
        {!typed ? (
          <div className="finder-start">
            {recent.length > 0 && <><h3>Recent<button type="button" onClick={() => { localStorage.removeItem(RECENT); setRecent([]) }}>Clear</button></h3>{chips(recent, History)}</>}
            <h3>Try a search</h3>{chips(EXAMPLES[level], Search)}
            <h3>Go to</h3>{list}
          </div>
        ) : (
          <>
            {(rules.length > 0 || fixes.length > 0 || loose || failed) && (
              <div className="finder-rules">
                {rules.length > 0 && <ListFilter size={14} aria-hidden />}{rules.map((r) => <span key={r}>{r}</span>)}
                {fixes.length > 0 && <p>Showing results for {fixes.map(([from, to], k) => <span key={from}>{k > 0 && ', '}<b>{to}</b> instead of {from}</span>)}</p>}
                {loose && <p>Nothing has every word. These have most of them.</p>}
                {failed && <p>Sellers, buyers, utilities and deals could not be loaded.</p>}
              </div>
            )}
            {level === 1 && (plan.ranges.length > 0 || plan.sort) && <div className="finder-rules"><p>Filters by figure cover states only. Premium adds plants, traders, auctions and prices. <button type="button" onClick={() => onGo('#/unlock/atlas')}>Unlock Premium</button></p></div>}
            {found.groups.length > 1 ? <div className="scopes" role="group" aria-label="Filter by type">{[{ id: 'all', label: 'All', count: found.total }, ...found.groups.map((g) => ({ ...g.kind, count: g.docs.length }))].map((s) => <button key={s.id} type="button" aria-pressed={s.id === scope} onClick={() => pick(s.id)}>{s.label}<small>{fmt(s.count)}</small></button>)}</div> : <div className="finder-gap" />}
            <div className="finder-body">
              {list}
              {!phone && hits[at] && <View key={`${q}${at}`} doc={hits[at]} index={index} kind={KINDS.find((k) => k.id === hits[at].kind)!.label} icon={iconOf(hits[at])} locked={!!hits[at].locked && level === 1} onOpen={() => go(hits[at])} />}
            </div>
          </>
        )}
        <footer><span role="status">{typed ? `${fmt(found.total)} ${found.total === 1 ? 'result' : 'results'}` : ''}</span>{rest && <span><kbd>Tab</kbd>Complete</span>}<span><kbd>↑</kbd><kbd>↓</kbd>Move</span><span><kbd>Enter</kbd>Open</span><span><kbd>Esc</kbd>Close</span></footer>
      </div>
    </Dialog>
  )
}
