import { useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Building2, ChartPie, Coins, Gavel, IndianRupee, MapPin, Scale, TrendingDown, TrendingUp, Trophy, Users, Zap } from 'lucide-react'
import { BuyersSellers, C, FlowChart, MarketTable, Overview, PageBody, PaidOnly, Panel, Segmented, ShareMap, TablePanel } from '../components/index.ts'
import * as d from '../data/index.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'

export const EX_COLOR = { IEX: C[0], PXIL: C[1], HPX: C[2] }
type Ex = (typeof d.EXCHANGES)[number]
export const weighted = (rows: { cleared: number; price: number }[]) => sum(rows.map((r) => r.cleared * r.price)) / sum(rows.map((r) => r.cleared))
export const RANKED = d.traders.toSorted((a, b) => b.volume - a.volume)
export const REGION_NET = d.REGIONS.map((r) => {
  const areas = d.bidAreas.filter((x) => x.region === r), buy = sum(areas.map((x) => x.buy)), sell = sum(areas.map((x) => x.sell))
  return { label: d.REGION_NAME[r], net: sell - buy }
}).sort((a, b) => b.net - a.net)

const TABLE_POINTS = ['Search and sort every row', 'Download as CSV']

/** Volume by market, or by each product. `only` shows a single exchange. */
function MarketVolumes({ by, only }: { by: 'market' | 'product'; only?: Ex }) {
  const shown = only ? [only] : [...d.EXCHANGES]
  const rows = [...Map.groupBy(d.products, (r) => r[by])].map(([key, rs]) => {
    const codes = [...new Set(rs.map((r) => r.product))]
    return { label: key, code: by === 'product' ? rs[0].market : codes.length > 1 ? `${codes.length} products` : codes[0], values: shown.map((e) => sum(rs.filter((r) => r.exchange === e).map((r) => r.cleared))) }
  })
  return <MarketTable first="Cleared volume, MU" rows={rows} exchanges={shown.map((e) => ({ name: e, color: EX_COLOR[e] }))} />
}
const TraderShares = () => <ShareMap name="% of traded volume" top={5} items={RANKED.map((t) => ({ label: t.trader, value: t.share }))} />
function EntitySides({ rows }: { rows: typeof d.entities }) {
  const side = (sign: 1 | -1) => rows.filter((e) => e.net * sign > 0).map((e) => ({ label: e.entity, note: e.state, value: e.net * sign })).sort((a, b) => b.value - a.value).slice(0, 5)
  return <BuyersSellers unit="MU" buyers={side(-1)} sellers={side(1)} />
}
export const RegionFlows = () => <FlowChart unit="MU" left="Seller region" right="Buyer region" nodes={[...d.REGIONS, 'Exchange']} neutral="Exchange" flows={d.regionFlows} />

export function Products() {
  const [ex, setEx] = useState<Ex | 'All'>('All')
  const rows = ex === 'All' ? d.products : d.products.filter((p) => p.exchange === ex)
  const cleared = sum(rows.map((r) => r.cleared))
  const top = rows.reduce((a, b) => (b.cleared > a.cleared ? b : a))
  return (
    <PageBody
      filtersInHeader
      filters={<Segmented label="Power exchange" value={ex} onChange={setEx} options={[{ value: 'All', label: 'All markets' }, ...d.EXCHANGES.map((e) => ({ value: e, label: e }))]} />}
      kpis={[
        { icon: Zap, label: 'Cleared volume', value: fmt(cleared, 1), unit: 'MU' },
        { icon: IndianRupee, label: 'Weighted average price', value: fmt(weighted(rows), 2), unit: '₹/kWh' },
        { icon: Gavel, label: 'Purchase bids', value: fmt(sum(rows.map((r) => r.buy)), 1), unit: 'MU' },
        { icon: Trophy, label: 'Highest volume product', value: top.product, sub: `${fmt(top.cleared, 1)} MU on ${top.exchange}` },
      ]}
      panes={[
        { id: 'chart', label: 'Volume', node: <Panel title="Product-wise cleared volume"><MarketVolumes by="product" only={ex === 'All' ? undefined : ex} /></Panel> },
        { id: 'table', label: 'Products', node: (
          <PaidOnly title="All products, bids and prices" points={TABLE_POINTS}>
            <TablePanel title="Products" rows={rows} initialSort={{ key: 'cleared', dir: -1 }} columns={[
              { key: 'product', label: 'Product' }, { key: 'market', label: 'Market' }, { key: 'exchange', label: 'Exchange', kind: 'mono' }, { key: 'buy', label: 'Purchase bid', unit: 'MU', kind: 'num', digits: 2 }, { key: 'sell', label: 'Sell bid', unit: 'MU', kind: 'num', digits: 2 }, { key: 'cleared', label: 'Cleared volume', unit: 'MU', kind: 'num', digits: 2 }, { key: 'price', label: 'Price', unit: '₹/kWh', kind: 'num', digits: 2 },
            ]} />
          </PaidOnly>
        ) },
      ]}
    />
  )
}

