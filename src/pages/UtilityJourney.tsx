import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, Building2, ChevronLeft, ChevronRight, Factory, Gavel, Handshake, IndianRupee, Info, Layers, Repeat, Workflow, Zap, type LucideIcon } from 'lucide-react'
import { BarList, Button, C, Chart, Dialog, Donut, InDialogHeader, KpiStrip, MonthRange, PageBody, Panel, PlatformTag, Segmented, Select, TablePanel, rangeName, type Kpi, type Range } from '../components/index.ts'
import { energyOf, type Trade } from '../data/market-details.ts'
import * as t from '../data/market-traders.ts'
import * as m from '../data/market.ts'
import { utilityPath, type Path } from '../data/utility-path.ts'
import type { Filter } from '../lib/filters.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { useMedia, usePhone } from '../lib/hooks.ts'
import { ACCESS_COLOR, ACCESS_SOURCE, day, DEAL_COLUMNS, DEAL_SOURCE, MarketTag, pct, useOpen, useWhen } from './MarketFull.tsx'
import { COLORS, energy, MANY, Months, NONE, ONE, openNext, PRODUCT_FILTERS, Stream, TRADER_SOURCE, type Band, type Stop } from './TraderJourney.tsx'
import '../utility.css'

type Utility = ReturnType<typeof utilityPath>
type Kind = 'party' | 'trader' | 'product'
type Pop = { kind: Kind | 'compare'; id: string }
/** The months of `company().months`, Apr 2022 to Aug 2026, as 2026-08. */
const MONTHS = Array.from({ length: 53 }, (_, i) => new Date(Date.UTC(2022, 3 + i)).toISOString().slice(0, 7)), YEAR: Range = { from: MONTHS.at(-12)!, to: MONTHS.at(-1)! }
const OPTIONS = { buyer: t.companies.filter((c) => c.side === 'buyer'), seller: t.companies.filter((c) => c.side === 'seller') }
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase())
const weighted = (rows: { volume: number; price?: number | null; margin: number | null }[], key: 'price' | 'margin') => { const known = rows.filter((r) => r[key] != null); return known.length ? sum(known.map((r) => r[key]! * r.volume)) / sum(known.map((r) => r.volume)) : null }
const COLOURS = [...C, '#8B6FC0', '#C2557A', '#D9A21B', '#7BA05B']

/** One column of a drawing for each key: the largest by name, then all the rest in one. */
function streamOf<R>(rows: R[], valueOf: (r: R) => number, columns: { label: string; color: string; most: number; rest: string; of: (r: R) => string | null; onOpen?: (id: string) => void }[]) {
  const total = sum(rows.map(valueOf))
  const placed = columns.map((c) => {
    const all = new Map<string, number>()
    for (const r of rows) { const id = c.of(r); if (id !== null) all.set(id, (all.get(id) ?? 0) + valueOf(r)) }
    const named = [...all].sort((a, b) => b[1] - a[1]).slice(0, c.most), names = new Set(named.map(([id]) => id)), rest = total - sum(named.map(([, v]) => v))
    return { ...c, at: (r: R) => { const id = c.of(r); return id !== null && names.has(id) ? id : c.rest }, stops: [...named.map(([name, value]): Stop => ({ name, value, onOpen: c.onOpen && (() => c.onOpen!(name)) })), ...(rest > total * 0.0001 ? [{ name: c.rest, value: rest, rest: true }] : [])] }
  })
  const bands = placed.slice(1).map((to, i): Band[] => {
    const from = placed[i], order = (list: Stop[], name: string) => list.findIndex((s) => s.name === name), all = new Map<string, Band>()
    for (const r of rows) { const a = from.at(r), b = to.at(r), key = `${a}|${b}`, band = all.get(key) ?? { from: a, to: b, value: 0 }; band.value += valueOf(r); all.set(key, band) }
    return [...all.values()].filter((b) => order(from.stops, b.from) >= 0 && order(to.stops, b.to) >= 0).sort((a, b) => order(from.stops, a.from) - order(from.stops, b.from) || order(to.stops, a.to) - order(to.stops, b.to))
  })
  return { columns: placed.map(({ label, color, stops }) => ({ label, color, stops })), bands }
}

