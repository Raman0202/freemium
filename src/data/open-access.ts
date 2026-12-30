/**
 * Open access schedules of December 2026: every run between a seller and a buyer, from the open access workbook.
 * Made by tools/open-access.py. The names are bundled; the runs of a day are fetched when it is picked. Replace `loadDay` with an API call.
 */
import { fits, spanHours, type Mode } from '../lib/blocks.ts'
import type { Filter } from '../lib/filters.ts'
import raw from './open-access.json' with { type: 'json' }

export type Side = 'seller' | 'buyer'
type RawDay = Record<'s' | 'b' | 't' | 'm' | 'f' | 'l' | 'v' | 'n', number[]>
/** One stretch of blocks without a break, on one date. An exchange is the other end of every trade cleared on it. */
export type Run = {
  date: string; seller: string; sellerRegion: string; sellerState: string; buyer: string; buyerRegion: string; buyerState: string
  segment: string; market: string; trader: string; type: string
  /** First block and the number of blocks. */ from: number; count: number
  /** MW, and the blocks each value lasts, from `at` on in the lists of its day. */ day: RawDay; at: number
}

const EXCHANGE = 'Exchange'
const [SELLERS, BUYERS] = [raw.sellers, raw.buyers] as [string, string, string][][]
const MARKETS = (raw.markets as [string, string][]).map(([segment, market]) => [segment, market.replace('OA_TGNA', 'T-GNA').replace('OA_', '')])
export const DATES = raw.dates as [date: string, runs: number][]
/** The workbook was built early on its last date, so that date is still changing. */
export const PROVISIONAL = DATES.at(-1)![0]
export const LAST_FULL = DATES.at(-2)![0]
export const COUNT: Record<Side, number> = { seller: SELLERS.filter((s) => s[1] !== EXCHANGE).length, buyer: BUYERS.filter((b) => b[1] !== EXCHANGE).length }

/** The hours of a run decide its type. The first three are exact: 00:00–07:00 is not Morning. */
export const TYPES: Record<string, { hours: string; color: string }> = {
  RTC: { hours: 'all 96 blocks', color: '#2E9E5B' }, Morning: { hours: 'exactly 00:00–06:00', color: '#C9940F' }, Evening: { hours: 'exactly 19:00–24:00', color: '#0A8FC4' }, Solar: { hours: 'only within 06:00–18:00', color: '#E07A35' }, Other: { hours: 'any other hours', color: '#64748B' },
}
const typeOf = (from: number, count: number) => (count === 96 ? 'RTC' : from === 0 && count === 24 ? 'Morning' : from === 76 && count === 20 ? 'Evening' : from >= 24 && from + count <= 72 ? 'Solar' : 'Other')

export function runsOf(date: string, day: RawDay): Run[] {
  let at = 0
  return day.s.map((s, i) => {
    const [seller, sellerRegion, sellerState] = SELLERS[s], [buyer, buyerRegion, buyerState] = BUYERS[day.b[i]], [segment, market] = MARKETS[day.m[i]], from = day.f[i], count = day.l[i]
    const run: Run = { date, seller, sellerRegion, sellerState, buyer, buyerRegion, buyerState, segment, market, trader: raw.traders[day.t[i]], type: typeOf(from, count), from, count, day, at }
    for (let left = count; left > 0; at++) left -= day.n[at]
    return run
  })
}
const loaded = new Map<string, Promise<Run[]>>()
export function loadDay(date: string): Promise<Run[]> {
  let day = loaded.get(date)
  if (!day) {
    day = fetch(`${import.meta.env.BASE_URL}open-access/${date}.json?v=${PROVISIONAL}`).then(async (r) => { if (!r.ok) throw new Error(`${r.status} for ${date}`); return runsOf(date, await r.json()) })
    day.catch(() => loaded.delete(date)) // so that another try can work
    loaded.set(date, day)
  }
  return day
}

/* ---------- Filters. Those of a side only narrow the list of that side, as in the workbook. ---------- */
export const COMMON: Filter<Run>[] = [
  { id: 'segment', label: 'Segment', of: (r) => r.segment }, { id: 'market', label: 'Market', of: (r) => r.market }, { id: 'trader', label: 'Trader / Exchange', of: (r) => r.trader },
  { id: 'type', label: 'Power type', of: (r) => r.type, name: (v) => `${v}, ${TYPES[v].hours}` },
]
const place = (side: Side, what: 'Region' | 'State'): Filter<Run> => ({ id: `${side}${what}`, side, label: `${side === 'seller' ? 'Seller' : 'Buyer'} ${what.toLowerCase()}`, of: (r) => (r[`${side}Region`] === EXCHANGE ? [] : r[`${side}${what}`]) })
export const OWN: Record<Side, Filter<Run>[]> = { seller: [place('seller', 'Region'), place('seller', 'State')], buyer: [place('buyer', 'Region'), place('buyer', 'State')] }
export const NAME: Record<Side, Filter<Run>> = { seller: { id: 'seller', side: 'seller', label: 'Seller', of: (r) => r.seller }, buyer: { id: 'buyer', side: 'buyer', label: 'Buyer', of: (r) => r.buyer } }

/** The runs that one side counts: those where it is not an exchange. */
export const sideOf = (runs: Run[], side: Side) => runs.filter((r) => r[`${side}Region`] !== EXCHANGE)
/** The runs whose hours match the blocks picked. */
export function matching(runs: Run[], blocks: number[], mode: Mode) {
  const known = new Map<number, boolean>()
  return runs.filter((r) => {
    const key = r.from * 100 + r.count
    if (!known.has(key)) known.set(key, fits(spanHours(r.from, r.from + r.count - 1), blocks, mode))
    return known.get(key)
  })
}

/* ---------- Totals ---------- */
/** MW in each of the 96 blocks, added up over the runs. */
export function loadOf(runs: Run[]): number[] {
  const load = new Float64Array(96)
  for (const { day, at, from, count } of runs) for (let b = from, i = at; b < from + count; i++) for (const end = b + day.n[i]; b < end; b++) load[b] += day.v[i]
  return [...load]
}
/** MU of a load, in all blocks or in those picked. */
export const energyOf = (load: number[], blocks?: number[] | null) => (blocks ? blocks.reduce((s, b) => s + load[b], 0) : load.reduce((s, v) => s + v, 0)) / 4000
export type Group = { key: string; runs: Run[]; load: number[]; energy: number }
/** Runs put together by a value, largest first. */
export const groupBy = (runs: Run[], of: (r: Run) => string): Group[] => [...Map.groupBy(runs, of)].map(([key, own]) => { const load = loadOf(own); return { key, runs: own, load, energy: energyOf(load) } }).sort((a, b) => b.energy - a.energy)
