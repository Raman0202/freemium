import { useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { ArrowDownToLine, Building2, CalendarDays, CircleSlash, Droplets, FileText, Gauge, Gavel, Layers, Network, Scale, ShoppingCart, TrendingDown, TrendingUp, Upload, Users, Waves, Zap } from 'lucide-react'
import { Chart, C, Dialog, InDialogHeader, PageBody, Panel, PLATFORM_COLOR, PlatformTag, Segmented, TablePanel, type Column, type Kpi, ViewToggle, type TableOrChart } from '../components/index.ts'
import * as d from '../data/index.ts'
import * as x from '../data/market-details.ts'
import * as f from '../data/market-full.ts'
import * as m from '../data/market.ts'
import { blockTime, fmt, fmtSigned, sum } from '../lib/format.ts'
import { usePhone } from '../lib/hooks.ts'
import { partiesOf } from './OpenAccess.tsx'
import { CURVE_COLOR, priceOf } from './Market.tsx'
import { ACCESS_COLOR, day, pct, RegionTag } from './MarketFull.tsx'

export type PopupId = 'exchange' | 'gna' | 'sides' | 'drivers' | 'bilateral' | 'hydro'
type Props = { market: f.Product; side: x.Side; onSide: (s: x.Side) => void }
const filterBy = <K extends string>(id: K, label: string) => ({ id, label, of: (r: Record<K, string | null>) => r[id] })
const weighted = (rows: { price: number | null; cleared: number }[]) => { const known = rows.filter((r) => r.price !== null), of = sum(known.map((r) => r.cleared)); return of ? sum(known.map((r) => r.price! * r.cleared)) / of : null }
const change = (now: number, before: number) => `${fmtSigned(pct(now - before, before), 1)}% vs ${f.accessDays.at(-2)!.day}`

const weekday = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })

type Part = { label: string; value: number; color: string; /** Its value in words. */ text?: string }
/** Parts of a whole on one bar, named under it. */
const Parts = ({ items }: { items: Part[] }) => <div className="hp-parts"><div aria-hidden>{items.filter((p) => p.value > 0).map((p) => <i key={p.label} style={{ flex: p.value, background: p.color }} />)}</div><ul>{items.map((p) => <li key={p.label} style={{ '--c': p.color } as CSSProperties}>{p.label}<b>{p.text ?? fmt(p.value)}</b></li>)}</ul></div>
const Hero = ({ items: [lead, ...rest], children }: { items: Kpi[]; children?: ReactNode }) => (
  <div className="hp-hero">
    <section><dl><dt>{lead.label}</dt><dd><b>{lead.value}</b> {lead.unit}</dd>{lead.sub && <dd>{lead.sub}</dd>}</dl>{children}</section>
    <dl>{rest.map(({ icon: Icon, ...k }) => <div key={k.label}>{Icon && <i aria-hidden><Icon size={16} /></i>}<dt>{k.label}</dt><dd><b>{k.value}</b> {k.unit}</dd><dd title={typeof k.sub === 'string' ? k.sub : undefined}>{k.sub}</dd></div>)}</dl>
  </div>
)
/** The body of a popup. The first figure leads, with a small picture beside it, and the others follow as tiles. Phones keep the plain figures. */
function Body({ kpis: [lead, ...rest], picture, ...body }: Omit<ComponentProps<typeof PageBody>, 'top'> & { picture?: ReactNode }) {
  const phone = usePhone()
  return <PageBody {...body} filtersInHeader kpis={phone ? [lead, ...rest] : []} top={!phone && <Hero items={[lead, ...rest]}>{picture}</Hero>} />
}

