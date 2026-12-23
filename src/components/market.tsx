import type { CSSProperties } from 'react'
import { ResponsiveContainer, Treemap } from 'recharts'
import { MAP_VIEWBOX, STATE_PATHS } from '../data/india-map.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { C, Legend } from './charts.tsx'

/** Volume of each market on each exchange, largest first, with totals both ways. `values` follow the order of `exchanges`. */
export function MarketTable({ rows, exchanges, first }: { rows: { label: string; code: string; values: number[] }[]; exchanges: { name: string; color: string }[]; /** Heading of the first column. */ first: string }) {
  const lines = rows.map((r) => ({ ...r, total: sum(r.values) })).sort((a, b) => b.total - a.total)
  const several = exchanges.length > 1
  return (
    <div className="chart">
      <table className="market-table">
        <thead><tr><th>{first}</th>{exchanges.map((e) => <th key={e.name}><i aria-hidden style={{ background: e.color }} />{e.name}</th>)}{several && <th>Total</th>}</tr></thead>
        <tbody>{lines.map((r) => (
          <tr key={r.label}>
            <th scope="row"><span>{r.label}</span>{r.code !== r.label && <small>{r.code}</small>}</th>
            {r.values.map((v, i) => <td key={exchanges[i].name}>{fmt(v, 1)}</td>)}
            {several && <td><b>{fmt(r.total, 1)}</b></td>}
          </tr>
        ))}</tbody>
        <tfoot><tr><th scope="row">Total</th>{exchanges.map((e, i) => <td key={e.name}>{fmt(sum(rows.map((r) => r.values[i])), 1)}</td>)}{several && <td>{fmt(sum(lines.map((r) => r.total)), 1)}</td>}</tr></tfoot>
      </table>
    </div>
  )
}

type Tile = { x: number; y: number; width: number; height: number; depth: number; index: number; label: string; value: number; top: number }
function ShareTile({ x, y, width, height, depth, index, label, value, top }: Partial<Tile>) {
  if (depth !== 1 || width! < 4 || height! < 4) return null
  return (
    <foreignObject x={x! + 1} y={y! + 1} width={width! - 2} height={height! - 2}>
      <div className={index! < top! ? 'tile lead' : 'tile'} title={`${label}: ${fmt(value!, 1)}%`}>
        {width! > 34 && height! > 20 && <b>{fmt(value!, 1)}%</b>}
        {width! > 52 && height! > 52 && <span>{label}</span>}
      </div>
    </foreignObject>
  )
}
/** Every share as an area of one rectangle, with the `top` largest picked out. `items` must be sorted, largest first. */
export function ShareMap({ items, name, top }: { items: { label: string; value: number }[]; name: string; top: number }) {
  return (
    <div className="chart">
      <div className="chart-top"><span>{name}</span><Legend series={[{ name: `Top ${top}`, color: C[0], type: 'bar' }, { name: 'Others', color: '#A6C6CA', type: 'bar' }]} /></div>
      <div className="chart-plot" role="img" aria-label={`${name}. ${items.map((i) => `${i.label} ${fmt(i.value, 1)}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%"><Treemap data={items} dataKey="value" nameKey="label" isAnimationActive={false} content={<ShareTile top={top} />} /></ResponsiveContainer>
      </div>
    </div>
  )
}

export type SideItem = { label: string; note: string; value: number }
/** Largest net buyers and net sellers in two lists on one scale. A side with nobody in it is left out. */
export function BuyersSellers({ buyers, sellers, unit }: { buyers: SideItem[]; sellers: SideItem[]; unit: string }) {
  const max = Math.max(...[...buyers, ...sellers].map((i) => i.value)) || 1
  const sides = [{ title: 'Top net buyers', help: 'Purchase minus sale', items: buyers, color: C[1] }, { title: 'Top net sellers', help: 'Sale minus purchase', items: sellers, color: C[0] }].filter((s) => s.items.length)
  return (
    <div className="sides">{sides.map((s) => (
      <section key={s.title} style={{ '--c': s.color } as CSSProperties}>
        <header><h3>{s.title}</h3><small>{s.help}</small><em>{unit}</em></header>
        <ol>{s.items.map((i) => (
          <li key={i.label}>
            <p title={`${i.label}, ${i.note}`}><span>{i.label}</span><small>{i.note}</small><b>{fmt(i.value, 1)}</b></p>
            <div aria-hidden><i style={{ width: `${(i.value / max) * 100}%` }} /></div>
          </li>
        ))}</ol>
      </section>
    ))}</div>
  )
}

export type RegionNet = { id: string; label: string; buy: number; sell: number; net: number; /** Label position in the map's own units. */ at: [number, number] }
/** India by region: teal sells, orange buys, and a stronger colour is a bigger net position. */
export function RegionMap({ regions, regionOf, unit }: { regions: RegionNet[]; regionOf: (state: string) => string | undefined; unit: string }) {
  const max = Math.max(...regions.map((r) => Math.abs(r.net))) || 1
  const color = (r?: RegionNet) => (r ? `color-mix(in srgb, ${r.net < 0 ? C[1] : C[0]} ${20 + (Math.abs(r.net) / max) * 80}%, #fff)` : '#EEF1F5')
  return (
    <div className="chart">
      <div className="chart-top"><span>Sold minus bought ({unit})</span><Legend series={[{ name: 'Sells more', color: C[0], type: 'bar' }, { name: 'Buys more', color: C[1], type: 'bar' }]} /></div>
      <div className="region-map">
        <svg viewBox={MAP_VIEWBOX} aria-hidden>
          {Object.entries(STATE_PATHS).map(([s, path]) => <path key={s} d={path} fill={color(regions.find((r) => r.id === regionOf(s)))} />)}
          {regions.map((r) => <text key={r.id} x={r.at[0]} y={r.at[1]}>{fmtSigned(r.net, 0)}</text>)}
        </svg>
        <ul>{regions.map((r) => (
          <li key={r.id} style={{ '--c': color(r) } as CSSProperties}>
            <b>{r.label}</b><strong>{r.net < 0 ? 'Buys' : 'Sells'} {fmt(Math.abs(r.net), 1)} more</strong>
            <small>Bought {fmt(r.buy)}, sold {fmt(r.sell)}</small>
          </li>
        ))}</ul>
      </div>
    </div>
  )
}
