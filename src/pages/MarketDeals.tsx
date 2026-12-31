import { useMemo, useState, type CSSProperties } from 'react'
import { ChartColumn, CircleCheck, CircleHelp, Clock3, EyeOff, FileQuestion, IndianRupee, Scale, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import { BarList, C, Chart, ChartPopup, Dialog, InDialogHeader, PageBody, Panel, PLATFORM_COLOR, PlatformTag, Segmented, SubToggles, TablePanel, useFilter, type Column } from '../components/index.ts'
import * as f from '../data/market-full.ts'
import * as m from '../data/market.ts'
import { columnFilters, type Filter } from '../lib/filters.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { useMedia, usePhone } from '../lib/hooks.ts'
import { DEAL_COLUMNS, DEAL_SOURCE, monthName, monthsBetween, pct, SHAPE_LOOK, useOpen, useWhen } from './MarketFull.tsx'
import { SourceTiles, type Tile } from './Supply.tsx'

const mwOf = (rows: { mw: number }[]) => sum(rows.map((x) => x.mw))
/** Average price weighted by the MW, ₹/kWh. */
const priceOf = (rows: f.Deal[]) => { const priced = rows.filter((x) => x.price), mw = mwOf(priced); return mw ? sum(priced.map((x) => x.mw * x.price!)) / mw : null }
const shortMonth = (month: string) => new Date(month).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' })
const DEAL_FILTERS: Filter<f.Deal>[] = [
  { id: 'status', label: 'Seller found', phoneOnly: true, of: (x) => x.status }, { id: 'platform', label: 'Platform', of: (x) => x.platform }, { id: 'product', label: 'Product', of: (x) => x.product }, { id: 'hours', label: 'Hours', of: (x) => x.hours }, { id: 'delivery', label: 'Delivery status', of: (x) => x.delivery },
  { id: 'month', label: 'Delivery month', of: (x) => monthsBetween(x.from, x.to), name: monthName, inOrder: true }, { id: 'buyer', label: 'Buyer', of: (x) => x.buyer }, { id: 'seller', label: 'Seller', of: (x) => x.seller }, { id: 'trader', label: 'Trader', of: (x) => x.trader, none: 'Not filed' }, { id: 'price', label: 'Price', unit: '₹/kWh', range: (x) => x.price },
]
/** The deals of a level with a result on the date picked, and hours that match the blocks picked. */
function useDeals(level: f.Level) {
  const { date, fits, on } = useWhen()
  return { on, all: useMemo(() => f.dealsAt(level).filter((x) => (!date || x.date === date) && fits(x.window)), [level, date, fits]) }
}
const LevelToggle = ({ value, onChange }: { value: f.Level; onChange: (l: f.Level) => void }) => <Segmented label="Sellers from" value={value} onChange={onChange} options={[{ value: 'wbes', label: 'WBES' }, { value: 'trader', label: 'WBES + Traders' }]} />

/* ---------- Deals ---------- */
const STATUS_LOOK: Record<string, [icon: LucideIcon, color: string]> = {
  Mapped: [CircleCheck, C[0]], 'Semi mapped': [Scale, C[2]], Ambiguous: [FileQuestion, '#D9A21B'],
  Unmapped: [CircleHelp, '#D64545'], 'Mapping pending': [Clock3, '#8B6FC0'], 'Not published': [EyeOff, C[4]],
}
const firstMonths = (deals: f.Deal[]) => [...Map.groupBy(deals, (x) => x.from.slice(0, 7))].sort(([a], [b]) => a.localeCompare(b)).map(([month, rows]) => ({ month: shortMonth(month), price: priceOf(rows), ...Object.fromEntries(m.PLATFORMS.map((p) => [p, mwOf(rows.filter((x) => x.platform === p))])) }))
const coverage = (deals: f.Deal[]) => [
  { label: 'Allocated, sellers published', value: mwOf(deals.filter((x) => x.map !== 'deep' && x.map !== 'pend')) }, { label: 'Found in WBES', value: mwOf(deals.filter((x) => x.steps[2] === 'done')), color: C[2] },
  { label: 'Filed by a trader', value: mwOf(deals.filter((x) => x.trader)), color: C[1] }, { label: 'Seen in schedules', value: mwOf(deals.filter((x) => x.due === 'seen')), color: C[3] },
]
/** MW and price by the first month of delivery, and how far the MW is mapped. In a popup. */
function DeliveryChart({ deals }: { deals: f.Deal[] }) {
  const [chart, setChart] = useState<'mw' | 'price' | 'cover'>('mw')
  const months = useMemo(() => firstMonths(deals), [deals]), covered = coverage(deals)
  return (
    <>
      <InDialogHeader><Segmented label="Figure" value={chart} onChange={setChart} options={[{ value: 'mw', label: 'MW' }, { value: 'price', label: 'Price' }, { value: 'cover', label: 'Mapping' }]} /></InDialogHeader>
        {chart === 'cover' ? <BarList unit="MW" digits={0} items={covered} total={covered[0].value} />
          : chart === 'price' ? <Chart key="price" label="Average price by first month of delivery" data={months} x="month" unit="₹/kWh" digits={2} series={[{ key: 'price', name: 'Average price', color: C[1] }]} />
            : <Chart key="mw" label="Allocated MW by first month of delivery" data={months} x="month" unit="MW" series={m.PLATFORMS.map((p) => ({ key: p, name: p, color: PLATFORM_COLOR[p], type: 'bar' as const, stack: true }))} />}
    </>
  )
}
function Deals() {
  const open = useOpen(), roomy = useMedia('(min-width: 1024px)')
  const [level, setLevel] = useState<f.Level>('wbes')
  const [status, setStatus] = useState<string | null>(null)
  const { all, on } = useDeals(level), rows = status ? all.filter((x) => x.status === status) : all
  const auctions = new Set(all.map((x) => x.auction)).size
  return (
    <PageBody
      kpis={[
        { label: 'Allocations', value: fmt(all.length), sub: `in ${fmt(auctions)} auctions` }, { label: 'Allocated', value: fmt(mwOf(all)), unit: 'MW' }, { label: 'Average price', value: fmt(priceOf(all), 2), unit: '₹/kWh' },
        { label: 'Buyers', value: fmt(new Set(all.map((x) => x.buyer)).size) }, { label: 'Named sellers', value: fmt(new Set(all.map((x) => x.seller).filter((s) => s !== f.UNNAMED)).size) }, { label: 'Seen in schedules', value: fmt(all.filter((x) => x.due === 'seen').length), unit: 'allocations' },
      ]}
      top={<SourceTiles slim pick={status} onPick={setStatus} items={Object.values(f.STATUS).map((s): Tile => {
        const of = all.filter((x) => x.status === s), [icon, color] = STATUS_LOOK[s]
        return { id: s, label: s, icon, color, value: fmt(of.length), unit: 'allocations', share: pct(of.length, all.length), facts: [['Allocated', fmt(mwOf(of)), 'MW']] }
      })} />}
      panes={[
        { id: 'table', label: 'Deals', node: (
          <TablePanel key={on} filters={DEAL_FILTERS} title={`${status ?? 'All allocations'}${on}`} actions={<><ChartPopup title="By first delivery"><DeliveryChart deals={all} /></ChartPopup><LevelToggle value={level} onChange={setLevel} /></>} source={DEAL_SOURCE} rows={rows} initialSort={{ key: 'date', dir: -1 }} onOpen={(x) => open('deal', String(x.id))} direct openLabel="Open deal"
            columns={[...DEAL_COLUMNS.filter((c) => roomy || (c.key !== 'product' && c.key !== 'from')), ...(roomy ? [{ key: 'hours' as const, label: 'Hours' }] : [])]} />
        ) },
      ]}
    />
  )
}

/* ---------- Buyer patterns ---------- */
const NAMES = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, i)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }))
/** The three months in a row with the most auctions, or with the most MW where they are given, or the one month of a buyer with three auctions or fewer. */
function season(months: string[], mw?: number[]) {
  const by = NAMES.map((_, i) => sum(months.map((k, at) => (+k.slice(5, 7) === i + 1 ? mw?.[at] ?? 1 : 0))))
  if (!months.length) return null
  if (months.length <= 3) return NAMES[by.indexOf(Math.max(...by))]
  const runs = by.map((v, i) => v + by[(i + 1) % 12] + by[(i + 2) % 12]), at = runs.indexOf(Math.max(...runs))
  return `${NAMES[at]} to ${NAMES[(at + 2) % 12]}`
}
const COUNTS = { results: ['Results', 'date'], notices: ['Notices', 'notice'], delivery: ['Delivery', 'from'] } as const
type Count = keyof typeof COUNTS
type Event = (typeof f.events)[number]
/** The auctions that a count is about. */
const counted = (events: Event[], count: Count) => events.filter((e) => (count === 'notices' ? e.notice : e.result !== 'not'))
/** Every month from the first to the last one with an auction. Delivery starts up to some months after the last result. */
const MONTHS = Object.fromEntries((Object.keys(COUNTS) as Count[]).map((count) => { const all = counted(f.events, count).map((e) => e[COUNTS[count][1]]!.slice(0, 7)).sort(); return [count, monthsBetween(all[0], all.at(-1)!)] })) as Record<Count, string[]>
/** The parts of a month's bar. */
const partsOf = (count: Count, unit: 'n' | 'mw'): [name: string, of: (e: Event) => number][] => count === 'notices' ? (['Result declared', 'Result awaited'] as const).map((name, i) => [name, (e) => (+(e.result === 'not') === i ? (unit === 'n' ? 1 : e.required) : 0)])
  : unit === 'n' ? [['With award', (e) => +(e.result === 'res')], ['Without award', (e) => +(e.result !== 'res')]] : [['Allocated', (e) => e.allocated ?? 0], ['Not allocated', (e) => e.required - (e.allocated ?? 0)]]
