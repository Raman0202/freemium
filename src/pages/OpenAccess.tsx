import { useState, type CSSProperties } from 'react'
import { BarList, Segmented } from '../components/index.ts'
import { access, buyers, sellers, type AccessMarket, type Party } from '../data/market-full.ts'
import { PERIOD } from '../data/market.ts'
import { fmt } from '../lib/format.ts'
import { usePhone } from '../lib/hooks.ts'
import { BarRows } from '../mobile/kit.tsx'

/** General network access, and the temporary kind booked for a short time. */
const KINDS: [id: AccessMarket, name: string, color: string][] = [['GNA', 'General Network Access', '#34656D'], ['T-GNA', 'Temporary GNA', '#8B6FC0']]
const ofAll = (id: AccessMarket) => (access.sold[id] / access.energy) * 100

/** The largest parties whose main market is `market`. Their energy counts every market they trade in. */
export const partiesOf = (market: AccessMarket, side: 'buyers' | 'sellers', count: number) => ({ buyers, sellers } as Record<string, Party[]>)[side].filter((p) => p.market === market).slice(0, count)
function TopParties({ market, side }: { market: AccessMarket; side: 'buyers' | 'sellers' }) {
  const phone = usePhone()
  const rows = partiesOf(market, side, 5)
  const color = KINDS.find(([id]) => id === market)![2]
  return phone ? <BarRows rows={rows.map((p) => ({ label: p.name, value: p.energy, text: `${fmt(p.energy, 1)} MU`, color }))} /> : <BarList unit="MU" items={rows.map((p) => ({ label: p.name, value: p.energy, color }))} />
}

export default function OpenAccess() {
  const [market, setMarket] = useState<AccessMarket>('GNA')
  const [side, setSide] = useState<'buyers' | 'sellers'>('buyers')
  return (
    <div className="gna">
      <div className="gna-kinds" role="group" aria-label="Kind of access">{KINDS.map(([id, name, color]) => (
        <button key={id} type="button" aria-pressed={id === market} style={{ '--c': color } as CSSProperties} onClick={() => setMarket(id)}>
          <span><b>{id}</b>{name}</span><strong>{fmt(access.sold[id])} <small>MU</small></strong><small>{fmt(ofAll(id), 1)}% of open access</small>
        </button>
      ))}</div>
      <div className="home-row"><p>Largest {side}, mainly on {market}<small>{PERIOD}</small></p><Segmented label="Side" value={side} onChange={setSide} options={[{ value: 'buyers', label: 'Buyers' }, { value: 'sellers', label: 'Sellers' }]} /></div>
      <TopParties market={market} side={side} />
    </div>
  )
}
