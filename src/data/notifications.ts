import { blockTime, fmt } from '../lib/format.ts'
import { HZ_BAND, hzLevel } from '../lib/frequency.ts'
import { coalPlants, frequencyCurve, prices, REGION_NAME, reservoirs, type Market } from './index.ts'
import { auctionNotices, auctionResults, type Auction } from './market.ts'

export type Note = { /** Changes with the figure, so that a new figure is unread again. */ id: string; name: string; value: string; text: string }
export type NoteGroup = { id: string; kind: 'alert' | 'auction'; label: string; /** What raises an alert. */ rule?: string; status?: 'Critical' | 'Below norm' | 'High'; path: string; notes: Note[] }

/** Price from which a forecast is an alert, ₹/kWh, and how far under its normal level a reservoir must be, in points of capacity. */
const HIGH_PRICE = 8, BELOW_NORMAL = 10
/** Auctions listed of each kind, the latest first. */
const LATEST = 5
const blockName = (b: number) => `Block ${b + 1}, ${blockTime(b)}–${blockTime(b + 1)}`
const dayOf = (date: string) => new Date(date.slice(0, 10)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const price = (['DAM', 'RTM'] as Market[]).flatMap((market) => {
  const f = prices[market].map((p) => p.forecast), top = Math.max(...f), high = f.filter((v) => v >= HIGH_PRICE).length
  return high ? [{ name: `${market} price forecast`, value: `₹${fmt(top, 2)}/kWh`, text: `${blockName(f.indexOf(top))} · ${high} of 96 blocks` }] : []
})
/** The furthest reading on each side of the band. */
const frequency = ([['above', (v: number) => v > HZ_BAND[1], Math.max(...frequencyCurve)], ['below', (v: number) => v < HZ_BAND[0], Math.min(...frequencyCurve)]] as const).flatMap(([side, past, worst]) => {
  const out = frequencyCurve.filter((v) => hzLevel(v) !== 'normal' && past(v)).length
  return out ? [{ name: `Grid frequency ${side} band`, value: `${fmt(worst, 2)} Hz`, text: `${blockName(frequencyCurve.indexOf(worst))} · ${out} of 96 blocks` }] : []
})
const latest = (rows: Auction[]) => rows.toSorted((a, b) => b.date.localeCompare(a.date)).slice(0, LATEST)

const group = (g: Omit<NoteGroup, 'notes'>, notes: (Omit<Note, 'id'> & { no?: string })[]): NoteGroup => ({ ...g, notes: notes.map(({ no, ...n }) => ({ ...n, id: `${g.id}:${no ?? n.name}:${n.value}` })) })
/** Alerts, which are everything outside its limit, and then the latest auctions. The worst alert of a category comes first. */
export const NOTE_GROUPS: NoteGroup[] = [
  group({ id: 'coal', kind: 'alert', label: 'Coal stock', rule: 'Below 25% of normative', status: 'Critical', path: '#/atlas/plants' }, coalPlants.filter((p) => p.status === 'Critical').sort((a, b) => a.days - b.days)
    .map((p) => ({ name: p.plant, value: `${fmt(p.days, 1)} days`, text: `${p.state}, ${REGION_NAME[p.region]} · ${fmt(p.pct, 1)}% of normative` }))),
  group({ id: 'reservoir', kind: 'alert', label: 'Reservoir level', rule: `${BELOW_NORMAL} points or more below normal`, status: 'Below norm', path: '#/atlas/reservoir' }, reservoirs.filter((r) => r.departure <= -BELOW_NORMAL).sort((a, b) => a.departure - b.departure)
    .map((r) => ({ name: r.reservoir, value: `${fmt(r.pct)}%`, text: `${r.state}, ${REGION_NAME[r.region]} · Normal ${fmt(r.normal)}%` }))),
  group({ id: 'price', kind: 'alert', label: 'Market price', rule: `₹${HIGH_PRICE}/kWh or more`, status: 'High', path: '#/market/dam' }, price),
  group({ id: 'frequency', kind: 'alert', label: 'Grid frequency', rule: `Outside ${HZ_BAND.map((v) => fmt(v, 2)).join('–')} Hz`, status: 'High', path: '#/atlas/power' }, frequency),
  group({ id: 'results', kind: 'auction', label: 'Reverse auction results', path: '#/market/auctions' }, latest(auctionResults.filter((a) => a.allocated))
    .map((a) => ({ no: a.no, name: a.buyer, value: `${fmt(a.allocated!, a.allocated! % 1 ? 1 : 0)} MW`, text: `${a.platform}${a.price === null ? '' : ` · ₹${fmt(a.price, 2)}/kWh`} · ${dayOf(a.date)}` }))),
  group({ id: 'notices', kind: 'auction', label: 'Reverse auction notices', path: '#/market/auctions' }, latest(auctionNotices)
    .map((a) => ({ no: a.no, name: a.buyer, value: `${fmt(a.required)} MW`, text: `${a.platform} · Delivery ${a.delivery} · ${dayOf(a.date)}` }))),
].filter((g) => g.notes.length)
