/** One utility across the four sources of Market Monitoring: trader filings, banking, schedules and reverse auctions. Each names it in its own way. */
import { sum } from '../lib/format.ts'
import * as x from './market-details.ts'
import * as f from './market-full.ts'
import * as t from './market-traders.ts'

/** "Punjab State Power Corporation", "Punjab State Power Corp. Ltd" and "Punjab State Power" are one utility. */
const plain = (name: string) => name.toLowerCase().replace(/\b(company|corporation|corp|co|ltd|limited|pvt)\b/g, '').replace(/[^a-z0-9]/g, '')
const LISTED = new Map(f.utilities.map((u) => [plain(u.utility), u.utility]))
/** Its names in the auctions. */
const IN_AUCTIONS: Record<string, string[]> = {
  'Damodar Valley Corporation': ['DVC'], 'Rajasthan Urja Vikas Services': ['RUVITL', 'RUVNL'], 'Chattisgarh State Power Distribution Company': ['CSPDCL'], 'Himachal Pradesh State Electricity Board': ['HPSEBL'], 'Tamil Nadu Generation and Distribution Corporation': ['TANGEDCO'],
  'Gujarat Urja Vikas Nigam': ['GUVNL'], 'Noida Power Company': ['Noida Power'], 'Bihar State Power Holding Company': ['BSPHCL'], 'Central Railway': ['Central Railway'], 'BSES Rajdhani Power': ['BRPL'], 'Government of Puducherry': ['Puducherry ED'], 'Andhra Pradesh Central Power Distribution': ['APCPDCL'],
  'Maharashtra State Electricity Distribution Company': ['MSEDCL'], Msedcl: ['MSEDCL'], 'Electricity Department Government of Goa': ['Goa ED'], 'West Bengal State Electricity Distribution Company': ['WBSEDCL'], WBSEDCL: ['WBSEDCL'], 'Kerala State Electricity Board': ['KSEBL'], CESC: ['CESC'], 'Torrent Power': ['Torrent Power'],
  'Adani Electricity Mumbai': ['AEML'], 'Uttarakhand Power Corporation': ['UPCL'], 'Uttar Pradesh Power Corporation': ['UPPCL'], 'Punjab State Power Corporation': ['PSPCL'], 'Tata Power Delhi Distribution': ['TPDDL'],
}
/** The state its schedules are listed under. */
const stateOf = (name: string, state: string | null) => (name === 'Damodar Valley Corporation' ? 'DVC' : state === 'Jammu & Kashmir' ? 'J&K and Ladakh' : state)

export type Path = { /** The seller, or the buyer. Null for the rest, which the list of repeat parties does not name. */ party: string | null; trader: string; product: string; volume: number; /** Of the 12. */ months: number | null; margin: number | null }
/** Every MU the traders filed, by party, trader and product. */
export const pathsOf = (u: ReturnType<typeof t.company>): Path[] => u.used.flatMap((r) => {
  const known = u.partners.filter((p) => p.trader === r.trader && p.product === r.product), rest = r.volume - sum(known.map((p) => p.volume))
  return [...known.map((p): Path => ({ party: p.name, trader: p.trader, product: p.product, volume: p.volume, months: p.months, margin: p.margin })), ...(rest > 0.01 ? [{ party: null, trader: r.trader, product: r.product, volume: rest, months: null, margin: r.margin }] : [])]
})

/** `id` is that of a company in market-traders.ts. */
export function utilityPath(id: string) {
  const u = t.company(id), at = plain(u.name), party = t.parties[u.side].find((p) => p.name === u.name), listed = party?.utility ?? LISTED.get(at), auctionNames = IN_AUCTIONS[u.name] ?? []
  const state = stateOf(u.name, party?.state ?? null)
  return {
    ...u, state, paths: pathsOf(u), info: listed ? x.utility(listed) : null, sellers: f.utilities.find((q) => q.utility === listed)?.sellers ?? null,
    given: t.banking.filter((b) => plain(b.from) === at).map((b) => ({ ...b, name: b.to })), received: t.banking.filter((b) => plain(b.to) === at).map((b) => ({ ...b, name: b.from })),
    schedules: x.trades.filter((q) => !q[u.side].exchange && q[u.side].state === state),
    deals: f.deals.filter((q) => auctionNames.includes(q.buyer)), requirements: f.events.filter((q) => auctionNames.includes(q.buyer)),
  }
}