export function Traders() {
  const total = sum(RANKED.map((t) => t.volume))
  return (
    <PageBody
      kpis={[
        { icon: Zap, label: 'Traded volume', value: fmt(total), unit: 'MU' },
        { icon: Users, label: 'Trading licensees', value: fmt(RANKED.length) },
        { icon: ChartPie, label: 'Share of top 5', value: fmt(sum(RANKED.slice(0, 5).map((t) => t.share)), 1), unit: '%' },
        { icon: Coins, label: 'Average trading margin', value: fmt(sum(RANKED.map((t) => t.margin * t.volume)) / total, 2), unit: 'paise/kWh' },
      ]}
      panes={[
        { id: 'share', label: 'Market share', node: <Panel title="Market share"><TraderShares /></Panel> },
        { id: 'table', label: 'Licensees', node: (
          <PaidOnly title="All licensees, prices and margins" points={TABLE_POINTS}>
            <TablePanel title="Trading licensees" rows={d.traders} initialSort={{ key: 'volume', dir: -1 }} columns={[
              { key: 'trader', label: 'Trader' }, { key: 'category', label: 'Licence' }, { key: 'volume', label: 'Volume', unit: 'MU', kind: 'num', digits: 1 }, { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'price', label: 'Sale price', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'margin', label: 'Margin', unit: 'paise/kWh', kind: 'num', digits: 2 }, { key: 'change', label: 'Change', unit: '% vs previous day', kind: 'signed' },
            ]} />
          </PaidOnly>
        ) },
      ]}
    />
  )
}

export function Entities() {
  const [side, setSide] = useState<'all' | 'buy' | 'sell'>('all')
  const rows = d.entities.filter((e) => side === 'all' || (side === 'buy' ? e.net < 0 : e.net > 0))
  return (
    <PageBody
      filtersInHeader
      filters={<Segmented label="Position" value={side} onChange={setSide} options={[{ value: 'all', label: 'All entities' }, { value: 'buy', label: 'Net buyers' }, { value: 'sell', label: 'Net sellers' }]} />}
      kpis={[
        { icon: Building2, label: 'Entities', value: fmt(rows.length) },
        { icon: ArrowDownToLine, label: 'Purchase', value: fmt(sum(rows.map((r) => r.buy ?? 0)), 1), unit: 'MU' },
        { icon: ArrowUpFromLine, label: 'Sale', value: fmt(sum(rows.map((r) => r.sell ?? 0)), 1), unit: 'MU' },
        { icon: Scale, label: 'Net position', value: fmtSigned(sum(rows.map((r) => r.net))), unit: 'MU', sub: 'Sale minus purchase' },
      ]}
      panes={[
        { id: 'chart', label: 'Net position', node: <Panel title="Top net buyers and net sellers"><EntitySides rows={rows} /></Panel> },
        { id: 'table', label: 'Entities', node: (
          <PaidOnly title="All entities, volumes and prices" points={TABLE_POINTS}>
            <TablePanel title="Entities" rows={rows} initialSort={{ key: 'buy', dir: -1 }} columns={[
              { key: 'entity', label: 'Entity' }, { key: 'type', label: 'Type' }, { key: 'state', label: 'State' }, { key: 'buy', label: 'Purchase', unit: 'MU', kind: 'num', digits: 1 }, { key: 'sell', label: 'Sale', unit: 'MU', kind: 'num', digits: 1 }, { key: 'net', label: 'Net', unit: 'MU', kind: 'signed' }, { key: 'price', label: 'Average price', unit: '₹/kWh', kind: 'num', digits: 2 },
            ]} />
          </PaidOnly>
        ) },
      ]}
    />
  )
}