/* ---------- Power exchange: price and volume of each block, each day and each exchange ---------- */
function Exchange({ market }: Props) {
  const [show, setShow] = useState<'price' | 'prices' | 'volume' | 'days' | 'forecast'>('price'), [view, setView] = useState<TableOrChart>('table'), phone = usePhone()
  const rows = f.exchangeDays.filter((r) => r.product === market), dates = [...new Set(rows.map((r) => r.date))].sort(), last = dates.at(-1)!, before = dates.at(-2)!
  const on = (date: string) => rows.filter((r) => r.date === date), today = on(last), total = (date: string, key: 'cleared' | 'buy' | 'sell') => sum(on(date).map((r) => r[key]))
  const blocks = f.heat[market], price = blocks.at(-1)!, old = blocks.at(-2)!, iexHigh = Math.max(...price), iexLow = Math.min(...price)
  // The highest and lowest block over every exchange. Only IEX gives the price of each block, so only it has a time.
  const traded = today.filter((r) => r.price !== null), top = traded.reduce((a, r) => (r.high! > a.high! ? r : a)), bottom = traded.reduce((a, r) => (r.low! < a.low! ? r : a))
  const high = top.exchange === 'IEX' ? iexHigh : top.high!, low = bottom.exchange === 'IEX' ? iexLow : bottom.low!
  const at = (exchange: string, v: number) => (exchange === 'IEX' ? `${blockTime(price.indexOf(v))} on IEX` : `on ${exchange}`)
  const others = traded.filter((r) => r.exchange !== 'IEX'), silent = d.EXCHANGES.filter((e) => !traded.some((r) => r.exchange === e))
  const options = [{ value: 'price', label: 'Price' }, { value: 'prices', label: 'Daily price' }, ...(market === 'DAM' ? [{ value: 'volume', label: 'Volume' }] : []), { value: 'days', label: 'Daily volume' }, ...(market === 'GDAM' ? [] : [{ value: 'forecast', label: 'Forecast' }])] as { value: typeof show; label: string }[]
  const shown = options.some((o) => o.value === show) ? show : 'price' // not every market has every chart
  const color = CURVE_COLOR[market]
  const chart: Record<typeof show, () => [title: string, chart: ReactNode]> = {
    price: () => ['Exchange price by block', <Chart label={`${market} price in each block`} unit="₹/MWh" x="time" digits={0}
      data={price.map((v, b) => ({ time: blockTime(b), title: `${blockTime(b)}–${blockTime(b + 1)}`, now: v, old: old[b], ...Object.fromEntries(others.map((r) => [r.exchange, r.price])) }))}
      series={[{ key: 'now', name: `IEX, ${day(last)}`, color: PLATFORM_COLOR.IEX, type: 'soft' }, { key: 'old', name: `IEX, ${day(before)}`, color: C[4], dashed: true }, ...others.map((r) => ({ key: r.exchange, name: `${r.exchange}, day average`, color: PLATFORM_COLOR[r.exchange], dashed: true }))]} />],
    prices: () => ['Exchange price each day', <Chart label={`${market} price of each exchange each day`} unit="₹/MWh" x="day" digits={0} data={dates.map((date) => ({ day: day(date), ...Object.fromEntries(on(date).map((r) => [r.exchange, r.price])) }))} series={d.EXCHANGES.map((e) => ({ key: e, name: e, color: PLATFORM_COLOR[e], type: 'bar' }))} />],
    volume: () => ['Average volume by block', <Chart label="DAM volume in each block" unit="MW" x="time" data={m.exchangeBlocks} series={[{ key: 'cleared', name: 'Cleared (MCV)', color }, { key: 'buy', name: 'Buy bids', color: C[0], dashed: true }, { key: 'sell', name: 'Sell bids', color: C[4], dashed: true }]} />],
    days: () => ['Volume each day', <Chart label={`${market} volume each day`} unit="MU" x="day" digits={1} data={dates.map((date) => ({ day: day(date), cleared: total(date, 'cleared'), buy: total(date, 'buy'), sell: total(date, 'sell') }))} series={[{ key: 'cleared', name: 'Cleared (MCV)', color, type: 'bar' }, { key: 'buy', name: 'Buy bids', color: C[0], type: 'bar' }, { key: 'sell', name: 'Sell bids', color: C[4], type: 'bar' }]} />],
    forecast: () => ['Price forecast', market === 'GDAM' ? null : <Chart label={`${market} price forecast`} unit="₹/MWh" x="time" data={d.prices[market].map((r) => ({ time: r.time, forecast: r.forecast * 1000, previous: r.previous * 1000, range: [r.low * 1000, r.high * 1000] }))} series={[{ key: 'range', name: 'Range', color, type: 'band' }, { key: 'forecast', name: 'Forecast', color }, { key: 'previous', name: 'Previous day', color: C[4], dashed: true }]} />],
  }
  const [title, node] = chart[shown]()
  const volume = total(last, 'cleared'), mcp = weighted(today)!
  const views = !phone && <InDialogHeader><ViewToggle value={view} onChange={setView} /></InDialogHeader>
  const note = shown === 'price' && silent.length ? `No ${silent.join(' or ')} price on ${day(last)}` : undefined
  const sold = rows.filter((r) => r.cleared > 0), tint = (r: { exchange: string }) => PLATFORM_COLOR[r.exchange]
  const panes = [
    { id: 'chart', label: 'Chart', node: <Panel title={title} note={note} actions={<Segmented label="Show" value={shown} onChange={setShow} options={options} />}>{node}</Panel> },
    { id: 'table', label: 'Exchanges', node: <div className="px-days"><TablePanel key={market} fill title="Each exchange, each day" search={false} filters={[filterBy('exchange', 'Exchange')]} rows={sold} initialSort={{ key: 'date', dir: -1 }} columns={[
      { key: 'date', label: 'Date', render: (r) => <>{day(r.date)} <small>{weekday(r.date)}</small></> }, { key: 'exchange', label: 'Exchange', render: (r) => <PlatformTag name={r.exchange} /> }, { key: 'price', label: 'MCP', unit: '₹/MWh', kind: 'num', bar: { max: d.PRICE_CAP * 1000, span: (r) => [r.low!, r.high!], mark: (r) => r.price!, color: tint } }, { key: 'high', label: 'Highest', unit: '₹/MWh', kind: 'num' }, { key: 'low', label: 'Lowest', unit: '₹/MWh', kind: 'num' }, { key: 'cap', label: 'At the ceiling', unit: 'of 96 blocks', kind: 'num', bar: { max: 96, color: () => C[1] } }, { key: 'cleared', label: 'MCV', unit: 'MU', kind: 'num', digits: 2, bar: { max: Math.max(...sold.map((r) => r.cleared)), color: tint } }, { key: 'buy', label: 'Buy', unit: 'MU', kind: 'num', digits: 1 }, { key: 'sell', label: 'Sell', unit: 'MU', kind: 'num', digits: 1 },
    ]} /></div> },
  ]
  return (
    <>
    {views}
    <Body
      kpis={[
        { label: 'Clearing price (MCP)', value: `₹${fmt(mcp)}`, unit: '/MWh', sub: change(mcp, weighted(on(before))!) }, { label: 'Cleared (MCV)', value: fmt(volume, 1), unit: 'MU', sub: change(volume, total(before, 'cleared')) },
        { label: 'Highest block', value: `₹${fmt(high)}`, unit: '/MWh', sub: at(top.exchange, high) }, { label: 'Lowest block', value: `₹${fmt(low)}`, unit: '/MWh', sub: at(bottom.exchange, low) },
        { label: 'At the ceiling', value: fmt(sum(today.map((r) => r.cap))), sub: 'of 96 blocks' }, { label: 'Buy bids', value: fmt(total(last, 'buy') / total(last, 'sell'), 2), unit: '× sell bids' },
      ]}
      panes={phone ? panes : panes.filter((p) => p.id === view)} />
    </>
  )
}