/** One seller, buyer, trader or product of the utility, from the side: every path that goes through it. */
function PathSide({ u, kind, id, onOpen, onClose }: { u: Utility; kind: Kind; id: string; onOpen: (kind: Kind, id: string) => void; onClose: () => void }) {
  const open = useOpen(), end = u.side === 'buyer' ? 'seller' : 'buyer', paths = u.paths.filter((p) => p[kind] === id), volume = sum(paths.map((p) => p.volume)), used = kind === 'party' ? [] : u.used.filter((r) => r[kind] === id)
  const other = kind === 'party' ? t.parties[end].find((p) => p.name === id) : undefined, against = kind === 'product' ? u.price.find((r) => r.product === id) : undefined, price = weighted(used, 'price'), margin = weighted(kind === 'party' ? paths : used, 'margin')
  const kpis: Kpi[] = [
    { label: `Volume with ${u.name}`, value: energy(volume), unit: 'MU', sub: `${fmt(pct(volume, sum(u.paths.map((p) => p.volume))), 1)}%` },
    ...(price === null ? [] : [{ label: 'Average price', value: fmt(price, 2), unit: '₹/kWh', sub: against?.others != null ? `others ${fmt(against.others, 2)}` : undefined }]), ...(margin === null ? [] : [{ label: 'Trader margin', value: fmt(margin, 3), unit: '₹/kWh' }]),
    ...(other ? [{ label: 'Volume with all traders', value: energy(other.volume), unit: 'MU' }, { label: 'Type', value: other.type, sub: other.state ?? undefined }] : []),
  ]
  const line = (p: Path) => kind === 'party' ? [p.trader, p.product, 'trader'] as const : kind === 'trader' ? [p.party ?? `Other ${MANY[end]}`, p.product, 'party'] as const : [p.party ?? `Other ${MANY[end]}`, p.trader, 'party'] as const
  return (
    <Dialog side kind={`${kind === 'party' ? ONE[end] : upper(kind)}, ${u.name}`} title={id} onClose={onClose}>
      <KpiStrip items={kpis} twoRows />
      {kind === 'trader' && <div className="detail-links"><Button onClick={() => open('trader', id)}><span>All trades of {id}</span><ArrowRight size={14} aria-hidden /></Button></div>}
      <div className="detail detail-table uj-side">
        {used.length > 0 && <Panel title={kind === 'trader' ? 'Products' : 'Traders'}><ul className="uj-lines">{used.map((r) => { const [name, to] = kind === 'trader' ? [r.product, 'product' as const] : [r.trader, 'trader' as const]; return (
          <li key={name} style={{ '--c': COLORS[r.product] } as CSSProperties}><i aria-hidden /><button type="button" onClick={() => onOpen(to, name)}>{name}</button><b>{energy(r.volume)} <small>MU</small></b><b>{fmt(r.price, 2)}{r.price !== null && <small> ₹/kWh</small>}</b></li>
        ) })}</ul></Panel>}
        <Panel title={kind === 'party' ? 'Traders and products' : upper(MANY[end])}><ul className="uj-lines">{paths.toSorted((a, b) => +(a.party === null) - +(b.party === null) || b.volume - a.volume).map((p, i) => { const [name, note, to] = line(p); return (
          <li key={i} style={{ '--c': COLORS[p.product] } as CSSProperties}><i aria-hidden />{to === 'party' && p.party === null ? <span>{name}<small>{note}</small></span> : <button type="button" onClick={() => onOpen(to, name)}>{name}<small>{note}</small></button>}<b>{energy(p.volume)} <small>MU</small></b>{p.months === null ? <em /> : <em title={`${p.months} of 12 months`}><Months n={p.months} product={p.product} /></em>}</li>
        ) })}</ul></Panel>
      </div>
    </Dialog>
  )
}

/** MU of every month: a row for each financial year and a column for each month, or the other way round on phones. Darker with more energy, and the largest month is orange. */
function YearGrid({ months, from, to }: { months: { month: string; volume: number | null }[]; /** Months outside of these are pale. */ from: number; to: number }) {
  const phone = usePhone(), max = Math.max(...months.map((r) => r.volume ?? 0)) || 1
  // The list starts in April, so every 12 months are one financial year.
  const years = Array.from({ length: Math.ceil(months.length / 12) }, (_, i) => { const of = months.slice(i * 12, i * 12 + 12), at = +of[0].month.slice(-2); return { name: `FY ${at}-${at + 1}`, of, start: i * 12, total: sum(of.map((r) => r.volume ?? 0)) } }).filter((y) => y.total > 0)
  const names = months.slice(0, 12).map((r) => r.month.slice(0, 3))
  const cell = (y: (typeof years)[number], i: number) => {
    const v = y.of[i]?.volume ?? null, n = y.start + i
    return <td key={y.name + i}>{v !== null && <span title={`${y.of[i].month}: ${fmt(v, 1)} MU`} data-off={n < from || n >= to || undefined} data-top={v === max || undefined} data-dark={v > max * 0.5 || undefined} style={{ '--v': `${8 + (v / max) * 92}%` } as CSSProperties}>{energy(v)}</span>}</td>
  }
  const total = (y: (typeof years)[number]) => <td key={y.name} className="total">{energy(y.total)}{y.of.length < 12 && <small>{y.of.length} months</small>}</td>
  const head = (list: string[]) => <thead><tr><td />{list.map((q) => <th key={q} scope="col">{q}</th>)}</tr></thead>
  return phone ? (
    <table className="year-grid">{head(years.map((y) => y.name))}<tbody>{names.map((q, i) => <tr key={q}><th scope="row">{q}</th>{years.map((y) => cell(y, i))}</tr>)}<tr><th scope="row">Total</th>{years.map(total)}</tr></tbody></table>
  ) : (
    <table className="year-grid">{head([...names, 'Total'])}<tbody>{years.map((y) => <tr key={y.name}><th scope="row">{y.name}</th>{names.map((_, i) => cell(y, i))}{total(y)}</tr>)}</tbody></table>
  )
}