export function RegionMarket() {
  const rows = d.bidAreas
  const p = rows.toSorted((a, b) => b.price - a.price)
  return (
    <PageBody
      kpis={[
        { icon: MapPin, label: 'Bid areas', value: fmt(rows.length) },
        { icon: TrendingUp, label: 'Highest ACP', value: fmt(p[0].price, 2), unit: '₹/kWh', sub: p[0].area },
        { icon: TrendingDown, label: 'Lowest ACP', value: fmt(p.at(-1)!.price, 2), unit: '₹/kWh', sub: p.at(-1)!.area },
        { icon: Trophy, label: 'Highest net sale', value: REGION_NET[0].label, sub: `${fmtSigned(REGION_NET[0].net)} MU` },
      ]}
      panes={[
        { id: 'chart', label: 'Flows', node: <Panel title="Region to Region" unit="MU"><RegionFlows /></Panel> },
        { id: 'table', label: 'Bid areas', node: (
          <PaidOnly title="All bid areas and prices" points={TABLE_POINTS}>
            <TablePanel title="Bid areas" rows={rows} initialSort={{ key: 'area', dir: 1 }} columns={[
              { key: 'area', label: 'Bid area' }, { key: 'regionName', label: 'Region' }, { key: 'buy', label: 'Purchase', unit: 'MU', kind: 'num', digits: 1 }, { key: 'sell', label: 'Sale', unit: 'MU', kind: 'num', digits: 1 }, { key: 'net', label: 'Net', unit: 'MU', kind: 'signed' }, { key: 'price', label: 'Area clearing price (ACP)', unit: '₹/kWh', kind: 'num', digits: 2 },
            ]} />
          </PaidOnly>
        ) },
      ]}
    />
  )
}

export function MarketMonitoring() {
  const top = d.bidAreas.reduce((a, b) => (b.price > a.price ? b : a))
  return (
    <Overview
      kpis={[
        { icon: Zap, label: 'Cleared volume', value: fmt(sum(d.products.map((r) => r.cleared)), 1), unit: 'MU' },
        { icon: IndianRupee, label: 'Weighted average price', value: fmt(weighted(d.products), 2), unit: '₹/kWh' },
        { icon: Users, label: 'Volume traded by licensees', value: fmt(sum(RANKED.map((t) => t.volume))), unit: 'MU', sub: `${RANKED.length} traders` },
        { icon: Building2, label: 'Entities', value: fmt(d.entities.length), sub: 'buyers and sellers' },
        { icon: TrendingUp, label: 'Highest ACP', value: fmt(top.price, 2), unit: '₹/kWh', sub: top.area },
      ]}
      columns="1fr 1fr" areas={['products traders', 'entities region']}
      panels={[
        { id: 'products', title: 'All Products and Markets', node: <MarketVolumes by="market" />, View: Products },
        { id: 'traders', title: 'Traders', node: <TraderShares />, View: Traders },
        { id: 'entities', title: 'Entities', node: <EntitySides rows={d.entities} />, View: Entities },
        { id: 'region', title: 'Region to Region', unit: 'MU', node: <RegionFlows />, View: RegionMarket },
      ]}
    />
  )
}