/* ---------- Every buyer and seller of one market ---------- */
function Sides({ market }: Props) {
  const table = (name: string, side: 'buyers' | 'sellers', color: string) => {
    const rows = partiesOf(market, side, Infinity).map((p, i) => ({ ...p, rank: i + 1 }))
    return { rows, pane: { id: side, label: name, node: <TablePanel title={`All ${side}`} rows={rows} initialSort={{ key: 'energy', dir: -1 }} filters={[filterBy('region', 'Region')]} columns={[{ key: 'rank', label: '#', kind: 'num' }, { key: 'name', label: name.slice(0, -1) }, { key: 'region', label: 'Region', render: (r) => <RegionTag id={r.region} /> }, { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 2, bar: { max: rows[0]?.energy ?? 1, color: () => color } }]} /> } }
  }
  const buy = table('Buyers', 'buyers', C[1]), sell = table('Sellers', 'sellers', C[0])
  const bought = sum(buy.rows.map((p) => p.energy)), sold = sum(sell.rows.map((p) => p.energy))
  const kpi = (name: string, rows: f.Party[]): Kpi[] => [{ icon: name === 'Buyers' ? ShoppingCart : Upload, label: name, value: fmt(rows.length) }, { icon: Building2, label: `Largest ${name.slice(0, -1).toLowerCase()}`, value: fmt(rows[0]?.energy ?? 0, 1), unit: 'MU', sub: rows[0]?.name }]
  return <Body columns="1fr 1fr" picture={<Parts items={[{ label: 'Bought', value: bought, color: C[1] }, { label: 'Sold', value: sold, color: C[0] }]} />} kpis={[{ label: 'Bought by these buyers', value: fmt(bought), unit: 'MU', sub: m.PERIOD }, ...kpi('Buyers', buy.rows), ...kpi('Sellers', sell.rows)]} panes={[buy.pane, sell.pane]} />
}

