import type { CSSProperties } from 'react'
import { buyers, sellers, type Party } from '../data/market-full.ts'
import { fmt, sum } from '../lib/format.ts'
import { REGION_COLOR } from './Supply.tsx'

const SHOWN = 6, MOST = Math.max(buyers[0].energy, sellers[0].energy)
const top5 = (rows: Party[]) => fmt(sum(rows.slice(0, 5).map((p) => p.share)), 1)
const Side = ({ name, rows }: { name: string; rows: Party[] }) => (
  <section aria-label={name}>
    <header><h3>{name}<small>{fmt(rows.length)} in all</small></h3><p>Top 5 hold <b>{top5(rows)}%</b></p></header>
    <ol>{rows.slice(0, SHOWN).map((p) => (
      <li key={p.name} title={`${p.name}: ${fmt(p.energy)} MU, ${fmt(p.share, 1)}% of all ${name.toLowerCase()}`}>
        <span className="region-tag" style={{ '--c': p.region ? REGION_COLOR[p.region] : undefined } as CSSProperties}>{p.region ?? '—'}</span>
        <div><i aria-hidden style={{ width: `${(p.energy / MOST) * 100}%` }} /><span>{p.name}</span></div>
        <b>{fmt(p.energy)}</b><small>{fmt(p.share, 1)}%</small>
      </li>
    ))}</ol>
  </section>
)

/** The largest open access buyers and sellers, all markets together, with bars on one scale. Loaded apart from the page, as the lists are long. */
export default function TopParties() {
  return <div className="top-parties"><Side name="Buyers" rows={buyers} /><Side name="Sellers" rows={sellers} /></div>
}