/** This utility and the others in each product, as two bars. All bars start at zero and share one scale, so any two can be compared. */
function Versus({ name, others, rows, digits, onOpen }: { name: string; others: string; rows: t.Against[]; digits: number; onOpen: (product: string) => void }) {
  const max = Math.max(...rows.flatMap((r) => [r.mine, r.others ?? 0])) || 1, bar = (v: number) => ({ '--v': Math.max(0, v / max) } as CSSProperties)
  return (
    <div className="versus">
      <p className="versus-key"><span><i data-me />{name}</span><span><i />{others}</span><small>₹/kWh</small></p>
      <table>
        <thead><tr><th scope="col">Product</th><th scope="col">Average</th><th scope="col">Difference</th><th scope="col">Lowest month</th><th scope="col">Highest month</th></tr></thead>
        <tbody>{rows.map((r) => {
          const gap = r.others === null ? null : +(+fmt(r.mine, digits) - +fmt(r.others, digits)).toFixed(digits) // of the values as shown, which `toFixed` would round in another way
          return (
            <tr key={r.product}>
              <th scope="row"><button type="button" onClick={() => onOpen(r.product)}>{r.product}</button></th>
              <td><div data-me title={`${name}: ${fmt(r.mine, 3)} ₹/kWh`} style={bar(r.mine)}><i aria-hidden /><b>{fmt(r.mine, digits)}</b></div>{r.others !== null && <div title={`${others}: ${fmt(r.others, 3)} ₹/kWh`} style={bar(r.others)}><i aria-hidden /><b>{fmt(r.others, digits)}</b></div>}</td>
              <td>{gap === null ? '—' : <><b>{gap ? fmtSigned(gap, digits) : fmt(0, digits)}</b>{gap !== 0 && !!r.others && <small>{fmtSigned((r.mine / r.others - 1) * 100, 1)}%</small>}</>}</td>
              <td>{fmt(r.low, digits)}</td><td>{fmt(r.high, digits)}</td>
            </tr>
          )
        })}</tbody>
      </table>
    </div>
  )
}