/* ---------- Drawal and injection of every utility ---------- */
const WORD = { buyer: 'Drawal', seller: 'Injection' }
const MOVES = { buyer: x.utilityMoves('buyer'), seller: x.utilityMoves('seller') }
/** One utility: its change, its ten days, its markets and who it trades with. */
function Utility({ name, side, onClose }: { name: string; side: x.Side; onClose: () => void }) {
  const p = x.party(side, name)!, move = MOVES[side].find((r) => r.name === name)!, other = side === 'buyer' ? 'seller' : 'buyer'
  const total = x.energyOf(p.rows), markets = x.split(p.rows, (t) => t.market), partners = x.split(p.rows, (t) => t[other].name), rest = partners.slice(5)
  const list = (title: string, note: string, rows: { label: string; value: number; color: string }[]) => (
    <section><header><h3>{title}</h3><small>{note}</small></header><ul>{rows.map((r) => (
      <li key={r.label} style={{ '--c': r.color } as CSSProperties}><p title={r.label}>{r.label}</p><b>{fmt(r.value, 1)} <small>MU</small></b><span>{fmt(pct(r.value, total), pct(r.value, total) < 10 ? 1 : 0)}%</span><div aria-hidden><i style={{ width: `${pct(r.value, total)}%` }} /></div></li>
    ))}</ul></section>
  )
  return (
    <Dialog side="popup" title={name} kind={`${WORD[side]}, ${p.state}`} onClose={onClose}>
      <div className="hp-one">
        <Hero items={[{ label: `${WORD[side]} change`, value: fmtSigned(move.by, 2), unit: 'MU', sub: move.pct === null ? 'from zero' : `${fmtSigned(move.pct, 1)}%` }, { icon: CalendarDays, label: f.accessDays.at(-1)!.day, value: fmt(move.to, 1), unit: 'MU', sub: `${fmt(move.from, 1)} on ${f.accessDays.at(-2)!.day}` }, { icon: TrendingUp, label: 'Highest', value: fmt(p.peak), unit: 'MW', sub: `at ${p.peakAt}` }]} />
        <div className="hp-chart"><Chart label={`${WORD[side]} each day`} unit="MU" x="day" digits={1} data={f.accessDays.map((r, i) => ({ day: r.day, energy: p.days[i] }))} series={[{ key: 'energy', name: WORD[side], color: C[1], type: 'bar' }]} /></div>
        <div className="hp-lists">
          {list('By market', `${fmt(total, 1)} MU, ${m.PERIOD}`, markets.map((r) => ({ ...r, color: ACCESS_COLOR[r.label as f.AccessMarket] })))}
          {list(side === 'buyer' ? 'Bought from' : 'Sold to', `${fmt(partners.length)} ${side === 'buyer' ? 'seller' : 'buyer'}${partners.length === 1 ? '' : 's'}`, [...partners.slice(0, 5).map((r) => ({ ...r, color: C[1] })), ...(rest.length ? [{ label: `${fmt(rest.length)} ${rest.length === 1 ? 'other' : 'others'}`, value: sum(rest.map((r) => r.value)), color: '#c9bdb5' }] : [])])}
        </div>
      </div>
    </Dialog>
  )
}
function Drivers({ side, onSide }: Props) {
  const [one, setOne] = useState<string | null>(null)
  const rows = MOVES[side], up = rows.filter((r) => r.by > 0), down = rows.filter((r) => r.by < 0), now = sum(rows.map((r) => r.to)), old = sum(rows.map((r) => r.from))
  return (
    <>
      <Body
        picture={<Parts items={[{ label: 'Down', value: -sum(down.map((r) => r.by)), color: C[1], text: `${fmt(-sum(down.map((r) => r.by)), 1)} MU` }, { label: 'Up', value: sum(up.map((r) => r.by)), color: C[0], text: `${fmt(sum(up.map((r) => r.by)), 1)} MU` }]} />}
        kpis={[{ label: `Total ${WORD[side].toLowerCase()}`, value: fmt(now, 1), unit: 'MU', sub: change(now, old) }, { icon: Scale, label: 'Net change', value: fmtSigned(now - old, 1), unit: 'MU' }, { icon: TrendingUp, label: 'Went up', value: fmt(up.length), unit: 'utilities', sub: `${fmtSigned(sum(up.map((r) => r.by)), 1)} MU` }, { icon: TrendingDown, label: 'Went down', value: fmt(down.length), unit: 'utilities', sub: `${fmtSigned(sum(down.map((r) => r.by)), 1)} MU` }]}
        panes={[{ id: 'table', label: 'Utilities', node: <TablePanel key={side} title={`${WORD[side]} of each utility`} actions={<Segmented label="Drawal or injection" value={side} onChange={onSide} options={[{ value: 'buyer', label: 'Drawal' }, { value: 'seller', label: 'Injection' }]} />} rows={rows.map((r) => ({ ...r, size: Math.abs(r.by) }))} initialSort={{ key: 'size', dir: -1 }} filters={[filterBy('region', 'Region')]} onOpen={(r) => setOne(r.name)} direct openLabel="Open utility" columns={[
          { key: 'name', label: 'Utility' }, { key: 'region', label: 'Region', render: (r) => <RegionTag id={r.region} /> }, { key: 'from', label: f.accessDays.at(-2)!.day, unit: 'MU', kind: 'num', digits: 2 }, { key: 'to', label: f.accessDays.at(-1)!.day, unit: 'MU', kind: 'num', digits: 2 }, { key: 'by', label: 'Change', unit: 'MU', kind: 'signed', digits: 2 }, { key: 'pct', label: 'Change', unit: '%', kind: 'signed', digits: 1 }, { key: 'size', label: 'Size', unit: 'MU', kind: 'num', digits: 2, bar: { max: Math.abs(rows[0].by), color: (r) => (r.by < 0 ? C[1] : C[0]) } },
        ]} /> }]} />
      {one && <Utility name={one} side={side} onClose={() => setOne(null)} />}
    </>
  )
}