const patternBuyers = (events: Event[], all: f.Deal[]) => [...new Set(events.map((e) => e.buyer))].map((buyer) => {
  const mine = events.filter((e) => e.buyer === buyer), done = mine.filter((e) => e.result !== 'not'), deals = all.filter((x) => x.buyer === buyer), asked = sum(done.map((e) => e.required)), got = sum(done.map((e) => e.allocated ?? 0))
  return { buyer, mine, notices: mine.filter((e) => e.notice).length, results: done.length, awarded: mine.filter((e) => e.result === 'res').length, required: asked, allocated: got, fill: asked ? pct(got, asked) : null, price: priceOf(deals), sellers: new Set(deals.map((x) => x.seller).filter((s) => s !== f.UNNAMED)).size, season: season(done.map((e) => e.date!)) }
}).sort((a, b) => b.results - a.results)
/** A seller that won with a buyer: how often, how much and at what price. */
const winnersOf = (deals: f.Deal[]) => [...Map.groupBy(deals.filter((x) => x.seller !== f.UNNAMED), (x) => `${x.buyer}|${x.seller}`).values()].map((rows) => {
  const { buyer, seller } = rows[0], mw = mwOf(rows)
  return { buyer, seller, wins: new Set(rows.map((x) => x.auction)).size, mw, share: pct(mw, mwOf(deals.filter((x) => x.buyer === buyer))), price: priceOf(rows), months: new Set(rows.map((x) => x.date.slice(0, 7))).size }
}).sort((a, b) => b.wins - a.wins)
const awardOf = (x: { buyer: string; platform: string; date: string | null }) => `${x.buyer}|${x.platform}|${x.date}`
/** The hours of the awards of each auction result. */
const AWARD_HOURS = Map.groupBy(f.deals, awardOf), WBES_DEALS = f.dealsAt('wbes')
/** The auctions and deals with a result on the date picked, and hours that match the blocks picked. */
function usePatterns() {
  const { date, fits, on } = useWhen()
  return useMemo(() => {
    const events = f.events.filter((e) => (!date || e.date === date) && (fits(null) || (AWARD_HOURS.get(awardOf(e)) ?? []).some((x) => fits(x.window)))), deals = WBES_DEALS.filter((x) => (!date || x.date === date) && fits(x.window))
    const results = events.filter((e) => e.result !== 'not'), winners = winnersOf(deals), byMonth = NAMES.map((month, i) => ({ month, n: results.filter((e) => +e.date!.slice(5, 7) === i + 1).length }))
    return { on, events, deals, results, won: results.filter((e) => e.result === 'res'), buyers: patternBuyers(events, deals), winners, repeat: winners.filter((w) => w.wins > 1), busiest: byMonth.reduce((a, b) => (b.n > a.n ? b : a)) }
  }, [date, fits, on])
}
/** How many months a narrow screen has room for. */
const RECENT = 8
const calendar = (buyers: ReturnType<typeof patternBuyers>, count: Count, unit: 'n' | 'mw') => buyers.map(({ buyer, mine }) => {
  const at = COUNTS[count][1], rows = counted(mine, count), of = (list: typeof rows) => (unit === 'n' ? list.length : sum(list.map((e) => e.required)))
  return { buyer, total: of(rows), earlier: of(rows.filter((e) => e[at]!.slice(0, 7) < MONTHS[count].at(-RECENT)!)) || null, season: season(rows.map((e) => e[at]!), unit === 'mw' ? rows.map((e) => e.required) : undefined), ...Object.fromEntries(MONTHS[count].map((k) => [k, of(rows.filter((e) => e[at]!.startsWith(k))) || null])) } as { buyer: string; total: number; earlier: number | null; season: string | null } & Record<string, number | null>
}).filter((r) => r.total).sort((a, b) => b.total - a.total)
function Patterns() {
  const [show, setShow] = useState<'calendar' | 'buyers' | 'winners' | 'season'>('calendar')
  const [count, setCount] = useState<Count>('results')
  const [unit, setUnit] = useState<'n' | 'mw'>('n')
  const wide = useMedia('(min-width: 1280px)'), phone = usePhone()
  const { on, events, deals, results, won, buyers, winners, repeat, busiest } = usePatterns()
  const rows = useMemo(() => calendar(buyers, count, unit), [buyers, count, unit]), months = MONTHS[count], shown = wide || phone ? months : months.slice(-RECENT), max = Math.max(1, ...rows.flatMap((r) => months.map((k) => r[k] ?? 0)))
  const parts = partsOf(count, unit), inMonths = months.map((k) => { const of = counted(events, count).filter((e) => e[COUNTS[count][1]]!.startsWith(k)); return { month: shortMonth(k), ...Object.fromEntries(parts.map(([name, v]) => [name, sum(of.map(v))])) } })
  const toggle = <Segmented label="Show" value={show} onChange={setShow} options={[{ value: 'calendar', label: 'Calendar' }, { value: 'season', label: 'Months' }, { value: 'buyers', label: 'Buyers' }, { value: 'winners', label: 'Who wins' }]} />
  const counts = <Segmented label="Count" value={count} onChange={setCount} options={(Object.keys(COUNTS) as Count[]).map((value) => ({ value, label: COUNTS[value][0] }))} />
  const units = <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: 'n', label: 'Auctions' }, { value: 'mw', label: 'MW' }]} />
  const what = unit === 'n' ? 'Auctions' : 'MW required', by = { results: 'the result', notices: 'the notice', delivery: 'first delivery' }[count]
  return (
    <PageBody
      filtersInHeader
      filters={<><SubToggles open={show === 'calendar' || show === 'season'}>{counts}{units}</SubToggles>{toggle}</>}
      kpis={[
        { label: 'Buyers', value: fmt(buyers.length) }, { label: 'Notices', value: fmt(events.filter((e) => e.notice).length), sub: `${fmt(events.length - results.length)} awaiting a result` }, { label: 'Results', value: fmt(results.length), sub: `${fmt(won.length)} with an award` },
        { label: 'Busiest month', value: busiest.n ? busiest.month : '—', sub: `${fmt(busiest.n)} results` }, { label: 'Repeat winners', value: fmt(repeat.length), unit: 'pairs', sub: `${fmt(new Set(repeat.map((w) => w.seller)).size)} sellers` }, { label: 'Average price', value: fmt(priceOf(deals), 2), unit: '₹/kWh' },
      ]}
      columns="8fr 4fr"
      panes={show === 'season' ? [
        { id: 'main', label: 'Months', node: <Panel title={`${what} of all buyers, by month of ${by}${on}`}><Chart label={`${what} of all buyers, by month`} data={inMonths} x="month" yName={unit === 'n' ? 'Auctions' : 'Required'} unit={unit === 'n' ? 'Nos.' : 'MW'} series={parts.map(([name], i) => ({ key: name, name, color: C[i], type: 'bar', stack: true }))} /></Panel> },
        { id: 'top', label: 'Buyers', node: <Panel title={`Top 10 buyers, ${what}`}><BarList items={rows.slice(0, 10).map((r) => ({ label: r.buyer, value: r.total }))} unit={unit === 'n' ? 'Nos.' : 'MW'} digits={0} total={sum(rows.map((r) => r.total))} /></Panel> },
      ] : [{ id: 'main', label: 'Patterns', node: show === 'calendar' ? (
        <TablePanel key={count + unit + on} fill title={`${what} of each buyer, by month of ${by}${on}`} source={DEAL_SOURCE} rows={rows} initialSort={{ key: 'total', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer', render: (r) => <b className="pattern-name">{r.buyer}</b> },
          ...(shown.length < months.length ? [{ key: 'earlier', label: 'Earlier', kind: 'num' } as Column<(typeof rows)[number]>] : []),
          ...shown.map((key): Column<(typeof rows)[number]> => ({ key, label: shortMonth(key), kind: 'num', render: (r) => <PatternCell value={r[key]} max={max} /> })),
          { key: 'total', label: 'Total', kind: 'num', render: (r) => <b className="pattern-name">{fmt(r.total)}</b> }, { key: 'season', label: 'Peak season', render: (r) => <SeasonTag season={r.season} /> },
        ]} />
      ) : show === 'buyers' ? (
        <TablePanel key={`buyers${on}`} fill title={`Buyers${on}`} source={DEAL_SOURCE} rows={buyers} initialSort={{ key: 'results', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer', render: (b) => <b className="pattern-name">{b.buyer}</b> }, { key: 'notices', label: 'Notices', kind: 'num' }, { key: 'results', label: 'Results', kind: 'num' }, { key: 'awarded', label: 'With award', kind: 'num' }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num' }, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num' },
          { key: 'fill', label: 'Fill rate', unit: '%', kind: 'num', bar: { max: 100 } }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2, render: (b) => <PricePill price={b.price} /> }, { key: 'sellers', label: 'Sellers', kind: 'num' }, { key: 'season', label: 'Peak season', kind: 'mono', render: (b) => <SeasonTag season={b.season} /> },
        ]} />
      ) : (
        <TablePanel key={`winners${on}`} fill filters={WINNER_FILTERS} title={`Winning sellers by buyer${on}`} source={DEAL_SOURCE} rows={winners} initialSort={{ key: 'wins', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer', render: (w) => <b className="pattern-name">{w.buyer}</b> }, { key: 'seller', label: 'Seller' }, { key: 'wins', label: 'Auctions won', kind: 'num', bar: { max: winners[0]?.wins ?? 1 } }, { key: 'mw', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'share', label: 'Share of buyer', unit: '%', kind: 'num', digits: 1, bar: { max: 100, color: () => C[1] } },
          { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2, render: (w) => <PricePill price={w.price} /> }, { key: 'months', label: 'Months won', kind: 'num' },
        ]} />
      ) }]}
    />
  )
}
/** A month of a buyer. Shaded by the square root, so that small months stay visible beside the largest. */
const PatternCell = ({ value, max }: { value: number | null; max: number }) => <span className={`heat-cell pattern-cell${value ? '' : ' none'}`} style={{ '--h': `${Math.round(Math.sqrt((value ?? 0) / max) * 70)}%` } as CSSProperties}>{value ? fmt(value) : ''}</span>
const SeasonTag = ({ season }: { season: string | null }) => (season ? <span className="pattern-season">{season}</span> : <span className="missing">—</span>)
const PricePill = ({ price }: { price: number | null }) => (price === null ? <span className="missing">—</span> : <b className="price-pill" style={{ '--c': C[0] } as CSSProperties}>{fmt(price, 2)}</b>)
const WINNER_FILTERS: Filter<ReturnType<typeof winnersOf>[number]>[] = [{ id: 'buyer', label: 'Buyer', of: (w) => w.buyer }, { id: 'seller', label: 'Seller', of: (w) => w.seller }]

