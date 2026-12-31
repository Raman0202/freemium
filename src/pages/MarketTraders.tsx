import { useMemo, useState } from 'react'
import { Briefcase, Zap } from 'lucide-react'
import { C, PageBody, Segmented, TablePanel } from '../components/index.ts'
import * as t from '../data/market-traders.ts'
import * as m from '../data/market.ts'
import type { Filter } from '../lib/filters.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { SOURCE } from './Market.tsx'
import { monthName, pct, useOpen, useWhen } from './MarketFull.tsx'
import { SourceTiles, type Tile } from './Supply.tsx'
import { Analytics, COLORS, TRADER_SOURCE, TYPE_LOOK } from './TraderJourney.tsx'
import { Utilities } from './UtilityJourney.tsx'

/* ---------- Traders ---------- */
const leaguesIn = (month: number | null) => t.PRODUCTS.flatMap((product) => {
  const rows = t.league(product, month)
  if (!rows.length) return []
  const volume = sum(rows.map((r) => r.volume)), known = rows.filter((r) => r.margin !== null), [first, second] = rows
  return [{ product, rows, volume, traders: rows.length, first: first.trader, firstShare: first.share, second: second?.trader ?? null, secondShare: second?.share ?? null, margin: known.length ? sum(known.map((r) => r.margin! * r.volume)) / sum(known.map((r) => r.volume)) : null }]
}).sort((a, b) => b.volume - a.volume)
/** All products: largest first, with the product each sold most of. The smallest traders have no product figures. */
const ALL = m.licensees.map((l) => ({ ...l, top: t.PRODUCTS.find((p) => p.toLowerCase().replace('-', ' ') === l.mix[0]?.[0].toLowerCase()) ?? l.mix[0]?.[0] ?? null, topShare: l.mix[0] ? pct(l.mix[0][1], l.volume) : null }))
const STATE_FILTERS: Filter<(typeof t.states)[number]>[] = [{ id: 'side', label: 'Bought or sold', of: (s) => s.side }, { id: 'trader', label: 'Leading trader', of: (s) => s.trader }]
function Traders() {
  const open = useOpen()
  const [product, setProduct] = useState<string | null>(null)
  const [show, setShow] = useState<'traders' | 'products' | 'states'>('traders')
  const toggle = <Segmented label="Show" value={show} onChange={setShow} options={[{ value: 'traders', label: 'Traders' }, { value: 'products', label: 'Products' }, { value: 'states', label: 'States' }]} />
  const { date } = useWhen(), month = t.monthAt(date), on = date && `, ${monthName(date)}`, before = date ? 'a year earlier' : 'previous 12 months'
  const { leagues, all, totals } = useMemo(() => ({ leagues: leaguesIn(month), all: month === null ? ALL : t.league(null, month), totals: month === null ? m.traderTotals : t.totalsIn(month) }), [month])
  const of = leagues.find((l) => l.product === product), rows = (product ? of?.rows ?? [] : all).map((r, i) => ({ ...r, top: 'top' in r ? r.top : null, topShare: 'topShare' in r ? r.topShare : null, rank: i + 1 }))
  const running = rows.map((_, i) => sum(rows.slice(0, i + 1).map((r) => r.share))), max = rows[0]?.share ?? 1
  return <PageBody
    kpis={[
      { label: 'Traded volume', value: fmt(totals.volume), unit: 'MU', sub: totals.change === null ? undefined : `${fmtSigned(totals.change)}% vs ${before}` }, { label: 'Share of top 3', value: fmt(sum(all.slice(0, 3).map((l) => l.share)), 1), unit: '%' },
      { label: 'Average sale price', value: fmt(totals.price, 2), unit: '₹/kWh' }, { label: 'Average margin', value: fmt(totals.margin, 3), unit: '₹/kWh' }, { label: 'Margin earned', value: fmt(totals.marginEarned), unit: '₹ crore' },
    ]}
    top={<SourceTiles slim pick={product} onPick={(p) => { setProduct(p); setShow('traders') }} items={leagues.slice(0, 6).map((l): Tile => ({ id: l.product, label: l.product, icon: l.product === 'DAM' || l.product === 'RTM' ? Zap : Briefcase, color: COLORS[l.product], value: fmt(l.volume), share: pct(l.volume, totals.volume), facts: [['Leader', l.first, ''], ['Its share', fmt(l.firstShare, 1), '%']] }))} />}
    panes={[{ id: 'table', label: 'Traders', node: show === 'products' ? (
      <TablePanel key={`products${on}`} roomy title={`Who leads each product${on}`} actions={toggle} search={false} source={TRADER_SOURCE} rows={leagues} initialSort={{ key: 'volume', dir: -1 }} columns={[
        { key: 'product', label: 'Product', render: (l) => <><i className="th-dot" style={{ background: COLORS[l.product] }} aria-hidden /> {l.product}</> }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', bar: { max: leagues[0]?.volume ?? 1, color: (l) => COLORS[l.product] } }, { key: 'traders', label: 'Traders', kind: 'num' }, { key: 'first', label: 'Leader' }, { key: 'firstShare', label: 'Its share', unit: '%', kind: 'num', digits: 1 }, { key: 'second', label: 'Second' }, { key: 'secondShare', label: 'Its share', unit: '%', kind: 'num', digits: 1 }, { key: 'margin', label: 'Average margin', unit: '₹/kWh', kind: 'num', digits: 3 },
      ]} />
    ) : show === 'states' ? (
      <TablePanel key="states" filters={STATE_FILTERS} title="Who leads each state" actions={toggle} source={TRADER_SOURCE} rows={t.states} initialSort={{ key: 'volume', dir: -1 }} onOpen={(s) => open('trader', s.trader)} direct openLabel="Open trader" columns={[
        { key: 'state', label: 'State' }, { key: 'side', label: 'Bought or sold' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', bar: { max: t.states[0].volume, color: (s) => (s.side === 'Bought' ? C[0] : C[1]) } }, { key: 'trader', label: 'Leading trader' }, { key: 'share', label: 'Its share', unit: '%', kind: 'num', digits: 1 },
      ]} />
    ) : (
      <TablePanel key={product + on} title={(product ? `Market share in ${product}` : 'Market share of trading licensees') + on} actions={toggle} search={false} onOpen={(r) => open('trader', r.trader)} direct openLabel="Open trader" source={TRADER_SOURCE} rows={rows.map((r, i) => ({ ...r, total: running[i] }))} initialSort={{ key: 'volume', dir: -1 }} columns={[
        { key: 'trader', label: 'Trader', render: (r) => <><i className={r.rank > 3 ? 'rank' : 'rank rank-top'}>{r.rank}</i>{r.trader}</> }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num' }, { key: 'share', label: 'Market share', unit: '%', kind: 'num', digits: 1, bar: { max, color: (r) => (r.rank > 3 ? '#A6C6CA' : C[0]) } }, { key: 'total', label: 'Running total', unit: '%', kind: 'num', digits: 1 },
        { key: 'change', label: 'Change', unit: `% vs ${before}`, kind: 'signed' }, { key: 'price', label: 'Sale price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'margin', label: 'Margin', unit: '₹/kWh', kind: 'num', digits: 3 }, ...(product ? [] : [{ key: 'top' as const, label: 'Largest product' }, { key: 'topShare' as const, label: 'Its share', unit: '% of volume', kind: 'num' as const }]),
      ]} />
    ) }]}
  />
}

/* ---------- Buyers and sellers ---------- */
const PARTY_FILTERS: Filter<t.Party>[] = [{ id: 'type', label: 'Type', phoneOnly: true, of: (p) => p.type }, { id: 'state', label: 'State', of: (p) => p.state }, { id: 'trader', label: 'Main trader', of: (p) => p.trader }, { id: 'product', label: 'Main product', of: (p) => p.product }]
function Parties() {
  const open = useOpen()
  const [show, setShow] = useState<'buyer' | 'seller' | 'states' | 'banking'>('buyer')
  const [type, setType] = useState<string | null>(null)
  const side = show === 'seller' ? 'seller' : 'buyer', list = show === 'buyer' || show === 'seller', all = t.parties[side], [volume, count] = t.totals[side]
  const toggle = <Segmented label="Show" value={show} onChange={(v) => { setShow(v); setType(null) }} options={[{ value: 'buyer', label: 'Buyers' }, { value: 'seller', label: 'Sellers' }, { value: 'states', label: 'States' }, { value: 'banking', label: 'Banking' }]} />
  return (
    <PageBody
      kpis={[
        { label: 'Buyers', value: fmt(t.totals.buyer[1]), sub: `bought ${fmt(t.totals.buyer[0])} MU` }, { label: 'Sellers', value: fmt(t.totals.seller[1]), sub: `sold ${fmt(t.totals.seller[0])} MU` }, { label: 'Largest buyer', value: fmt(pct(t.parties.buyer[0].volume, t.totals.buyer[0]), 1), unit: '%', sub: t.parties.buyer[0].name },
        { label: 'Largest seller', value: fmt(pct(t.parties.seller[0].volume, t.totals.seller[0]), 1), unit: '%', sub: t.parties.seller[0].name }, { label: 'Banking pairs', value: fmt(t.banking.length) },
      ]}
      top={<SourceTiles slim pick={type} onPick={list ? setType : undefined} items={t.types[side].slice(0, 6).map((k): Tile => ({ id: k.type, label: `${k.type}, ${side}s`, icon: TYPE_LOOK[k.type][0], color: TYPE_LOOK[k.type][1], value: fmt(k.volume), share: pct(k.volume, volume), facts: [[side === 'buyer' ? 'Buyers' : 'Sellers', fmt(k.n), '']] }))} />}
      panes={[{ id: 'table', label: 'List', node: show === 'states' ? (
        <TablePanel key="states" filters={STATE_FILTERS} title="Where the power was traded" actions={toggle} source={TRADER_SOURCE} rows={t.states} initialSort={{ key: 'volume', dir: -1 }} columns={[
          { key: 'state', label: 'State' }, { key: 'side', label: 'Bought or sold' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', bar: { max: t.states[0].volume, color: (s) => (s.side === 'Bought' ? C[0] : C[1]) } }, { key: 'trader', label: 'Leading trader' }, { key: 'share', label: 'Its share', unit: '%', kind: 'num', digits: 1 },
        ]} />
      ) : show === 'banking' ? (
        <TablePanel key="banking" title="Banking between utilities, since 2018" actions={toggle} source={`${SOURCE}, trader filings since 2018`} rows={t.banking} initialSort={{ key: 'given', dir: -1 }} columns={[
          { key: 'from', label: 'Given by' }, { key: 'to', label: 'Given to' }, { key: 'given', label: 'Given', unit: 'MU', kind: 'num', digits: 1, bar: { max: t.banking[0].given } }, { key: 'returned', label: 'Returned', unit: 'MU', kind: 'num', digits: 1 }, { key: 'open', label: 'Difference', unit: 'MU', kind: 'num', digits: 1 },
        ]} />
      ) : (
        <TablePanel key={show} filters={PARTY_FILTERS} title={`${type ? `${type}, ${side}s` : `All ${side}s`}${count > all.length ? ' with 1 MU or more' : ''}`} actions={toggle} source={TRADER_SOURCE} rows={type ? all.filter((p) => p.type === type) : all} initialSort={{ key: 'volume', dir: -1 }} columns={[
          { key: 'name', label: side === 'buyer' ? 'Buyer' : 'Seller', render: (p) => (p.utility ? <button type="button" className="cell-link" onClick={() => open('utility', p.utility!)}>{p.name}</button> : p.name) }, { key: 'state', label: 'State' }, { key: 'type', label: 'Type' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1, bar: { max: all[0].volume, color: (p) => TYPE_LOOK[p.type][1] } }, { key: 'traders', label: 'Traders', kind: 'num' }, { key: 'trader', label: 'Main trader' }, { key: 'product', label: 'Main product' },
        ]} />
      ) }]}
    />
  )
}

/** The Traders pages: who trades, with whom, and at what price and margin. */
export default function MarketTraders({ view }: { view: string }) {
  return view === 'parties' ? <Parties /> : view === 'trader' ? <Analytics /> : view === 'utilities' ? <Utilities /> : <Traders />
}
