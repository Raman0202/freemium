import { useState, type CSSProperties } from 'react'
import { ArrowLeftRight, CalendarClock, Map as MapIcon, Zap, type LucideIcon } from 'lucide-react'
import { C, Chart, InDialogHeader, Overview, PageBody, PageMenu, Segmented, TablePanel } from '../components/index.ts'
import * as d from '../data/index.ts'
import { avg, blockTime, fmt, fmtSigned } from '../lib/format.ts'
import { useFullPage } from '../lib/hooks.ts'
import { SECTIONS } from '../nav.ts'

type Row = (typeof d.prices)['DAM'][number]
export const MARKET_COLOR: Record<d.Market, string> = { DAM: C[1], RTM: C[2] }
const MARKET_NAME: Record<d.Market, string> = { DAM: 'Day-ahead market (DAM)', RTM: 'Real-time market (RTM)' }
const tint = (color: string) => ({ '--c': color }) as CSSProperties

/** Places the day's 96 rows on the block axis. */
const onBlocks = <R extends object>(rows: R[]) => rows.map((r, i) => ({ ...r, block: i + 1, title: `Block ${i + 1}, ${blockTime(i)}–${blockTime(i + 1)}` }))
export const PriceChart = ({ market, rows }: { market: d.Market; rows: Row[] }) => (
  <Chart label={`${market} price forecast`} xName="Time block (15 min each)" yName="Price" data={onBlocks(rows).map((r) => ({ ...r, band: [r.low, r.high] }))} x="block" unit="₹/kWh" digits={2} domain={[0, d.PRICE_CAP]} ticks={[0, 2, 4, 6, 8, 10]} refY={{ y: d.PRICE_CAP, label: 'Price cap ₹10' }}
    series={[{ key: 'band', name: 'Forecast range', color: MARKET_COLOR[market], type: 'band' }, { key: 'forecast', name: 'Forecast', color: MARKET_COLOR[market] }, { key: 'previous', name: 'Previous day MCP', color: C[0], dashed: true }]} />
)

const MarketSection = ({ market }: { market: d.Market }) => (
  <section style={tint(MARKET_COLOR[market])}><h3>{MARKET_NAME[market]}</h3><PriceChart market={market} rows={d.prices[market]} /></section>
)

/** DAM and RTM prices, and what is worked out from them. */
export function CapabilityFlow() {
  const mean = (m: d.Market) => fmt(avg(d.prices[m].map((r) => r.forecast)), 2)
  const node = (name: string, Icon: LucideIcon, color: string, includes: string[], average?: string) => (
    <li style={tint(color)}>
      <h3><i aria-hidden><Icon size={18} strokeWidth={1.75} /></i>{name}</h3>
      {average && <p><strong>{average}</strong> ₹/kWh average</p>}
      <ul>{includes.map((t) => <li key={t}>{t}</li>)}</ul>
    </li>
  )
  return (
    <div className="flow">
      <ul aria-label="Price forecasts">
        {node('Day-ahead price (DAM)', CalendarClock, C[1], ['Day-ahead demand forecast', 'Generation schedule', 'Dispatch schedule', 'MOD and bids'], mean('DAM'))}
        {node('Real-time price (RTM)', Zap, C[2], ['Intraday demand forecast', 'Revised generation schedule', 'Schedule revision', 'MOD and bids'], mean('RTM'))}
      </ul>
      <div className="flow-link" aria-hidden><i /><i /></div>
      <ul aria-label="Derived from DAM and RTM prices">
        {node('DAM–RTM spread', ArrowLeftRight, C[0], ['Block-wise spread', 'Maximum spread blocks', 'DAM and RTM volume split', 'Bid price guidance'], fmtSigned(avg(d.spread.map((x) => x.spread)), 2))}
        {node('Area clearing price (ACP) and market splitting', MapIcon, '#7C3AED', ['Bid area-wise ACP', 'Transmission corridor congestion', 'Time blocks with market splitting', 'ACP difference between bid areas'])}
      </ul>
    </div>
  )
}