type Figure = number | string | null
type Group = { title: string; rows: { label: string; unit?: string; digits?: number; of: (c: Utility) => Figure }[] }
/** Two utilities side by side, over the page: one table, with what differs in the last column. */
function Compare({ u, first, options, period, volumeIn, priceIn, onClose }: { u: Utility; first: string; options: { id: string; name: string }[]; period: string; volumeIn: (c: Utility) => number | null; priceIn: (c: Utility) => number | null; onClose: () => void }) {
  const [id, setId] = useState(first), other = useMemo(() => utilityPath(id), [id]), both = [u, other], buying = u.side === 'buyer', many = MANY[buying ? 'seller' : 'buyer']
  const productsOf = (c: Utility, product: string) => c.used.filter((r) => r.product === product), count = (list: string[]) => new Set(list).size
  const products = share(both.flatMap((c) => c.used.map((r): [string, number] => [r.product, r.volume]))).map(([product]) => product)
  const mainTrader = (c: Utility) => { const [name, volume] = share(c.used.map((r) => [r.trader, r.volume]))[0]; return `${name}, ${fmt(pct(volume, sum(c.used.map((r) => r.volume))), 1)}%` }
  const all: Group[] = [
    { title: period, rows: [{ label: buying ? 'Volume bought' : 'Volume sold', unit: 'MU', of: volumeIn }, { label: 'Average price', unit: '₹/kWh', digits: 2, of: priceIn }] },
    { title: m.TRADER_PERIOD, rows: [
      { label: 'State', of: (c) => c.state }, { label: 'Main trader', of: mainTrader }, { label: 'Traders', of: (c) => count(c.used.map((r) => r.trader)) }, { label: 'Products', of: (c) => count(c.used.map((r) => r.product)) },
      { label: `Repeat ${many}`, of: (c) => count(c.partners.map((r) => r.name)) }, { label: 'Trader margin', unit: '₹/kWh', digits: 3, of: (c) => weighted(c.used, 'margin') },
    ] },
    { title: 'Volume by product', rows: products.map((q) => ({ label: q, unit: 'MU', digits: 1, of: (c: Utility) => sum(productsOf(c, q).map((r) => r.volume)) })) },
    { title: 'Price by product', rows: products.filter((q) => both.some((c) => weighted(productsOf(c, q), 'price') !== null)).map((q) => ({ label: q, unit: '₹/kWh', digits: 2, of: (c: Utility) => weighted(productsOf(c, q), 'price') })) },
    { title: 'Banking since 2018', rows: [{ label: 'Energy received', unit: 'MU', digits: 1, of: (c) => sum(c.received.map((r) => r.given)) }, { label: 'Energy given', unit: 'MU', digits: 1, of: (c) => sum(c.given.map((r) => r.given)) }] },
    { title: `State schedules, ${m.PERIOD}`, rows: [{ label: 'Energy', unit: 'MU', digits: 1, of: (c) => energyOf(c.schedules) }] },
    ...(buying ? [{ title: 'Reverse auctions', rows: [{ label: 'Allocations', of: (c: Utility) => c.deals.length }, { label: 'Allocated', unit: 'MW', digits: 1, of: (c: Utility) => sum(c.deals.map((q) => q.mw ?? 0)) }] }] : []),
  ], groups = all.filter((g) => g.rows.length)
  /** The difference is between the figures as shown. */
  const shown = (v: number, digits: number) => +fmt(v, digits).replaceAll(',', '')
  const text = (v: Figure, digits = 0) => (v === null ? '—' : typeof v === 'number' ? fmt(v, digits) : v)
  return (
    <Dialog large title="Compare utilities" onClose={onClose}>
      <InDialogHeader><Select label="Compare with" value={id} onChange={setId} options={options.map((c) => ({ value: c.id, label: c.name }))} /></InDialogHeader>
      <div className="uj-compare">
        <table>
          <thead><tr><th scope="col">Figure</th><th scope="col"><i />{u.name}</th><th scope="col"><i data-other />{other.name}</th><th scope="col">Difference</th></tr></thead>
          {groups.map((g) => (
            <tbody key={g.title}>
              <tr><th colSpan={4} scope="rowgroup">{g.title}</th></tr>
              {g.rows.map(({ label, unit, digits = 0, of }) => {
                const [a, b] = both.map(of), gap = typeof a === 'number' && typeof b === 'number' ? +(shown(a, digits) - shown(b, digits)).toFixed(digits) : null
                return <tr key={label}><th scope="row">{label}{unit && <small> {unit}</small>}</th><td>{text(a, digits)}</td><td>{text(b, digits)}</td><td>{gap === null ? '—' : gap ? fmtSigned(gap, digits) : fmt(0, digits)}</td></tr>
              })}
            </tbody>
          ))}
        </table>
      </div>
    </Dialog>
  )
}

const ALL_STEPS = ['volume', 'parties', 'traders', 'products', 'price', 'banking', 'schedules', 'auctions'] as const
type Step = (typeof ALL_STEPS)[number]
const SCHEDULE_FILTERS: Filter<{ market: string; hours: string; applicant: string }>[] = [{ id: 'market', label: 'Market', of: (r) => r.market }, { id: 'hours', label: 'Hours', of: (r) => r.hours }, { id: 'applicant', label: 'Applicant', of: (r) => r.applicant }]
const RESULTS = { res: 'Allocated', rej: 'Rejected', not: 'Awaited' }

