import { useMemo, useState } from 'react'
import { Briefcase, Building2, Factory, Globe, Handshake, Plug, Zap, type LucideIcon } from 'lucide-react'
import { BarList, C, Chart, PageBody, Panel, Segmented, Select, TablePanel, type Column } from '../components/index.ts'
import * as t from '../data/market-traders.ts'
import * as m from '../data/market.ts'
import type { Filter } from '../lib/filters.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { useMedia } from '../lib/hooks.ts'
import { SOURCE } from './Market.tsx'
import { monthName, pct, useOpen, useWhen } from './MarketFull.tsx'
import { SourceTiles, type Tile } from './Supply.tsx'

const TRADER_SOURCE = `${SOURCE}, ${m.TRADER_PERIOD}`
const COLORS: Record<string, string> = { 'Long-term': C[0], DAM: C[1], RTM: C[2], 'Short-term': C[3], 'Intra-State': '#8B6FC0', TAM: '#C2557A', OTC: '#D9A21B', GTAM: '#7BA05B', 'HP-DAM': C[4] }
const mu = (v: number) => fmt(v, v < 10 ? 2 : v < 100 ? 1 : 0)
const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`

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
const TYPE_LOOK: Record<string, [LucideIcon, string]> = { Utility: [Building2, C[0]], Generator: [Factory, C[1]], 'C&I consumer': [Plug, C[2]], 'Cross-border': [Globe, C[3]], Trader: [Handshake, '#C2557A'], Captive: [Factory, '#8B6FC0'], Other: [Briefcase, C[4]] }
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
        { label: 'Largest seller', value: fmt(pct(t.parties.seller[0].volume, t.totals.seller[0]), 1), unit: '%', sub: t.parties.seller[0].name }, { label: 'Banking pairs', value: fmt(t.banking.length), sub: 'since 2018' },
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

/* ---------- One trader ---------- */
const NONE = 'None'
const versus = (value: string, others: string): Column<t.Against>[] => [{ key: 'product', label: 'Product' }, { key: 'mine', label: value, unit: '₹/kWh', kind: 'num', digits: 3 }, { key: 'others', label: others, unit: '₹/kWh', kind: 'num', digits: 3 }, { key: 'low', label: 'Lowest month', kind: 'num', digits: 3 }, { key: 'high', label: 'Highest month', kind: 'num', digits: 3 }]
const CLIENT_FILTERS: Filter<t.Client>[] = [{ id: 'status', label: 'New or no longer', of: (c) => c.status, none: 'In both years' }]
const PRODUCT_FILTERS: Filter<{ product: string }>[] = [{ id: 'product', label: 'Product', of: (r) => r.product }]
function Analytics() {
  const [name, setName] = useState('NVVN')
  const [against, setAgainst] = useState(NONE)
  const [left, setLeft] = useState<'activity' | 'share' | 'price' | 'margin'>('activity')
  const [right, setRight] = useState<'buyers' | 'sellers' | 'margins' | 'pairs'>('buyers')
  const wide = useMedia('(min-width: 1280px)'), roomy = useMedia('(min-width: 1700px)')
  const { date } = useWhen(), month = t.monthAt(date), on = date && `, ${monthName(date)}`
  const a = useMemo(() => t.analytics(name), [name]), months = useMemo(() => t.activity(name), [name]), shares = useMemo(() => t.shares(name, month), [name, month]), list12 = useMemo((): { trader: string; volume: number; share: number; margin: number | null }[] => (month === null ? m.licensees : t.league(null, month)), [month])
  const other = against === NONE || against === name ? null : against, theirs = useMemo(() => (other ? { months: t.activity(other), shares: t.shares(other, month), a: t.analytics(other) } : null), [other, month])
  const row = list12.find((l) => l.trader === name), buyers = a.buyerCount, sellers = a.sellerCount
  const lefts = <Segmented label="Compare" value={left} onChange={setLeft} options={[{ value: 'activity', label: 'Months' }, { value: 'share', label: 'Share' }, { value: 'price', label: 'Price' }, { value: 'margin', label: 'Margin' }]} />
  const rights = <Segmented label="Show" value={right} onChange={setRight} options={[{ value: 'buyers', label: 'Buyers' }, { value: 'sellers', label: 'Sellers' }, { value: 'margins', label: 'Margins' }, { value: 'pairs', label: 'Pairs' }]} />
  const list = right === 'sellers' ? a.sellers : a.buyers
  return (
    <PageBody
      filtersInHeader
      filters={<><Select label="Trader" value={name} onChange={setName} options={t.TRADERS.map((v) => ({ value: v, label: v }))} /><Select label="Compare with" value={other ?? NONE} onChange={setAgainst} options={[{ value: NONE, label: 'Compare with none' }, ...t.TRADERS.filter((v) => v !== name).map((v) => ({ value: v, label: `Compare with ${v}` }))]} /></>}
      kpis={[
        { label: 'Traded volume', value: fmt(row?.volume), unit: 'MU', sub: row ? `${ordinal(list12.indexOf(row) + 1)} of ${list12.length}` : 'nothing filed' }, { label: 'Market share', value: fmt(row?.share, 1), unit: '%', sub: other ? `${other} ${fmt(list12.find((l) => l.trader === other)?.share, 1)}%` : undefined }, { label: 'Margin', value: fmt(row?.margin, 3), unit: '₹/kWh' },
        { label: 'Buyers', value: fmt(buyers[0]), sub: `${buyers[1]} new, ${buyers[2]} no longer` }, { label: 'Sellers', value: fmt(sellers[0]), sub: `${sellers[1]} new, ${sellers[2]} no longer` }, { label: 'Largest product', value: shares[0]?.product ?? '—', sub: shares[0] && `${fmt(pct(shares[0].volume, sum(shares.map((s) => s.volume))), 1)}%` },
      ]}
      columns="1fr 1fr"
      panes={[
        { id: 'left', label: 'Trader', node: left === 'activity' ? (
          <Panel title={theirs ? `${name} and ${other}, volume each month` : `${name}, volume each month`} actions={lefts}><Chart key={`${name}${other}`} label="Volume each month" x="month" unit="MU" digits={1} data={theirs ? months.map((r, i) => ({ month: r.month, a: r.total, b: theirs.months[i].total })) : months}
            series={theirs ? [{ key: 'a', name, color: C[0], type: 'bar' }, { key: 'b', name: other!, color: C[1], type: 'bar' }] : shares.map((s) => ({ key: s.product, name: s.product, color: COLORS[s.product], type: 'bar' as const, stack: true }))} /></Panel>
        ) : left === 'share' ? (
          <TablePanel key="share" roomy title={`${name}, share of each product${on}`} actions={lefts} search={false} source={TRADER_SOURCE} rows={shares.map((s) => ({ ...s, place: `${ordinal(s.rank)} of ${s.of}`, theirs: theirs?.shares.find((q) => q.product === s.product)?.share ?? null }))} initialSort={{ key: 'volume', dir: -1 }} columns={[
            { key: 'product', label: 'Product' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%, months filed', kind: 'num', digits: 1, bar: { max: 100, color: (s) => COLORS[s.product] } }, { key: 'place', label: 'Rank' }, ...(other ? [{ key: 'theirs' as const, label: other, unit: '%', kind: 'num' as const, digits: 1 }] : []),
          ]} />
        ) : <TablePanel key={left} roomy title={`${left === 'price' ? 'Sale price' : 'Margin'}, same product and months`} actions={lefts} search={false} source={TRADER_SOURCE} rows={a[left]} columns={versus(name, 'Other traders')} /> },
        { id: 'right', label: 'Clients', node: right === 'margins' ? (
          <TablePanel key="margins" filters={PRODUCT_FILTERS} title="Margin from each buyer" actions={rights} search={roomy} source={TRADER_SOURCE} rows={a.margins} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'name', label: 'Buyer' }, { key: 'product', label: 'Product' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'margin', label: 'Margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} />
        ) : right === 'pairs' ? (
          <TablePanel key="pairs" filters={PRODUCT_FILTERS} title="Repeat pairs" actions={rights} search={roomy} source={TRADER_SOURCE} rows={a.pairs} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'seller', label: 'Seller' }, { key: 'buyer', label: 'Buyer' }, ...(wide ? [{ key: 'product' as const, label: 'Product' }] : []), { key: 'months', label: 'Months', unit: 'of 12', kind: 'num' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }]} />
        ) : (
          <TablePanel key={right} filters={CLIENT_FILTERS} title={`${list.length < a[right === 'buyers' ? 'buyerCount' : 'sellerCount'][0] ? 'Largest ' : ''}${right}`.replace(/^./, (c) => c.toUpperCase())} actions={rights} search={roomy} source={TRADER_SOURCE} rows={list} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'name', label: right === 'buyers' ? 'Buyer' : 'Seller' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, ...(a.compared ? [{ key: 'change' as const, label: 'Change', unit: `MU, ${a.compared} months`, kind: 'signed' as const }, { key: 'status' as const, label: 'Status', kind: 'badge' as const }] : [])]} />
        ) },
      ]}
    />
  )
}

/* ---------- One utility ---------- */
const COMPANY_OPTIONS = { buyer: t.companies.filter((c) => c.side === 'buyer'), seller: t.companies.filter((c) => c.side === 'seller') }
function Utilities() {
  const [side, setSide] = useState<t.Side>('buyer')
  const [id, setId] = useState(COMPANY_OPTIONS.buyer[0].id)
  const [against, setAgainst] = useState(NONE)
  const [left, setLeft] = useState<'months' | 'hours' | 'price' | 'margin'>('months')
  const [right, setRight] = useState<'used' | 'partners' | 'change'>('used')
  const wide = useMedia('(min-width: 1280px)'), roomy = useMedia('(min-width: 1700px)')
  const u = useMemo(() => t.company(id), [id]), other = useMemo(() => (against === NONE || against === id ? null : t.company(against)), [against, id])
  const { date, fits, name: hours } = useWhen(), volumeIn = (c: typeof u) => (date ? c.months[c.months.length - 12 + t.monthAt(date)!].volume : c.volume), slots = u.hours.filter((h) => fits(h.label === 'Round the clock' ? '00:00–24:00' : h.label))
  const options = COMPANY_OPTIONS[side], verb = side === 'buyer' ? 'bought' : 'sold', traders = [...Map.groupBy(u.used, (r) => r.trader)].map(([trader, rows]) => ({ trader, volume: sum(rows.map((r) => r.volume)) })).sort((a, b) => b.volume - a.volume)
  const priced = u.used.filter((r) => r.price !== null), first = u.months.findIndex((r) => r.volume !== null)
  const lefts = <Segmented label="Compare" value={left} onChange={setLeft} options={[{ value: 'months', label: 'Months' }, { value: 'hours', label: 'Hours' }, { value: 'price', label: 'Price' }, { value: 'margin', label: 'Margin' }]} />
  const rights = <Segmented label="Show" value={right} onChange={setRight} options={[{ value: 'used', label: 'Traders' }, { value: 'partners', label: side === 'buyer' ? 'Sellers' : 'Buyers' }, { value: 'change', label: 'What changed' }]} />
  return (
    <PageBody
      filtersInHeader
      filters={<>
        <Segmented label="Side" value={side} onChange={(s) => { setSide(s); setId(COMPANY_OPTIONS[s][0].id); setAgainst(NONE) }} options={[{ value: 'buyer', label: 'Buying' }, { value: 'seller', label: 'Selling' }]} />
        <Select label="Utility" value={id} onChange={setId} options={options.map((c) => ({ value: c.id, label: c.name }))} />
        <Select label="Compare with" value={other ? against : NONE} onChange={setAgainst} options={[{ value: NONE, label: 'Compare with none' }, ...options.filter((c) => c.id !== id).map((c) => ({ value: c.id, label: c.name }))]} />
      </>}
      kpis={[
        { label: `Volume ${verb}`, value: fmt(volumeIn(u), 1), unit: 'MU', sub: other ? `${other.name} ${fmt(volumeIn(other), 1)}` : date ? monthName(date) : m.TRADER_PERIOD }, ...(hours ? [{ label: `Hours ${hours}`, value: mu(sum(slots.map((h) => h.value))), unit: 'MU', sub: 'where hours were filed' }] : []), { label: 'Traders used', value: fmt(traders.length) }, { label: 'Main trader', value: traders[0].trader, sub: `${fmt(pct(traders[0].volume, u.volume), 1)}%` },
        { label: 'Average price', value: priced.length ? fmt(sum(priced.map((r) => r.price! * r.volume)) / sum(priced.map((r) => r.volume)), 2) : '—', unit: priced.length ? '₹/kWh' : undefined }, { label: side === 'buyer' ? 'Repeat sellers' : 'Repeat buyers', value: fmt(new Set(u.partners.map((p) => p.name)).size) },
      ]}
      columns="1fr 1fr"
      panes={[
        { id: 'left', label: 'Utility', node: left === 'months' ? (
          <Panel title={`Volume ${verb} each month`} actions={lefts}><Chart key={id + against} label={`Volume ${verb} each month`} x="month" unit="MU" digits={1} data={u.months.slice(first).map((r, i) => ({ month: r.month, a: r.volume, b: other?.months[first + i].volume ?? null }))} series={other ? [{ key: 'a', name: u.name, color: C[0] }, { key: 'b', name: other.name, color: C[1] }] : [{ key: 'a', name: u.name, color: C[0], type: 'bar' }]} /></Panel>
        ) : left === 'hours' ? <Panel title={`Delivery hours${hours && `, ${hours}`}`} actions={lefts}><BarList unit="MU" items={slots.slice(0, 10)} digits={(v) => (v < 10 ? 2 : 0)} total={sum(u.hours.map((h) => h.value))} /></Panel>
          : <TablePanel key={left} roomy title={`${left === 'price' ? 'Price' : 'Trader margin'}, same product and months`} actions={lefts} search={false} source={TRADER_SOURCE} rows={u[left]} columns={versus('This utility', side === 'buyer' ? 'Other buyers' : 'Other sellers')} /> },
        { id: 'right', label: 'Traders', node: right === 'partners' ? (
          <TablePanel key="partners" filters={PRODUCT_FILTERS} title={side === 'buyer' ? 'Repeat sellers' : 'Repeat buyers'} actions={rights} search={roomy} source={TRADER_SOURCE} rows={u.partners} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'name', label: side === 'buyer' ? 'Seller' : 'Buyer' }, { key: 'trader', label: 'Trader' }, ...(wide ? [{ key: 'product' as const, label: 'Product' }] : []), { key: 'months', label: 'Months', unit: 'of 12', kind: 'num' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }]} />
        ) : right === 'change' ? (
          <TablePanel key="change" filters={PRODUCT_FILTERS} title="Change from a year earlier" actions={rights} search={false} source={TRADER_SOURCE} rows={u.change} initialSort={{ key: 'change', dir: -1 }} columns={[{ key: 'trader', label: 'Trader' }, { key: 'product', label: 'Product' }, { key: 'before', label: 'Before', unit: 'MU', kind: 'num', digits: 1 }, { key: 'now', label: 'Now', unit: 'MU', kind: 'num', digits: 1 }, { key: 'change', label: 'Change', unit: 'MU', kind: 'signed' }]} />
        ) : (
          <TablePanel key="used" filters={PRODUCT_FILTERS} title="Traders used" actions={rights} search={false} source={TRADER_SOURCE} rows={u.used} initialSort={{ key: 'volume', dir: -1 }} columns={[{ key: 'trader', label: 'Trader' }, { key: 'product', label: 'Product' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'margin', label: 'Trader margin', unit: '₹/kWh', kind: 'num', digits: 3 }]} />
        ) },
      ]}
    />
  )
}

/** The Traders pages: who trades, with whom, and at what price and margin. */
export default function MarketTraders({ view }: { view: string }) {
  return view === 'parties' ? <Parties /> : view === 'trader' ? <Analytics /> : view === 'utilities' ? <Utilities /> : <Traders />
}