/* ---------- Seller prices ---------- */
const TIERS = ['Low', 'Middle', 'High'] as const
const TIER_LOOK: Record<string, [LucideIcon, string]> = { Low: [TrendingDown, C[3]], Middle: [Scale, C[2]], High: [TrendingUp, '#D64545'] }
/** The value a part of the way through a sorted list. */
const quantile = (sorted: number[], at: number) => { const i = at * (sorted.length - 1), a = Math.floor(i); return sorted[a] + ((sorted[a + 1] ?? sorted[a]) - sorted[a]) * (i - a) }
const mostOf = (rows: f.Deal[], key: 'platform' | 'product' | 'hours') => [...Map.groupBy(rows, (x) => x[key])].map(([k, of]) => [k, mwOf(of)] as const).sort((a, b) => b[1] - a[1])
/** Every seller with a price, cheapest first, in three groups of the same size. */
function ladder(deals: f.Deal[]) {
  const sellers = [...Map.groupBy(deals.filter((x) => x.seller !== f.UNNAMED && x.price), (x) => x.seller)].map(([seller, rows]) => {
    const p = rows.map((x) => x.price!), hours = mostOf(rows, 'hours')
    return { seller, rows, price: priceOf(rows)!, low: Math.min(...p), high: Math.max(...p), spread: Math.max(...p) - Math.min(...p), auctions: new Set(rows.map((x) => x.auction)).size, mw: mwOf(rows), buyers: new Set(rows.map((x) => x.buyer)).size, platform: mostOf(rows, 'platform')[0][0], product: mostOf(rows, 'product')[0][0], hours: hours.length > 1 ? 'Mixed hours' : hours[0][0] }
  }).sort((a, b) => a.price - b.price), all = sellers.map((s) => s.price), cuts = [quantile(all, 1 / 3), quantile(all, 2 / 3)]
  return { cuts, sellers: sellers.map((s) => ({ ...s, tier: tierAt(s.price, cuts) })) }
}
const pricedOf = (deals: f.Deal[]) => deals.filter((x) => x.price && x.map !== 'deep' && x.map !== 'pend')
/** The price a tenth of the way up, and a tenth from the top. */
const spreadOf = (priced: f.Deal[]) => { const all = priced.map((x) => x.price!).sort((a, b) => a - b); return [quantile(all, 0.1), quantile(all, 0.9)] }
const tierAt = (price: number, cuts: number[]) => TIERS[price <= cuts[0] ? 0 : price <= cuts[1] ? 1 : 2]
/** MW in each step of ₹1, split by the price group of each award. */
const bandsOf = (priced: f.Deal[], cuts: number[]) => Array.from({ length: 17 }, (_, i) => i + 3).map((from) => {
  const of = priced.filter((x) => Math.min(x.price!, 19.99) >= from && x.price! < (from === 19 ? Infinity : from + 1))
  return { band: `₹${from}–${from + 1}`, mw: mwOf(of), ...Object.fromEntries(TIERS.map((t) => [t, mwOf(of.filter((x) => tierAt(x.price!, cuts) === t))])) }
})
/** Half of the MW went at this price or below it. */
const halfway = (priced: f.Deal[]) => { const half = mwOf(priced) / 2; let mw = 0; return priced.toSorted((a, b) => a.price! - b.price!).find((x) => (mw += x.mw) >= half)!.price! }
const productsOf = (priced: f.Deal[]) => [...Map.groupBy(priced, (x) => `${x.platform}|${x.product}`).values()].map((rows) => ({ platform: rows[0].platform, product: rows[0].product, low: Math.min(...rows.map((x) => x.price!)), high: Math.max(...rows.map((x) => x.price!)), price: priceOf(rows)!, mw: mwOf(rows), awards: rows.length })).sort((a, b) => b.mw - a.mw)
const TOP_PRICE = Math.max(...pricedOf(f.deals).map((x) => x.price!))
function Prices() {
  const open = useOpen(), phone = usePhone(), roomy = useMedia('(min-width: 1240px)')
  const [level, setLevel] = useState<f.Level>('wbes')
  const [tier, setTier] = useState<string | null>(null)
  const [popup, setPopup] = useState<'products' | 'bands' | null>(null)
  const { all, on } = useDeals(level), { sellers, cuts } = useMemo(() => ladder(all), [all]), priced = useMemo(() => pricedOf(all), [all]), spread = spreadOf(priced), rows = tier ? sellers.filter((s) => s.tier === tier) : sellers
  const range = { [TIERS[0]]: `up to ₹${fmt(cuts[0], 2)}`, [TIERS[1]]: `₹${fmt(cuts[0], 2)} to ${fmt(cuts[1], 2)}`, [TIERS[2]]: `above ₹${fmt(cuts[1], 2)}` }
  const buttons = ([['products', 'Product Wise Price', IndianRupee], ['bands', 'Price Wise MW', ChartColumn]] as const).map(([id, label, Icon]) => <button key={id} type="button" className="when-btn" aria-haspopup="dialog" onClick={() => setPopup(id)}><Icon size={14} aria-hidden /><span>{label}</span></button>)
  return (
    <>
    {popup && <Dialog title={`${popup === 'products' ? 'Product Wise Price' : 'Price Wise MW'}${on}`} onClose={() => setPopup(null)}>
      <InDialogHeader><span className="price-chip"><b>{fmt(priced.length)}</b> awards</span><span className="price-chip"><b>{fmt(mwOf(priced))}</b> MW</span></InDialogHeader>
      <div className="price-pop">{!priced.length ? <p className="empty">No priced deals in this choice.</p> : popup === 'products' ? <ProductPrices priced={priced} cuts={cuts} /> : <PriceBands priced={priced} cuts={cuts} />}</div>
    </Dialog>}
    <PageBody
      kpis={!phone ? [] : [
        { label: 'Sellers with a price', value: fmt(sellers.length) }, { label: 'Average price', value: fmt(priceOf(priced), 2), unit: '₹/kWh', sub: `${fmt(priced.length)} allocations` }, { label: 'Price spread', value: priced.length ? `${fmt(spread[0], 2)}–${fmt(spread[1], 2)}` : '—', unit: '₹/kWh', sub: priced.length ? `₹${fmt(spread[1] - spread[0], 2)} apart, 8 in 10 awards` : undefined },
        { label: 'Cheapest seller', value: fmt(sellers[0]?.price, 2), unit: '₹/kWh', sub: sellers[0]?.seller },
      ]}
      top={<div className="price-tiles"><SourceTiles slim pick={tier} onPick={(t) => setTier(t === 'all' ? null : t)} items={[{
        id: 'all', label: 'All prices, average', icon: IndianRupee, color: C[0], value: fmt(priceOf(priced), 2), unit: '₹/kWh', share: sellers.length ? 100 : 0,
        facts: [['Sellers', fmt(sellers.length), ''], ['P10–P90 price', priced.length ? `${fmt(spread[0], 2)}–${fmt(spread[1], 2)}` : '—', ''], [`Lowest${sellers.length ? `, ${sellers[0].seller}` : ''}`, fmt(sellers[0]?.price, 2), '']],
      }, ...TIERS.map((t): Tile => {
        const of = sellers.filter((s) => s.tier === t), mw = mwOf(of), [icon, color] = TIER_LOOK[t]
        return { id: t, label: `${t} prices, ${range[t]}`, icon, color, value: fmt(sum(of.map((s) => s.price * s.mw)) / mw, 2), unit: '₹/kWh', share: pct(mw, mwOf(sellers)), facts: [['Sellers', fmt(of.length), ''], ['Awards', fmt(sum(of.map((s) => s.rows.length))), ''], ['Allocated', fmt(mw), 'MW']] }
      })]} /></div>}
      panes={[
        { id: 'table', label: 'Sellers', node: (
          <TablePanel key={on} filters={PRICE_FILTERS} title={`${tier ? `Sellers with ${tier.toLowerCase()} prices` : 'Sellers, cheapest first'}${on}`} actions={<><div className="price-buttons">{buttons}</div><LevelToggle value={level} onChange={setLevel} /></>} source={DEAL_SOURCE} fill rows={rows} initialSort={{ key: 'price', dir: 1 }} onOpen={(s) => open('deal', String(s.rows.toSorted((a, b) => b.date.localeCompare(a.date))[0].id))} direct openLabel="Open latest deal" columns={[
            { key: 'seller', label: 'Seller', render: (s) => <span className="price-seller" style={tint(s)}>{s.seller}</span> }, { key: 'platform', label: 'Platform', kind: 'mono', render: (s) => <PlatformTag name={s.platform} /> },
            { key: 'price', label: 'Average', unit: '₹/kWh', kind: 'num', digits: 2, render: (s) => <b className="price-pill" style={tint(s)}>{fmt(s.price, 2)}</b> }, { key: 'low', label: 'Low', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'spread', label: 'Range', unit: 'low to high', kind: 'num', digits: 2, render: (s) => <PriceRange s={s} /> }, { key: 'high', label: 'High', unit: '₹/kWh', kind: 'num', digits: 2 },
            { key: 'mw', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'auctions', label: 'Auctions', kind: 'num' },
            ...(roomy || phone ? [{ key: 'buyers' as const, label: 'Buyers', kind: 'num' as const }, { key: 'product' as const, label: 'Main product', kind: 'mono' as const, render: (s: PricedSeller) => <span className="price-text">{s.product}</span> }, { key: 'hours' as const, label: 'Hours', kind: 'mono' as const, render: (s: PricedSeller) => <HoursTag hours={s.hours} /> }] : []),
          ]} />
        ) },
      ]}
    />
    </>
  )
}
type PricedSeller = ReturnType<typeof ladder>['sellers'][number]
/** The colour of a seller's price group. */
const tint = (s: { tier: string }) => ({ '--c': TIER_LOOK[s.tier][1] }) as CSSProperties
/** From the lowest to the highest price of a seller, with a dot at the average, on one scale for all sellers. */
const PriceRange = ({ s }: { s: { tier: string; low: number; high: number; price: number } }) => <span className="price-range" role="img" aria-label={`₹${fmt(s.low, 2)} to ${fmt(s.high, 2)}, average ${fmt(s.price, 2)}`} style={tint(s)}><i style={{ left: `${pct(s.low, TOP_PRICE)}%`, right: `${100 - pct(s.high, TOP_PRICE)}%` }} /><u style={{ left: `${pct(s.price, TOP_PRICE)}%` }} /></span>
/** What each product sold for, against the average of all awards. */
function ProductPrices({ priced, cuts }: { priced: f.Deal[]; cuts: number[] }) {
  const rows = productsOf(priced).map((p) => ({ ...p, tier: tierAt(p.price, cuts) })), all = priceOf(priced)!, total = mwOf(priced)
  const byPrice = rows.toSorted((a, b) => a.price - b.price), low = byPrice[0], high = byPrice.at(-1)!, top = rows[0]
  const [shown, filter] = useFilter('Price of each product', rows, columnFilters([{ key: 'product', label: 'Product' }, { key: 'platform', label: 'Platform' }, { key: 'mw', label: 'MW allocated', unit: 'MW', kind: 'num' }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num' }], rows))
  return <>
    <SourceTiles slim items={[
      { id: 'low', label: `Lowest average, ${low.product}`, icon: TrendingDown, color: TIER_LOOK.Low[1], value: fmt(low.price, 2), unit: '₹/kWh', share: 0, whole: true, facts: [] },
      { id: 'high', label: `Highest average, ${high.product}`, icon: TrendingUp, color: TIER_LOOK.High[1], value: fmt(high.price, 2), unit: '₹/kWh', share: 0, whole: true, facts: [] },
      { id: 'top', label: `Highest MW, ${top.product}`, icon: ChartColumn, color: C[0], value: `${fmt(pct(top.mw, total), 1)}%`, unit: 'of total MW', share: 0, whole: true, facts: [] },
    ]} />
    <div className="table-tools">{filter}</div>
    <table className="product-table">
      <thead><tr><th>Product</th><th className="wide">MW allocated</th><th>Low to high<small>₹/kWh</small></th><th>Average<small>₹/kWh</small></th><th className="wide">vs average {fmt(all, 2)}<small>₹/kWh</small></th></tr></thead>
      <tbody>{shown.map((p) => (
        <tr key={p.platform + p.product} style={tint(p)}>
          <th scope="row"><b>{p.product}</b><span><PlatformTag name={p.platform} />{fmt(p.awards)} {p.awards === 1 ? 'award' : 'awards'}</span></th>
          <td className="wide"><span className="price-mw"><b>{fmt(p.mw)}</b>{fmt(pct(p.mw, total), 1)}%<i aria-hidden><u style={{ width: `${pct(p.mw, top.mw)}%` }} /></i></span></td>
          <td><span className="price-ends">{fmt(p.low, 2)}<PriceRange s={p} />{fmt(p.high, 2)}</span></td>
          <td><b className="price-pill">{fmt(p.price, 2)}</b></td>
          <td className="wide"><span className={p.price > all ? 'bad' : 'good'}>{fmtSigned(p.price - all, 2)}</span></td>
        </tr>
      ))}</tbody>
    </table>
  </>
}
/** How many MW went at each price. */
function PriceBands({ priced, cuts }: { priced: f.Deal[]; cuts: number[] }) {
  const bands = bandsOf(priced, cuts), total = mwOf(priced), top = bands.reduce((a, b) => (b.mw > a.mw ? b : a)), high = mwOf(priced.filter((x) => tierAt(x.price!, cuts) === 'High'))
  const words = { Low: `Low, up to ₹${fmt(cuts[0], 2)}`, Middle: `Middle, to ₹${fmt(cuts[1], 2)}`, High: `High, above ₹${fmt(cuts[1], 2)}` }
  return <>
    <SourceTiles slim items={[
      { id: 'top', label: `Highest MW, ${top.band}`, icon: ChartColumn, color: C[0], value: fmt(top.mw), unit: `MW, ${fmt(pct(top.mw, total), 1)}% of total`, share: 0, whole: true, facts: [] },
      { id: 'half', label: 'Median price, by MW', icon: Scale, color: TIER_LOOK.Middle[1], value: fmt(halfway(priced), 2), unit: '₹/kWh', share: 0, whole: true, facts: [] },
      { id: 'high', label: `Above ₹${fmt(cuts[1], 2)}`, icon: TrendingUp, color: TIER_LOOK.High[1], value: `${fmt(pct(high, total), 1)}%`, unit: 'of total MW', share: 0, whole: true, facts: [] },
    ]} />
    <div className="price-bands"><Chart label="MW allocated at each price, ₹/kWh" data={bands} x="band" unit="MW" yName="Allocated" series={TIERS.map((t) => ({ key: t, name: words[t], color: TIER_LOOK[t][1], type: 'bar', stack: true }))} /></div>
  </>
}
const HoursTag = ({ hours }: { hours: string }) => { const [Icon, color] = SHAPE_LOOK[hours] ?? [Clock3, C[4]]; return <span className="price-text"><Icon size={14} style={{ color }} aria-hidden />{hours}</span> }
const PRICE_FILTERS: Filter<PricedSeller>[] = [{ id: 'tier', label: 'Price group', phoneOnly: true, of: (s) => s.tier }, { id: 'platform', label: 'Main platform', of: (s) => s.platform }, { id: 'product', label: 'Main product', of: (s) => s.product }, { id: 'hours', label: 'Hours', of: (s) => s.hours }, { id: 'price', label: 'Average price', unit: '₹/kWh', range: (s) => s.price }]

/** The Deal Tracker pages: who won each reverse auction, when buyers ask, and what sellers charge. */
export default function MarketDeals({ view }: { view: string }) {
  return view === 'patterns' ? <Patterns /> : view === 'prices' ? <Prices /> : <Deals />
}