/* ---------- Bilateral: term-ahead contracts, auction results and notices ---------- */
const TAM = d.products.filter((p) => p.market === 'Term-ahead' || p.product === 'DAC').map((p) => ({ ...p, id: p.exchange + p.product }))
const RESULTS = m.auctionResults.map((a) => ({ ...a, left: Math.max(0, a.required - a.allocated!) }))
const monthLabel = (v: string) => new Date(`${v}-01`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
/** Lowest and highest price for each month that delivery starts in, on the exchanges and on DEEP. */
const FORWARD = [...Map.groupBy(RESULTS.filter((a) => a.price !== null && a.allocated), (a) => m.startMonth(a.delivery))].sort(([a], [b]) => a.localeCompare(b)).map(([month, rows]) => {
  const range = (deep: boolean) => { const of = rows.filter((a) => (a.platform === 'DEEP') === deep); return of.length ? `${fmt(Math.min(...of.map((a) => a.price!)), 2)} to ${fmt(Math.max(...of.map((a) => a.priceTo ?? a.price!)), 2)}` : null }
  return { month, exchange: range(false), deep: range(true), auctions: rows.length }
})
const AUCTION: Column<(typeof RESULTS)[number]>[] = [{ key: 'date', label: 'Auction', render: (a) => day(a.date.slice(0, 10)) }, { key: 'platform', label: 'Platform', render: (a) => <PlatformTag name={a.platform} /> }, { key: 'buyer', label: 'Buyer' }, { key: 'delivery', label: 'Delivery' }, { key: 'required', label: 'Required', unit: 'MW', kind: 'num' }]
const FILTERS = [filterBy('platform', 'Platform'), filterBy('buyer', 'Buyer')]
function Bilateral() {
  const [show, setShow] = useState<'tam' | 'result' | 'notice'>('tam')
  const volume = sum(TAM.map((p) => p.cleared))
  const kpis: Kpi[] = show === 'tam' ? [{ label: 'Volume', value: fmt(volume, 2), unit: 'MU' }, { icon: Gauge, label: 'Average price', value: `₹${fmt(sum(TAM.map((p) => p.price)) / TAM.length, 2)}`, unit: '/kWh' }, { icon: Scale, label: 'Average by volume', value: `₹${fmt(weighted(TAM)!, 2)}`, unit: '/kWh' }, { icon: FileText, label: 'Contracts', value: fmt(TAM.length) }]
    : show === 'result' ? [{ label: 'Results', value: fmt(RESULTS.length), sub: m.AUCTION_PERIOD }, { icon: Gavel, label: 'Allocated', value: fmt(sum(RESULTS.map((a) => a.allocated!))), unit: 'MW' }, { icon: CircleSlash, label: 'Not allocated', value: fmt(sum(RESULTS.map((a) => a.left))), unit: 'MW' }]
    : [{ label: 'Notices', value: fmt(m.auctionNotices.length), sub: m.AUCTION_PERIOD }, { icon: Zap, label: 'Asked for', value: fmt(sum(m.auctionNotices.map((a) => a.required))), unit: 'MW' }]
  const byPlatform = <R,>(rows: R[], of: (r: R) => string, value: (r: R) => number) => [...Map.groupBy(rows, of)].map(([label, all]) => ({ label, value: sum(all.map(value)), color: PLATFORM_COLOR[label] })).sort((a, b) => b.value - a.value)
  const parts: Part[] = show === 'tam' ? byPlatform(TAM, (p) => p.exchange, (p) => p.cleared).map((p) => ({ ...p, text: `${fmt(p.value, 1)} MU` })) : show === 'result' ? byPlatform(RESULTS, (a) => a.platform, () => 1) : byPlatform(m.auctionNotices, (a) => a.platform, () => 1)
  return (
    <Body key={show} picture={<Parts items={parts} />} kpis={kpis} columns={show === 'result' ? '4fr 9fr' : '1fr'}
      filters={<Segmented label="Bilateral" value={show} onChange={setShow} options={[{ value: 'tam', label: 'TAM' }, { value: 'result', label: 'RA Result' }, { value: 'notice', label: 'RA Notice' }]} />}
      panes={show === 'tam' ? [{ id: 'tam', label: 'Contracts', node: <TablePanel title="Term-ahead contracts" rows={TAM} search={false} filters={[filterBy('exchange', 'Exchange'), filterBy('product', 'Product')]} initialSort={{ key: 'cleared', dir: -1 }} columns={[{ key: 'exchange', label: 'Exchange', render: (p) => <PlatformTag name={p.exchange} /> }, { key: 'product', label: 'Product' }, { key: 'cleared', label: 'Volume', unit: 'MU', kind: 'num', digits: 2 }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'buy', label: 'Buy bids', unit: 'MU', kind: 'num', digits: 2 }, { key: 'sell', label: 'Sell bids', unit: 'MU', kind: 'num', digits: 2 }]} /> }]
        : show === 'result' ? [
          { id: 'forward', label: 'Price by month', node: <TablePanel title="Price by delivery month (₹/kWh)" search={false} filters={[{ id: 'month', label: 'Delivery month', of: (r) => r.month, name: monthLabel, inOrder: true }]} roomy rows={FORWARD} initialSort={{ key: 'month', dir: 1 }} columns={[{ key: 'month', label: 'From', render: (r) => monthLabel(r.month) }, { key: 'exchange', label: 'Exchanges' }, { key: 'deep', label: 'DEEP' }]} /> },
          { id: 'result', label: 'Auctions', node: <TablePanel title="Reverse auction results" rows={RESULTS} filters={FILTERS} initialSort={{ key: 'date', dir: -1 }} columns={[...AUCTION, { key: 'allocated', label: 'Allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'left', label: 'Not allocated', unit: 'MW', kind: 'num', digits: 1 }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2, render: (a) => priceOf(a) ?? '—' }]} /> },
        ] : [{ id: 'notice', label: 'Notices', node: <TablePanel title="Reverse auction notices" rows={m.auctionNotices} filters={FILTERS} initialSort={{ key: 'date', dir: -1 }} columns={[...(AUCTION as unknown as Column<m.Auction>[]), { key: 'product', label: 'Product' }, { key: 'no', label: 'Auction ID', kind: 'mono' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> }]} />
  )
}

/* ---------- Every reservoir ---------- */
function Hydro() {
  const rows = d.reservoirs, live = sum(rows.map((r) => r.live)), cap = sum(rows.map((r) => r.cap)), most = rows.reduce((a, b) => (b.pct > a.pct ? b : a)), least = rows.reduce((a, b) => (b.pct < a.pct ? b : a))
  return <Body picture={<Parts items={[{ label: 'Stored', value: live, color: C[2], text: `${fmt(live, 1)} BCM` }, { label: 'Room left', value: cap - live, color: '#cfe8f3', text: `${fmt(cap - live, 1)} BCM` }]} />}
    kpis={[{ label: 'Stored', value: fmt(live, 1), unit: 'BCM', sub: `of ${fmt(cap, 1)} when full` }, { icon: Gauge, label: 'Filled', value: fmt(pct(live, cap)), unit: '%' }, { icon: ArrowDownToLine, label: 'Below normal', value: fmt(rows.filter((r) => r.departure < 0).length), sub: `of ${rows.length} reservoirs` }, { icon: Waves, label: 'Fullest', value: fmt(most.pct), unit: '%', sub: most.reservoir }, { icon: Droplets, label: 'Lowest', value: fmt(least.pct), unit: '%', sub: least.reservoir }]}
    panes={[{ id: 'table', label: 'Reservoirs', node: <TablePanel title="All reservoirs" rows={rows} filters={[filterBy('state', 'State'), filterBy('region', 'Region')]} initialSort={{ key: 'live', dir: -1 }} columns={[
      { key: 'reservoir', label: 'Reservoir' }, { key: 'state', label: 'State' }, { key: 'level', label: 'Present level', unit: 'm', kind: 'num', digits: 1 }, { key: 'frl', label: 'Full level', unit: 'm', kind: 'num', digits: 1 }, { key: 'live', label: 'Stored', unit: 'BCM', kind: 'num', digits: 2 }, { key: 'cap', label: 'When full', unit: 'BCM', kind: 'num', digits: 2 }, { key: 'pct', label: 'Filled', unit: '%', kind: 'num', bar: { max: 100, color: () => C[2], mark: (r) => r.normal } }, { key: 'departure', label: 'Against normal', unit: '% points', kind: 'signed', digits: 1 },
    ]} /> }]} />
}

/* ---------- GNA and T-GNA: who applied, bought and sold, and each trade ---------- */
const OPEN = x.trades.filter((t) => t.market === 'GNA' || t.market === 'T-GNA')
const BY = { applicant: (t: x.Trade) => t.applicant, buyer: (t: x.Trade) => t.buyer.name, seller: (t: x.Trade) => t.seller.name }
const routes = (rows: x.Trade[]) => x.split(rows, (t) => `${t.seller.name} → ${t.buyer.name}`)
function Gna() {
  const [kind, setKind] = useState<'All' | 'GNA' | 'T-GNA'>('All'), [by, setBy] = useState<keyof typeof BY>('applicant'), [one, setOne] = useState<string | null>(null)
  const trades = OPEN.filter((t) => kind === 'All' || t.market === kind), total = x.energyOf(trades), of = Map.groupBy(trades, BY[by])
  const rows = x.split(trades, BY[by]).map((r) => ({ name: r.label, energy: r.value, share: pct(r.value, total), schedules: r.n, markets: [...r.markets].sort().join(', '), top: routes(of.get(r.label)!)[0].label }))
  const name = { applicant: 'Applicant', buyer: 'Buyer', seller: 'Seller' }[by], open = one === null ? undefined : of.get(one)
  return (
    <>
      <Body picture={<Parts items={[{ label: 'GNA', value: x.energyOf(trades.filter((t) => t.market === 'GNA')), color: C[0] }, { label: 'T-GNA', value: x.energyOf(trades.filter((t) => t.market === 'T-GNA')), color: '#8B6FC0' }].filter((p) => p.value > 0)} />}
        kpis={[{ label: 'Energy', value: fmt(total), unit: 'MU', sub: m.PERIOD }, { icon: Network, label: 'GNA', value: fmt(f.access.sold.GNA), unit: 'MU', sub: `${fmt(pct(f.access.sold.GNA, f.access.energy), 1)}% of open access` }, { icon: CalendarDays, label: 'T-GNA', value: fmt(f.access.sold['T-GNA']), unit: 'MU', sub: `${fmt(pct(f.access.sold['T-GNA'], f.access.energy), 1)}% of open access` }, { icon: Users, label: `${name}s`, value: fmt(rows.length) }, { icon: Layers, label: 'Schedules', value: fmt(sum(trades.map((t) => t.n))) }]}
        filters={<><Segmented label="Group by" value={by} onChange={setBy} options={[{ value: 'applicant', label: 'Applicant' }, { value: 'buyer', label: 'Buyer' }, { value: 'seller', label: 'Seller' }]} /><Segmented label="Kind of access" value={kind} onChange={setKind} options={['All', 'GNA', 'T-GNA'].map((v) => ({ value: v as typeof kind, label: v }))} /></>}
        panes={[{ id: 'table', label: `${name}s`, node: <TablePanel key={by} title={`All ${name.toLowerCase()}s`} rows={rows} initialSort={{ key: 'energy', dir: -1 }} onOpen={(r) => setOne(r.name)} direct openLabel="Open trades" columns={[{ key: 'name', label: name }, { key: 'markets', label: 'Access' }, { key: 'top', label: 'Largest trade' }, { key: 'schedules', label: 'Schedules', kind: 'num' }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 2, bar: { max: rows[0].energy, color: () => C[1] } }]} /> }]} />
      {open && <Dialog side="popup" kind={name} title={one!} onClose={() => setOne(null)}><div className="hp">
        <Body kpis={[{ label: 'Energy', value: fmt(x.energyOf(open), 1), unit: 'MU', sub: `${fmt(pct(x.energyOf(open), total), 1)}% of the total` }, { icon: Network, label: 'Routes', value: fmt(routes(open).length) }, { icon: Layers, label: 'Schedules', value: fmt(sum(open.map((t) => t.n))), sub: m.PERIOD }]} panes={[{ id: 'table', label: 'Trades', node: <TablePanel title="Trades" rows={[...Map.groupBy(open, (t) => `${t.seller.name}|${t.buyer.name}|${t.applicant}|${t.market}`)].map(([id, all]) => ({ id, seller: all[0].seller.name, buyer: all[0].buyer.name, applicant: all[0].applicant, market: all[0].market as string, schedules: sum(all.map((t) => t.n)), energy: x.energyOf(all) }))} initialSort={{ key: 'energy', dir: -1 }} columns={([{ key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, { key: 'applicant', label: 'Applicant' }, { key: 'market', label: 'Access' }, { key: 'schedules', label: 'Schedules', kind: 'num' }, { key: 'energy', label: 'Energy', unit: 'MU', kind: 'num', digits: 2 }] as const).filter((c) => c.key !== by)} /> }]} />
      </div></Dialog>}
    </>
  )
}

const VIEW: Record<PopupId, (p: Props) => ReactNode> = { exchange: (p) => <Exchange {...p} />, gna: () => <Gna />, sides: (p) => <Sides {...p} />, drivers: (p) => <Drivers {...p} />, bilateral: () => <Bilateral />, hydro: () => <Hydro /> }
/** Everything behind one card of Home. */
export default function HomePopup({ id, ...props }: Props & { id: PopupId }) { return <div className="hp">{VIEW[id](props)}</div> }
