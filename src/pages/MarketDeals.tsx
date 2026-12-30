import { useMemo, useState } from 'react'
import { CircleCheck, CircleHelp, Clock3, EyeOff, FileQuestion, Scale, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import { BarList, C, Chart, PageBody, Panel, PLATFORM_COLOR, Segmented, TablePanel, type Column } from '../components/index.ts'
import * as f from '../data/market-full.ts'
import * as m from '../data/market.ts'
import type { Filter } from '../lib/filters.ts'
import { fmt, sum } from '../lib/format.ts'
import { useMedia } from '../lib/hooks.ts'
import { DEAL_COLUMNS, DEAL_SOURCE, Heat, monthName, monthsBetween, pct, useOpen, useWhen } from './MarketFull.tsx'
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
const STATUS_LOOK: Record<string, [icon: LucideIcon, color: string, help: string]> = {
  Mapped: [CircleCheck, C[0], 'One seller fits the allocation'], 'Semi mapped': [Scale, C[2], 'Part of the allocation has a seller'], Ambiguous: [FileQuestion, '#D9A21B', 'Several sellers fit the allocation'],
  Unmapped: [CircleHelp, '#D64545', 'No seller fits the allocation'], 'Mapping pending': [Clock3, '#8B6FC0', 'The result is not in the mapping yet'], 'Not published': [EyeOff, C[4], 'DEEP does not name the sellers'],
}
const firstMonths = (deals: f.Deal[]) => [...Map.groupBy(deals, (x) => x.from.slice(0, 7))].sort(([a], [b]) => a.localeCompare(b)).map(([month, rows]) => ({ month: shortMonth(month), price: priceOf(rows), ...Object.fromEntries(m.PLATFORMS.map((p) => [p, mwOf(rows.filter((x) => x.platform === p))])) }))
const coverage = (deals: f.Deal[]) => [
  { label: 'Allocated, sellers published', value: mwOf(deals.filter((x) => x.map !== 'deep' && x.map !== 'pend')) }, { label: 'Found in WBES', value: mwOf(deals.filter((x) => x.steps[2] === 'done')), color: C[2] },
  { label: 'Filed by a trader', value: mwOf(deals.filter((x) => x.trader)), color: C[1] }, { label: 'Seen in schedules', value: mwOf(deals.filter((x) => x.due === 'seen')), color: C[3] },
]
function Deals() {
  const open = useOpen(), roomy = useMedia('(min-width: 1400px)')
  const [level, setLevel] = useState<f.Level>('wbes')
  const [status, setStatus] = useState<string | null>(null)
  const [chart, setChart] = useState<'mw' | 'price' | 'cover'>('mw')
  const { all, on } = useDeals(level), months = useMemo(() => firstMonths(all), [all]), covered = coverage(all), rows = status ? all.filter((x) => x.status === status) : all
  const auctions = new Set(all.map((x) => x.auction)).size
  return (
    <PageBody
      kpis={[
        { label: 'Allocations', value: fmt(all.length), sub: `in ${fmt(auctions)} auctions` }, { label: 'Allocated', value: fmt(mwOf(all)), unit: 'MW' }, { label: 'Average price', value: fmt(priceOf(all), 2), unit: '₹/kWh' },
        { label: 'Buyers', value: fmt(new Set(all.map((x) => x.buyer)).size) }, { label: 'Sellers', value: fmt(new Set(all.map((x) => x.seller).filter((s) => s !== f.UNNAMED)).size), sub: 'named' }, { label: 'Seen in schedules', value: fmt(all.filter((x) => x.due === 'seen').length), unit: 'allocations' },
      ]}
      top={<SourceTiles slim pick={status} onPick={setStatus} items={Object.values(f.STATUS).map((s): Tile => {
        const of = all.filter((x) => x.status === s), [icon, color, help] = STATUS_LOOK[s]
        return { id: s, label: s, help, icon, color, value: fmt(of.length), unit: 'allocations', share: pct(of.length, all.length), facts: [['Allocated', fmt(mwOf(of)), 'MW']] }
      })} />}
      columns="4fr 9fr"
      panes={[
        { id: 'months', label: 'Months', node: (
          <Panel title={{ mw: 'By first delivery', price: 'By first delivery', cover: 'MW followed' }[chart]} actions={<Segmented label="Figure" value={chart} onChange={setChart} options={[{ value: 'mw', label: 'MW' }, { value: 'price', label: 'Price' }, { value: 'cover', label: 'Mapping' }]} />}>
            {chart === 'cover' ? <BarList unit="MW" digits={0} items={covered} total={covered[0].value} />
              : chart === 'price' ? <Chart key="price" label="Average price by first month of delivery" data={months} x="month" unit="₹/kWh" digits={2} series={[{ key: 'price', name: 'Average price', color: C[1] }]} />
                : <Chart key="mw" label="Allocated MW by first month of delivery" data={months} x="month" unit="MW" series={m.PLATFORMS.map((p) => ({ key: p, name: p, color: PLATFORM_COLOR[p], type: 'bar' as const, stack: true }))} />}
          </Panel>
        ) },
        { id: 'table', label: 'Deals', node: (
          <TablePanel key={on} filters={DEAL_FILTERS} title={`${status ?? 'All allocations'}${on}`} actions={<LevelToggle value={level} onChange={setLevel} />} source={DEAL_SOURCE} rows={rows} initialSort={{ key: 'date', dir: -1 }} onOpen={(x) => open('deal', String(x.id))} direct openLabel="Open deal"
            columns={[...DEAL_COLUMNS.filter((c) => roomy || (c.key !== 'product' && c.key !== 'from')), ...(roomy ? [{ key: 'hours' as const, label: 'Hours' }] : [])]} />
        ) },
      ]}
    />
  )
}

/* ---------- Buyer patterns ---------- */
/** Nov 2025 to Dec 2026. */
const CALENDAR = monthsBetween('2025-11', '2026-12')
const NAMES = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, i)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }))
/** The three months in a row with the most auctions, or the one month of a buyer with three auctions or fewer. */
function season(months: string[]) {
  const by = NAMES.map((_, i) => months.filter((k) => +k.slice(5, 7) === i + 1).length)
  if (!months.length) return null
  if (months.length <= 3) return NAMES[by.indexOf(Math.max(...by))]
  const runs = by.map((v, i) => v + by[(i + 1) % 12] + by[(i + 2) % 12]), at = runs.indexOf(Math.max(...runs))
  return `${NAMES[at]} to ${NAMES[(at + 2) % 12]}`
}
const COUNTS = { results: ['Results', 'date'], notices: ['Notices', 'notice'], delivery: ['Delivery', 'from'] } as const
type Count = keyof typeof COUNTS
type Event = (typeof f.events)[number]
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
const calendar = (buyers: ReturnType<typeof patternBuyers>, count: Count, unit: 'n' | 'mw') => buyers.map(({ buyer, mine }) => {
  const at = COUNTS[count][1], rows = mine.filter((e) => (count === 'notices' ? e.notice : e.result !== 'not')), of = (list: typeof rows) => (unit === 'n' ? list.length : sum(list.map((e) => e.required)))
  return { buyer, total: of(rows), season: season(rows.map((e) => e[at]!)), ...Object.fromEntries(CALENDAR.map((k) => [k, of(rows.filter((e) => e[at]!.startsWith(k))) || null])) } as { buyer: string; total: number; season: string | null } & Record<string, number | null>
}).filter((r) => r.total).sort((a, b) => b.total - a.total)
function Patterns() {
  const [show, setShow] = useState<'calendar' | 'buyers' | 'winners' | 'season'>('calendar')
  const [count, setCount] = useState<Count>('results')
  const [unit, setUnit] = useState<'n' | 'mw'>('n')
  const wide = useMedia('(min-width: 1280px)')
  const { on, events, deals, results, won, buyers, winners, repeat, busiest } = usePatterns()
  const rows = useMemo(() => calendar(buyers, count, unit), [buyers, count, unit]), max = Math.max(1, ...rows.flatMap((r) => CALENDAR.map((k) => r[k] ?? 0)))
  const toggle = <Segmented label="Show" value={show} onChange={setShow} options={[{ value: 'calendar', label: 'Calendar' }, { value: 'season', label: 'Months' }, { value: 'buyers', label: 'Buyers' }, { value: 'winners', label: 'Who wins' }]} />
  const counts = <Segmented label="Count" value={count} onChange={setCount} options={(Object.keys(COUNTS) as Count[]).map((value) => ({ value, label: COUNTS[value][0] }))} />
  const units = <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: 'n', label: 'Auctions' }, { value: 'mw', label: 'MW' }]} />
  const what = unit === 'n' ? 'Auctions' : 'MW asked for'
  return (
    <PageBody
      filtersInHeader
      filters={show === 'calendar' || show === 'season' ? <>{toggle}{counts}{units}</> : toggle}
      kpis={[
        { label: 'Buyers', value: fmt(buyers.length) }, { label: 'Notices', value: fmt(events.filter((e) => e.notice).length), sub: `${fmt(events.length - results.length)} awaiting a result` }, { label: 'Results', value: fmt(results.length), sub: `${fmt(won.length)} with an award` },
        { label: 'Busiest month', value: busiest.n ? busiest.month : '—', sub: `${fmt(busiest.n)} results` }, { label: 'Repeat winners', value: fmt(repeat.length), unit: 'pairs', sub: `${fmt(new Set(repeat.map((w) => w.seller)).size)} sellers` }, { label: 'Average price', value: fmt(priceOf(deals), 2), unit: '₹/kWh' },
      ]}
      panes={[{ id: 'main', label: 'Patterns', node: show === 'calendar' ? (
        <TablePanel key={count + unit + on} title={`${what} of each buyer, by month of ${{ results: 'the result', notices: 'the notice', delivery: 'first delivery' }[count]}${on}`} source={DEAL_SOURCE} rows={rows} initialSort={{ key: 'total', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer' }, ...CALENDAR.slice(wide ? 0 : 6).map((key): Column<(typeof rows)[number]> => ({ key, label: shortMonth(key), kind: 'num', render: (r) => (r[key] ? <Heat value={r[key]} max={max} /> : '') })), { key: 'total', label: 'Total', kind: 'num' }, { key: 'season', label: 'Peak season' },
        ]} />
      ) : show === 'season' ? (
        <Panel title={`${what} of all buyers, by month${on}`}><Chart label={`${what} of all buyers, by month`} data={CALENDAR.map((k) => ({ month: shortMonth(k), value: sum(rows.map((r) => r[k] ?? 0)) }))} x="month" unit={unit === 'n' ? 'auctions' : 'MW'} series={[{ key: 'value', name: what, color: C[0], type: 'bar' }]} /></Panel>
      ) : show === 'buyers' ? (
        <TablePanel key={`buyers${on}`} title={`Buyers${on}`} source={DEAL_SOURCE} rows={buyers} initialSort={{ key: 'results', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer' }, { key: 'notices', label: 'Notices', kind: 'num' }, { key: 'results', label: 'Results', kind: 'num' }, { key: 'awarded', label: 'With an award', kind: 'num' }, { key: 'required', label: 'Asked for', unit: 'MW', kind: 'num', bar: { max: Math.max(1, ...buyers.map((b) => b.required)) } }, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num' },
          { key: 'fill', label: 'Fill rate', unit: '%', kind: 'num' }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'sellers', label: 'Sellers', kind: 'num' }, { key: 'season', label: 'Peak season' },
        ]} />
      ) : (
        <TablePanel key={`winners${on}`} filters={WINNER_FILTERS} title={`Who wins with each buyer${on}`} source={DEAL_SOURCE} rows={winners} initialSort={{ key: 'wins', dir: -1 }} columns={[
          { key: 'buyer', label: 'Buyer' }, { key: 'seller', label: 'Seller' }, { key: 'wins', label: 'Auctions won', kind: 'num', bar: { max: winners[0]?.wins ?? 1 } }, { key: 'mw', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '% of the buyer', kind: 'num', digits: 1 }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'months', label: 'Months with a win', kind: 'num' },
        ]} />
      ) }]}
    />
  )
}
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
    return { seller, rows, price: priceOf(rows)!, low: Math.min(...p), high: Math.max(...p), auctions: new Set(rows.map((x) => x.auction)).size, mw: mwOf(rows), buyers: new Set(rows.map((x) => x.buyer)).size, platform: mostOf(rows, 'platform')[0][0], product: mostOf(rows, 'product')[0][0], hours: hours.length > 1 ? 'Mixed hours' : hours[0][0] }
  }).sort((a, b) => a.price - b.price), all = sellers.map((s) => s.price), cuts = [quantile(all, 1 / 3), quantile(all, 2 / 3)]
  return { cuts, sellers: sellers.map((s) => ({ ...s, tier: TIERS[s.price <= cuts[0] ? 0 : s.price <= cuts[1] ? 1 : 2] })) }
}
const pricedOf = (deals: f.Deal[]) => deals.filter((x) => x.price && x.map !== 'deep' && x.map !== 'pend')
/** The price a tenth of the way up, and a tenth from the top. */
const spreadOf = (priced: f.Deal[]) => { const all = priced.map((x) => x.price!).sort((a, b) => a - b); return [quantile(all, 0.1), quantile(all, 0.9)] }
const bandsOf = (priced: f.Deal[]) => Array.from({ length: 17 }, (_, i) => i + 3).map((from) => ({ band: `₹${from}–${from + 1}`, mw: mwOf(priced.filter((x) => Math.min(x.price!, 19.99) >= from && x.price! < (from === 19 ? Infinity : from + 1))) }))
const productsOf = (priced: f.Deal[]) => [...Map.groupBy(priced, (x) => `${x.platform}|${x.product}`).values()].map((rows) => ({ platform: rows[0].platform, product: rows[0].product, low: Math.min(...rows.map((x) => x.price!)), high: Math.max(...rows.map((x) => x.price!)), price: priceOf(rows)!, mw: mwOf(rows) })).sort((a, b) => b.mw - a.mw)
const TOP_PRICE = Math.max(...pricedOf(f.deals).map((x) => x.price!))
function Prices() {
  const open = useOpen(), roomy = useMedia('(min-width: 1400px)')
  const [level, setLevel] = useState<f.Level>('wbes')
  const [tier, setTier] = useState<string | null>(null)
  const [chart, setChart] = useState<'bands' | 'products'>('bands')
  const { all, on } = useDeals(level), { sellers, cuts } = useMemo(() => ladder(all), [all]), priced = useMemo(() => pricedOf(all), [all]), spread = spreadOf(priced), rows = tier ? sellers.filter((s) => s.tier === tier) : sellers
  const range = { [TIERS[0]]: `up to ₹${fmt(cuts[0], 2)}`, [TIERS[1]]: `₹${fmt(cuts[0], 2)} to ${fmt(cuts[1], 2)}`, [TIERS[2]]: `above ₹${fmt(cuts[1], 2)}` }
  const toggle = <Segmented label="Prices by" value={chart} onChange={setChart} options={[{ value: 'bands', label: 'Prices' }, { value: 'products', label: 'Products' }]} />
  return (
    <PageBody
      kpis={[
        { label: 'Sellers with a price', value: fmt(sellers.length) }, { label: 'Average price', value: fmt(priceOf(priced), 2), unit: '₹/kWh', sub: `${fmt(priced.length)} allocations` }, { label: 'Price spread', value: priced.length ? `${fmt(spread[0], 2)}–${fmt(spread[1], 2)}` : '—', unit: '₹/kWh', sub: priced.length ? `₹${fmt(spread[1] - spread[0], 2)} apart, 8 in 10 awards` : undefined },
        { label: 'Cheapest seller', value: fmt(sellers[0]?.price, 2), unit: '₹/kWh', sub: sellers[0]?.seller },
      ]}
      top={<SourceTiles slim pick={tier} onPick={setTier} items={TIERS.map((t): Tile => {
        const of = sellers.filter((s) => s.tier === t), mw = mwOf(of), [icon, color] = TIER_LOOK[t]
        return { id: t, label: `${t} prices, ${range[t]}`, icon, color, value: fmt(sum(of.map((s) => s.price * s.mw)) / mw, 2), unit: '₹/kWh', share: pct(mw, mwOf(sellers)), facts: [['Sellers', fmt(of.length), ''], ['Allocated', fmt(mw), 'MW']] }
      })} />}
      columns="5fr 9fr"
      panes={[
        { id: 'spread', label: 'Prices', node: chart === 'bands' ? <Panel title="MW allocated at each price" actions={toggle}><Chart label="MW allocated at each price, ₹/kWh" data={bandsOf(priced)} x="band" unit="MW" series={[{ key: 'mw', name: 'Allocated', color: C[0], type: 'bar' }]} /></Panel> : (
          <TablePanel roomy title="Price by product" actions={toggle} search={false} source={DEAL_SOURCE} rows={productsOf(priced)} initialSort={{ key: 'mw', dir: -1 }} columns={[
            { key: 'product', label: 'Product', render: (p) => <span title={p.platform}>{p.product}</span> }, { key: 'low', label: 'Low', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'price', label: 'Average', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'high', label: 'High', unit: '₹/kWh', kind: 'num', digits: 2 },
          ]} />
        ) },
        { id: 'table', label: 'Sellers', node: (
          <TablePanel key={on} filters={PRICE_FILTERS} title={`${tier ? `Sellers with ${tier.toLowerCase()} prices` : 'Sellers, cheapest first'}${on}`} actions={<LevelToggle value={level} onChange={setLevel} />} source={DEAL_SOURCE} rows={rows} initialSort={{ key: 'price', dir: 1 }} onOpen={(s) => open('deal', String(s.rows.toSorted((a, b) => b.date.localeCompare(a.date))[0].id))} direct openLabel="Open latest deal" columns={[
            { key: 'seller', label: 'Seller' }, { key: 'price', label: 'Average', unit: '₹/kWh, and range', kind: 'num', digits: 2, bar: { max: TOP_PRICE, span: (s) => [s.low, s.high], mark: (s) => s.price, color: (s) => TIER_LOOK[s.tier][1] } }, { key: 'low', label: 'Low', kind: 'num', digits: 2 }, { key: 'high', label: 'High', kind: 'num', digits: 2 },
            { key: 'auctions', label: 'Auctions', kind: 'num' }, { key: 'mw', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, ...(roomy ? [{ key: 'buyers' as const, label: 'Buyers', kind: 'num' as const }, { key: 'product' as const, label: 'Main product' }, { key: 'hours' as const, label: 'Hours' }] : []),
          ]} />
        ) },
      ]}
    />
  )
}
type PricedSeller = ReturnType<typeof ladder>['sellers'][number]
const PRICE_FILTERS: Filter<PricedSeller>[] = [{ id: 'tier', label: 'Price group', phoneOnly: true, of: (s) => s.tier }, { id: 'platform', label: 'Main platform', of: (s) => s.platform }, { id: 'product', label: 'Main product', of: (s) => s.product }, { id: 'hours', label: 'Hours', of: (s) => s.hours }, { id: 'price', label: 'Average price', unit: '₹/kWh', range: (s) => s.price }]

/** The Deal Tracker pages: who won each reverse auction, when buyers ask, and what sellers charge. */
export default function MarketDeals({ view }: { view: string }) {
  return view === 'patterns' ? <Patterns /> : view === 'prices' ? <Prices /> : <Deals />
}
