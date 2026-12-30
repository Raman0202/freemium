import { type CSSProperties } from 'react'
import { C, Segmented } from '../components/index.ts'
import { utilityMoves, type Side } from '../data/market-details.ts'
import { accessDays } from '../data/market-full.ts'
import { fmt, fmtSigned, sum } from '../lib/format.ts'
import { REGION_COLOR } from './Supply.tsx'

const MOVES = { buyer: utilityMoves('buyer'), seller: utilityMoves('seller') }

/** The utilities whose scheduled drawal, or injection, moved most from the day before. */
export default function Drivers({ side, onSide }: { side: Side; onSide: (s: Side) => void }) {
  const all = MOVES[side], rows = all.slice(0, 5), most = Math.abs(rows[0].by) || 1
  return (
    <div className="home-stack">
      <div className="home-row"><p>{fmt(sum(all.map((r) => r.to)))} MU on {accessDays.at(-1)!.day}, all utilities<small>{fmtSigned(sum(all.map((r) => r.by)), 1)} MU on the day before</small></p><Segmented label="Drawal or injection" value={side} onChange={onSide} options={[{ value: 'buyer', label: 'Drawal' }, { value: 'seller', label: 'Injection' }]} /></div>
      <ul className="drivers">{rows.map((r) => (
        <li key={r.name} style={{ '--c': r.by < 0 ? C[1] : C[0] } as CSSProperties}>
          {r.region && <span className="region-tag" style={{ '--c': REGION_COLOR[r.region] } as CSSProperties}>{r.region}</span>}
          <p title={r.name}><b>{r.name}</b><small>{fmt(r.to, 1)} MU</small></p>
          <div aria-hidden><i style={{ width: `${(Math.abs(r.by) / most) * 50}%`, [r.by < 0 ? 'right' : 'left']: '50%' }} /></div>
          <strong>{fmtSigned(r.by, 1)}<small>{r.pct === null ? 'from zero' : `${fmtSigned(r.pct, 0)}%`}</small></strong>
        </li>
      ))}</ul>
    </div>
  )
}