/** Full view of one market, with a toggle for the other. `open` is the linked id: dam or rtm. */
export function Forecast({ open }: { open: string }) {
  const page = useFullPage() // there the menu row switches between the two
  const [market, setMarket] = useState<d.Market>(open === 'rtm' ? 'RTM' : 'DAM')
  const [res, setRes] = useState<'15' | '60'>('15')
  const blocks = d.prices[market]
  const size = res === '15' ? 1 : 4 // blocks per row
  const rows = (size === 1 ? blocks : d.hourly(blocks)).map((r, i) => ({
    ...r, slot: size === 1 ? `Block ${i + 1}` : `Blocks ${i * size + 1}–${(i + 1) * size}`, hours: `${blockTime(i * size)}–${blockTime((i + 1) * size)}`,
  }))
  const f = rows.map((r) => r.forecast)
  const max = rows[f.indexOf(Math.max(...f))], min = rows[f.indexOf(Math.min(...f))]
  const mean = avg(f), change = mean - avg(rows.map((r) => r.previous))
  const color = MARKET_COLOR[market], soft = `color-mix(in srgb, ${color} 45%, #fff)`
  return (
    <>
    {!page && <InDialogHeader><Segmented label="Market" value={market} onChange={setMarket} options={[{ value: 'DAM', label: 'DAM' }, { value: 'RTM', label: 'RTM' }]} /></InDialogHeader>}
    <PageBody
      filtersBelow
      filters={<>
        <ul className="legend range-key"><li><i style={{ color: soft }} />Forecast range</li><li><i className="mark" />Forecast</li></ul>
        <Segmented label="Resolution" value={res} onChange={setRes} options={[{ value: '15', label: '15 min' }, { value: '60', label: 'Hourly' }]} />
      </>}
      kpis={[
        { label: `Average ${market} price`, value: fmt(mean, 2), unit: '₹/kWh', sub: `${fmtSigned(change, 2)} vs previous day` },
        { label: 'Maximum price', value: fmt(max.forecast, 2), unit: '₹/kWh', sub: `${max.slot}, ${max.hours}` },
        { label: 'Minimum price', value: fmt(min.forecast, 2), unit: '₹/kWh', sub: `${min.slot}, ${min.hours}` },
        { label: 'Evening peak (18:00–22:00)', value: fmt(avg(blocks.slice(72, 88).map((r) => r.forecast)), 2), unit: '₹/kWh' },
      ]}
      panes={[
        { id: 'blocks', label: 'Blocks', node: (
          <div className="price-table"><TablePanel key={market + res} roomy title={`${market} ${res === '15' ? 'block-wise' : 'hourly'} forecast`} search={false} rows={rows} columns={[
            { key: 'slot', label: 'Time block' }, { key: 'hours', label: 'Time (IST)' },
            { key: 'forecast', label: 'Forecast', unit: '₹/kWh', kind: 'num', digits: 2, bar: { max: d.PRICE_CAP, span: (r) => [r.low, r.high], mark: (r) => r.forecast, color: () => soft } }, { key: 'low', label: 'Low', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'high', label: 'High', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'previous', label: 'Previous day MCP', unit: '₹/kWh', kind: 'num', digits: 2 }, { key: 'change', label: 'Change vs previous day', unit: '₹/kWh', kind: 'signed', digits: 2 },
          ]} /></div>
        ) },
      ]}
    />
    </>
  )
}

const VIEWS = SECTIONS.find((s) => s.id === 'price')!.views.map((v) => ({ value: v.id, label: v.label, icon: v.icon }))

export function PriceForecast() {
  const [dam, rtm] = (['DAM', 'RTM'] as const).map((m) => d.prices[m].map((r) => r.forecast))
  const at = (a: number[], v: number) => `at ${blockTime(a.indexOf(v))}`
  const damMax = Math.max(...dam), rtmMax = Math.max(...rtm)
  return (
    <Overview
      kpis={[
        { label: 'Average DAM price', value: fmt(avg(dam), 2), unit: '₹/kWh' },
        { label: 'Maximum DAM price', value: fmt(damMax, 2), unit: '₹/kWh', sub: at(dam, damMax) },
        { label: 'Average RTM price', value: fmt(avg(rtm), 2), unit: '₹/kWh' },
        { label: 'Maximum RTM price', value: fmt(rtmMax, 2), unit: '₹/kWh', sub: at(rtm, rtmMax) },
        { label: 'Average spread', value: fmtSigned(avg(rtm) - avg(dam), 2), unit: '₹/kWh', sub: 'RTM minus DAM' },
      ]}
      columns="2fr 1fr" areas={['dam other']}
      menu={(open, setOpen) => <PageMenu value={open} onOpen={setOpen} options={VIEWS} />}
      panels={[
        { id: 'dam', alias: ['rtm'], title: 'Price Forecast', node: <div className="markets"><MarketSection market="DAM" /><MarketSection market="RTM" /></div>, View: Forecast },
        { id: 'other', title: 'DAM–RTM Spread and Market Splitting', node: <CapabilityFlow /> },
      ]}
    />
  )
}
