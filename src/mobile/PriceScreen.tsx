import { useState } from 'react'
import { C, Segmented } from '../components/index.ts'
import * as d from '../data/index.ts'
import { avg, blockTime, fmt, fmtSigned } from '../lib/format.ts'
import { CapabilityFlow } from '../pages/Price.tsx'
import { BlockLine, Card, DayChart, Hero, StatGrid, useScrub } from './kit.tsx'

const two = (v: number) => fmt(v, 2)
const maxAt = (v: number[]) => { const m = Math.max(...v); return { value: m, at: v.indexOf(m) } }
const minAt = (v: number[]) => { const m = Math.min(...v); return { value: m, at: v.indexOf(m) } }
const SPREAD = d.spread.map((s) => s.spread), SPREAD_MAX = Math.ceil(Math.max(...SPREAD.map(Math.abs)) * 2) / 2

/** Price Forecast on phones: a price for each block, under the finger. */
export function PriceScreen() {
  const scrub = useScrub()
  const [market, setMarket] = useState<d.Market>('DAM')
  const rows = d.prices[market], f = rows.map((r) => r.forecast)
  const max = maxAt(f), min = minAt(f)
  const color = market === 'DAM' ? C[1] : C[0]
  return (
    <>
      <Hero label={market === 'DAM' ? 'Day-ahead price forecast' : 'Real-time price forecast'} value={f[scrub.at]} show={two} snap={scrub.pinned} unit="₹/kWh" line={<BlockLine scrub={scrub} />}
        tools={<Segmented label="Market" value={market} onChange={setMarket} options={[{ value: 'DAM', label: 'DAM' }, { value: 'RTM', label: 'RTM' }]} />}>
        <DayChart label={`${market} price`} unit="₹/kWh" digits={2} ticks={[0, 2.5, 5, 7.5, d.PRICE_CAP]} scrub={scrub} extremes height={240}
          traces={[{ name: 'Previous day', color: C[4], values: rows.map((r) => r.previous), dashed: true }, { name: 'Forecast', color, values: f, band: rows.map((r) => [r.low, r.high]) }]} />
      </Hero>
      <Card title="Block-wise forecast">
        <StatGrid items={[
          { label: 'Average', value: fmt(avg(f), 2), unit: '₹/kWh', sub: `${fmtSigned(avg(f) - avg(rows.map((r) => r.previous)), 2)} vs previous day` },
          { label: 'Evening peak', value: fmt(avg(f.slice(72, 88)), 2), unit: '₹/kWh', sub: '18:00–22:00' },
          { label: 'Maximum', value: fmt(max.value, 2), unit: '₹/kWh', sub: `at ${blockTime(max.at)}` },
          { label: 'Minimum', value: fmt(min.value, 2), unit: '₹/kWh', sub: `at ${blockTime(min.at)}` },
        ]} />
      </Card>
      <Card title="DAM–RTM spread" unit="₹/kWh">
        <DayChart label="RTM minus DAM price" unit="₹/kWh" digits={2} ticks={[-SPREAD_MAX, 0, SPREAD_MAX]} scrub={scrub} height={170} traces={[{ name: 'RTM minus DAM', color: C[0], below: C[1], values: SPREAD, bars: true }]} />
      </Card>
      <Card title="DAM–RTM Spread and Market Splitting"><CapabilityFlow /></Card>
    </>
  )
}