/** One utility from its whole procurement to its auctions: a line of steps, each with its own two panels. */
export function Utilities() {
  const phone = usePhone(), open = useOpen(), wide = useMedia('(min-width: 1280px)') || phone
  const [side, setSide] = useState<t.Side>('buyer'), [id, setId] = useState(OPTIONS.buyer[0].id)
  const [step, setStep] = useState<Step>('volume'), [back, setBack] = useState(false), [pops, setPops] = useState<Pop[]>([]), [versus, setVersus] = useState<'price' | 'margin'>('price'), [list, setList] = useState<'repeat' | 'largest'>('repeat'), [view, setView] = useState<'flow' | 'months'>('flow')
  const { fits, name: hours } = useWhen(), [range, setRange] = useState(YEAR), from = MONTHS.indexOf(range.from), to = MONTHS.indexOf(range.to) + 1, custom = range.from !== YEAR.from || range.to !== YEAR.to
  const u = useMemo(() => utilityPath(id), [id])
  const steps = ALL_STEPS.filter((s) => s !== 'auctions' || side === 'buyer'), at = Math.max(0, steps.indexOf(step)), now = steps[at]
  const go = (i: number) => { setBack(i < at); setStep(steps[i]) }
  const push = (p: Pop) => setPops((all) => [...all, p]), close = (i: number) => () => setPops((all) => all.slice(0, i)), show = (kind: Kind) => (name: string) => push({ kind, id: name })
  const pickSide = (s: t.Side) => { const same = OPTIONS[s].find((c) => c.name === u.name); setSide(s); setId((same ?? OPTIONS[s][0]).id) }

  const buying = side === 'buyer', end = buying ? 'seller' : 'buyer', verb = buying ? 'bought' : 'sold', options = OPTIONS[side]
  const total = sum(u.used.map((r) => r.volume))
  const volumeAt = (c: Utility, a: number, b: number) => { const of = c.months.slice(a, b).filter((r) => r.volume !== null); return of.length ? sum(of.map((r) => r.volume!)) : null }, volumeIn = (c: Utility) => volumeAt(c, from, to), before = from >= 12 ? volumeAt(u, from - 12, to - 12) : null
  const change = before && volumeIn(u) !== null ? (volumeIn(u)! / before - 1) * 100 : null
  /** Price of each month of the period, known since Nov 2024. For the usual 12 months it is that of the filings. */
  const pricesOf = (c: Utility) => { const all = c.info?.months ?? [], first = MONTHS.length - all.length; return all.slice(Math.max(0, from - first), Math.max(0, to - first)) }
  const priceOf = (c: Utility) => { if (!custom) return weighted(c.used, 'price'); const known = pricesOf(c).flatMap((r) => (r.price !== null && r.volume ? [{ volume: r.volume, price: r.price, margin: null }] : [])); return buying && known.length === to - from ? weighted(known, 'price') : null }
  const traders = useMemo(() => [...Map.groupBy(u.used, (r) => r.trader)].map(([trader, rows]) => { const volume = sum(rows.map((r) => r.volume)); return { trader, products: rows.map((r) => r.product).join(', '), volume, share: pct(volume, total), price: weighted(rows, 'price'), margin: weighted(rows, 'margin') } }).sort((a, b) => b.volume - a.volume), [u, total])
  const products = useMemo(() => [...Map.groupBy(u.used, (r) => r.product)].map(([product, rows]) => { const volume = sum(rows.map((r) => r.volume)); return { product, traders: rows.length, volume, share: pct(volume, total), price: weighted(rows, 'price'), margin: weighted(rows, 'margin') } }).sort((a, b) => b.volume - a.volume), [u, total])
  const partners = new Set(u.partners.map((p) => p.name)).size, price = priceOf(u), sources = buying ? u.info?.sources ?? [] : []
  const slots = u.hours.filter((h) => fits(h.label === 'Round the clock' ? '00:00–24:00' : h.label)), given = sum(u.given.map((b) => b.given)), received = sum(u.received.map((b) => b.given)), scheduled = energyOf(u.schedules)

  const looks: Record<Step, { icon: LucideIcon; label: string; value: string; unit?: string; sub?: string }> = {
    volume: { icon: Zap, label: buying ? 'Procurement' : 'Sale', value: fmt(volumeIn(u)), unit: 'MU', sub: change === null ? undefined : `${fmtSigned(change, 1)}%` },
    parties: { icon: buying ? Factory : Building2, label: upper(MANY[end]), value: fmt(buying && u.sellers ? Math.max(u.sellers, partners) : partners), sub: `${partners} repeat` },
    traders: { icon: Handshake, label: 'Traders', value: fmt(traders.length), sub: `${traders[0].trader} ${fmt(traders[0].share, 1)}%` },
    products: { icon: Layers, label: 'Products', value: fmt(products.length), sub: `${products[0].product} ${fmt(products[0].share, 1)}%` },
    price: { icon: IndianRupee, label: 'Price', value: price === null ? '—' : fmt(price, 2), unit: price === null ? undefined : '₹/kWh' },
    banking: { icon: Repeat, label: 'Banking', value: fmt(given + received), unit: 'MU', sub: u.given.length + u.received.length ? `${new Set([...u.given, ...u.received].map((b) => b.name)).size} utilities` : undefined },
    schedules: { icon: Workflow, label: 'State schedules', value: energy(scheduled), unit: 'MU', sub: u.state ?? undefined },
    auctions: { icon: Gavel, label: 'Auctions', value: fmt(u.deals.length), sub: u.deals.length ? `${fmt(sum(u.deals.map((q) => q.mw ?? 0)))} MW` : undefined },
  }
  const prev = at > 0 ? looks[steps[at - 1]].label : null, next = at < steps.length - 1 ? looks[steps[at + 1]].label : null
  const none = (title: string, text: string) => <Panel title={title}><p className="empty">{text}</p></Panel>

  const views: Record<Step, () => [ReactNode, ReactNode?]> = {
    volume: () => {
      const toggle = <Segmented label="Show" value={view} onChange={setView} options={[{ value: 'flow', label: 'Power flow' }, { value: 'months', label: 'Months' }]} />
      const columns = [
        { label: upper(MANY[end]), color: C[0], most: phone ? 5 : 8, rest: `Other ${MANY[end]}`, of: (p: Path) => p.party, onOpen: show('party') }, { label: 'Traders', color: '#17343A', most: phone ? 3 : 6, rest: 'Other traders', of: (p: Path) => p.trader, onOpen: show('trader') },
        { label: 'Products', color: C[4], most: phone ? 3 : 5, rest: 'Other products', of: (p: Path) => p.product, onOpen: show('product') }, { label: 'Utility', color: C[1], most: 1, rest: '', of: () => u.name },
      ]
      return [
        view === 'flow' ? <Panel title={`Every path of power ${verb}`} unit={`MU, ${m.TRADER_PERIOD}`} actions={toggle}><Stream key={id} {...streamOf(u.paths, (p) => p.volume, (buying ? columns : columns.toReversed()).filter((c) => (wide && !phone) || c.label !== 'Products'))} /></Panel>
          : <Panel title={`Volume ${verb} each month`} unit="MU" actions={toggle}><YearGrid months={u.months} from={custom ? from : 0} to={to} /></Panel>,
      ]
    },
    parties: () => {
      const toggle = sources.length > 0 && <Segmented label="Sellers" value={list} onChange={setList} options={[{ value: 'repeat', label: 'Repeat' }, { value: 'largest', label: 'Largest' }]} />
      const types = sources.length ? share(sources.map((s) => [s.state ?? 'Not stated', s.volume])) : share(u.partners.map((p) => [t.parties[end].find((q) => q.name === p.name)?.type ?? 'Other', p.volume]))
      return [
        toggle && list === 'largest'
          ? <TablePanel key={`largest${id}`} title="Largest sellers" actions={toggle} source={TRADER_SOURCE} rows={sources} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'name', label: 'Seller' }, { key: 'state', label: 'State' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1, bar: { max: sources[0].volume, color: () => C[0] } }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }]} />
          : <TablePanel key={`repeat${id}`} filters={PRODUCT_FILTERS} title={`Repeat ${MANY[end]}`} actions={toggle} source={TRADER_SOURCE} rows={u.partners} initialSort={{ key: 'volume', dir: -1 }} onOpen={(p) => push({ kind: 'party', id: p.name })} direct openLabel={`Open ${end}`} columns={[{ key: 'name', label: ONE[end] }, { key: 'trader', label: 'Trader' }, { key: 'product', label: 'Product' }, { key: 'months', label: 'Months', unit: 'of 12', kind: 'num' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'margin', label: 'Trader margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} />,
        types.length ? <Panel title={sources.length ? 'Largest sellers by state' : `Repeat ${MANY[end]} by type`}><Donut name={sources.length ? 'State' : 'Type'} valueName="Volume" unit="MU" digits={0} items={types.map(([label, value], i) => ({ label, value, color: COLOURS[i] ?? '#AEB8C2' }))} /></Panel> : none(`${upper(MANY[end])} by type`, `No repeat ${MANY[end]} filed for this utility.`),
      ]
    },
    traders: () => [
      <TablePanel key={`traders${id}`} title="Traders used" search={false} source={TRADER_SOURCE} rows={traders} initialSort={{ key: 'volume', dir: -1 }} onOpen={(r) => push({ kind: 'trader', id: r.trader })} direct openLabel="Open trader" columns={[{ key: 'trader', label: 'Trader' }, { key: 'products', label: 'Products' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1, bar: { max: traders[0].share, color: () => C[0] } }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'margin', label: 'Trader margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} />,
      <TablePanel key={`change${id}`} filters={PRODUCT_FILTERS} title="Change from a year earlier" search={false} source={TRADER_SOURCE} rows={u.change} initialSort={{ key: 'change', dir: -1 }} onOpen={(r) => push({ kind: 'trader', id: r.trader })} direct openLabel="Open trader" columns={[{ key: 'trader', label: 'Trader' }, { key: 'product', label: 'Product' }, ...(wide ? [{ key: 'before' as const, label: 'Before', unit: 'MU', kind: 'num' as const }] : []), { key: 'now', label: 'Now', unit: 'MU', kind: 'num' }, { key: 'change', label: 'Change', unit: 'MU', kind: 'signed' }]} />,
    ],
    products: () => [
      <TablePanel key={`products${id}`} roomy title={`Products ${verb}`} search={false} source={TRADER_SOURCE} rows={products} initialSort={{ key: 'volume', dir: -1 }} onOpen={(r) => push({ kind: 'product', id: r.product })} direct openLabel="Open product" columns={[{ key: 'product', label: 'Product' }, { key: 'traders', label: 'Traders', kind: 'num' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1, bar: { max: 100, color: (r) => COLORS[r.product] } }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'margin', label: 'Trader margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} />,
      slots.length ? <Panel title={`Delivery hours${hours && `, ${hours}`}`}><BarList unit="MU" items={slots.slice(0, 10)} digits={(v) => (v < 10 ? 2 : 0)} total={sum(u.hours.map((h) => h.value))} /></Panel> : none('Delivery hours', 'No results found.'),
    ],
    price: () => {
      const mine = pricesOf(u), others = buying ? 'Other buyers' : 'Other sellers'
      return [
        <Panel title={`${versus === 'price' ? 'Price' : 'Trader margin'}, same product and months`} actions={<Segmented label="Figure" value={versus} onChange={setVersus} options={[{ value: 'price', label: 'Price' }, { value: 'margin', label: 'Trader margin' }]} />}>
          {u[versus].length ? <Versus name={u.name} others={others} digits={versus === 'price' ? 2 : 3} rows={u[versus]} onOpen={show('product')} /> : <p className="empty">Not filed for this utility.</p>}
        </Panel>,
        buying && mine.some((r) => r.price !== null) ? <Panel title="Price paid each month"><Chart key={id + rangeName(range)} label="Price paid each month" x="month" unit="₹/kWh" digits={2} domain={['auto', 'auto']} data={mine.map((r) => ({ month: r.month, a: r.price }))} series={[{ key: 'a', name: u.name, color: C[0], type: mine.length < 3 ? 'bar' : 'line' }]} /></Panel> : none('Price each month', 'No price filed for these months.'),
      ]
    },
    banking: () => {
      const table = (title: string, rows: Utility['given'], name: string) => rows.length ? <TablePanel key={title + id} title={title} search={false} source={SINCE} rows={rows} initialSort={{ key: 'given', dir: -1 }} columns={[{ key: 'name', label: name }, { key: 'given', label: name === 'From' ? 'Received' : 'Given', unit: 'MU', kind: 'num', digits: 1 }, ...(wide ? [{ key: 'returned' as const, label: 'Returned', unit: 'MU', kind: 'num' as const, digits: 1 }] : []), { key: 'open', label: 'Open', unit: 'MU', kind: 'num', digits: 1 }]} /> : none(title, 'No banking found for this utility.')
      return u.received.length + u.given.length ? [table('Energy received since 2018', u.received, 'From'), table('Energy given since 2018', u.given, 'To')] : [none('Banking', 'No banking found for this utility.')]
    },
    schedules: () => {
      const at = `${u.state}, ${m.PERIOD}`, far = (r: Trade) => r[end].name
      return [
        <Panel title={`Schedules, ${at}`} unit="MU"><Stream key={id} {...streamOf(u.schedules, (r) => r.energy, buying
          ? [{ label: 'Sellers', color: C[0], most: phone ? 5 : 8, rest: 'Other sellers', of: far, onOpen: (n) => open('seller', n) }, { label: 'Applicants', color: '#17343A', most: phone ? 3 : 6, rest: 'Other applicants', of: (r) => r.applicant }, { label: 'Markets', color: C[1], most: 6, rest: '', of: (r) => r.market }]
          : [{ label: 'Markets', color: C[0], most: 6, rest: '', of: (r) => r.market }, { label: 'Applicants', color: '#17343A', most: phone ? 3 : 6, rest: 'Other applicants', of: (r) => r.applicant }, { label: 'Buyers', color: C[1], most: phone ? 5 : 8, rest: 'Other buyers', of: far, onOpen: (n) => open('buyer', n) }])} /></Panel>,
        <TablePanel key={`schedules${id}`} filters={SCHEDULE_FILTERS} title="All trades" source={ACCESS_SOURCE} rows={u.schedules.map((r) => ({ name: far(r), applicant: r.applicant, market: r.market, hours: r.hours, energy: r.energy }))} initialSort={{ key: 'energy', dir: -1 }} onOpen={(r) => open(end, r.name)} direct openLabel={`Open ${end}`} columns={[{ key: 'name', label: ONE[end] }, { key: 'applicant', label: 'Applicant' }, { key: 'market', label: 'Market', kind: 'mono', render: (r) => <MarketTag id={r.market} /> }, { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 2, bar: wide ? { max: Math.max(...u.schedules.map((r) => r.energy)), color: (r) => ACCESS_COLOR[r.market] } : undefined }]} />,
      ]
    },
    auctions: () => !u.deals.length && !u.requirements.length ? [none('Reverse auctions', 'No reverse auctions found for this utility.')] : [
      u.deals.length ? <TablePanel key={`deals${id}`} title="Reverse auction allocations" source={DEAL_SOURCE} rows={u.deals} initialSort={{ key: 'date', dir: -1 }} onOpen={(q) => open('deal', String(q.id))} direct openLabel="Open deal" columns={DEAL_COLUMNS.filter((c) => c.key !== 'buyer')} /> : none('Reverse auction allocations', 'No reverse auction allocations found for this utility.'),
      u.requirements.length ? <TablePanel key={`requirements${id}`} title="Requirements" search={false} source={DEAL_SOURCE} rows={u.requirements.map((q) => ({ ...q, when: q.date ?? q.notice, status: RESULTS[q.result] }))} initialSort={{ key: 'when', dir: -1 }} columns={[{ key: 'when', label: 'Date', kind: 'mono', render: (q) => q.when && day(q.when, true) }, { key: 'platform', label: 'Platform', kind: 'mono', render: (q) => <PlatformTag name={q.platform} /> }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num' }, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num' }, { key: 'status', label: 'Result', kind: 'badge' }]} /> : none('Requirements', 'No requirements found for this utility.'),
    ],
  }
  const slide = (node: ReactNode) => <div key={now} className="tj-slide uj-slide" data-back={back || undefined}>{node}</div>
  const [left, right] = views[now]()

  const journey = (
    <section className="tj uj" aria-label={`${u.name}, step by step`} style={{ '--steps': steps.length } as CSSProperties}>
      <header>
        <i aria-hidden><Building2 size={20} /></i>
        <h2 title={u.name}>{u.name}</h2>
        <div className="uj-period"><MonthRange months={MONTHS} value={range} on={custom} onChange={setRange} /></div>
        <nav aria-label="Steps">
          <button type="button" disabled={!prev} aria-label={prev ? `Previous: ${prev}` : 'Previous'} onClick={() => go(at - 1)}><ChevronLeft size={18} aria-hidden /></button>
          <button type="button" disabled={!next} aria-label={next ? `Next: ${next}` : 'Next'} onClick={() => go(at + 1)}>{next && <span>{next}</span>}<ChevronRight size={18} aria-hidden /></button>
        </nav>
      </header>
      <ol>{steps.map((s, i) => { const { icon: Icon, label, value, unit, sub } = looks[s]; return (
        <li key={s} data-done={i < at || undefined}><button type="button" title={sub && `${label}: ${value} ${unit ?? ''} ${sub}`} aria-current={i === at ? 'step' : undefined} onClick={(e) => { go(i); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) }}>
          <i aria-hidden><Icon size={16} /></i><span>{label}</span><b>{value}{unit && <small> {unit}</small>}{sub && <em>{sub}</em>}</b>
        </button></li>
      ) })}</ol>
    </section>
  )
  const note = <p className="when-note" role="status"><Info size={14} aria-hidden />Volume and price are for {rangeName(range)}. Sellers, traders, products and margin are for {m.TRADER_PERIOD}.</p>
  const panes = [{ id: 'left', label: looks[now].label, node: slide(left) }, ...(right ? [{ id: 'right', label: 'Details', node: slide(right) }] : [])]
  return (
    <>
      <PageBody
        filtersInHeader kpis={[]} columns={!right ? '1fr' : now === 'banking' || now === 'price' ? '1fr 1fr' : '7fr 5fr'}
        filters={<>
          <Segmented label="Side" value={side} onChange={pickSide} options={[{ value: 'buyer', label: 'Buying' }, { value: 'seller', label: 'Selling' }]} />
          <Select label="Utility" value={id} onChange={setId} options={options.map((c) => ({ value: c.id, label: c.name }))} />
          <Select label="Compare with" value={NONE} onChange={(v) => v !== NONE && openNext(phone, () => push({ kind: 'compare', id: v }))} options={[{ value: NONE, label: 'Compare with none' }, ...options.filter((c) => c.id !== id).map((c) => ({ value: c.id, label: c.name }))]} />
        </>}
        top={custom ? <>{journey}{note}</> : journey} panes={phone ? [{ id: 'journey', label: 'Utility', node: custom ? <>{journey}{note}</> : journey }, ...panes] : panes}
      />
      {pops.map((p, i) => p.kind === 'compare' ? <Compare key={i} u={u} first={p.id} options={options.filter((c) => c.id !== id)} period={rangeName(range)} volumeIn={volumeIn} priceIn={priceOf} onClose={close(i)} />
        : <PathSide key={i} u={u} kind={p.kind} id={p.id} onOpen={(kind, name) => push({ kind, id: name })} onClose={close(i)} />)}
    </>
  )
}
const SINCE = `${TRADER_SOURCE}. Banking since 2018`
/** MU by name, largest first. */
const share = (rows: [name: string, value: number][]) => [...Map.groupBy(rows, ([name]) => name)].map(([name, of]): [string, number] => [name, sum(of.map(([, v]) => v))]).sort((a, b) => b[1] - a[1])
