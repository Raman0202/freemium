/**
 * What the side panels of Market Monitoring show about one seller, region, route, trader, utility, auction or deal: a fixed copy like market-full.ts.
 * `trades` holds all 33,124 schedules of 1 to 10 Dec 2026, added up by seller, buyer, applicant, market and hours. Only the full views and the side panels load this file.
 */
import { lastChange } from '../lib/change.ts'
import { fmt, sum } from '../lib/format.ts'
import type { Region } from './index.ts'
import * as f from './market-full.ts'
import raw from './market-details.json' with { type: 'json' }

type Row = (string | number | null)[]
export const EXCHANGE = 'Power exchanges', UNSTATED = 'Not stated'
/** Hours of a schedule: all 96 blocks, only blocks from 06:00 to 18:00, 00:00 to 06:00 or 19:00 to 24:00, or anything else. */
export const HOURS = ['Round the clock', 'Solar hours', 'Mixed hours', 'Morning', 'Evening'] as const

/** One end of a trade. The state is ISTS where a party is connected straight to the interstate grid. An exchange has no region and no state. */
export type End = { name: string; exchange: boolean; region: Region | null; state: string }
export type Curves = { /** MU on each of the 10 days. */ days: number[]; /** MW in each block of the average day. */ load: number[] }
const exchanges = raw.exchanges.map((name): End => ({ name, exchange: true, region: null, state: EXCHANGE }))
const ends = (parties: f.Party[], rows: unknown): End[] => [...parties.map((p, i) => { const state = (rows as Row[])[i][0] as string; return { name: p.name, exchange: false, region: p.region, state: state === 'ISTS' ? `ISTS ${p.region}` : state } }), ...exchanges]
const SELLERS = ends(f.sellers, raw.sellers), BUYERS = ends(f.buyers, raw.buyers)

/** Energy in MU of `n` schedules. */
export type Trade = { seller: End; buyer: End; applicant: string; market: f.AccessMarket; hours: (typeof HOURS)[number]; n: number; energy: number }
export const trades = (raw.cube as number[][]).map(([s, b, a, m, h, n, energy]): Trade => ({ seller: SELLERS[s], buyer: BUYERS[b], applicant: raw.applicants[a], market: f.MARKETS[m], hours: HOURS[h], n, energy }))
export const energyOf = (rows: Trade[]) => sum(rows.map((t) => t.energy))
export const applicantNames = new Set(raw.applicants)

/** Energy by one property of the trades, largest first. */
export function split(rows: Trade[], key: (t: Trade) => string) {
  const all = new Map<string, { label: string; value: number; n: number; markets: Set<f.AccessMarket> }>()
  for (const t of rows) {
    const label = key(t), x = all.get(label) ?? { label, value: 0, n: 0, markets: new Set() }
    x.value += t.energy; x.n += t.n; x.markets.add(t.market)
    all.set(label, x)
  }
  return [...all.values()].sort((a, b) => b.value - a.value)
}

const curves = (r: unknown[]): Curves => ({ days: r[1] as number[], load: r[2] as number[] })
const add = (all: Curves[], days = 10, blocks = 96): Curves => ({ days: Array.from({ length: days }, (_, i) => sum(all.map((c) => c.days[i]))), load: Array.from({ length: blocks }, (_, i) => sum(all.map((c) => c.load[i]))) })
export type Side = 'seller' | 'buyer'
const LIST = { seller: f.sellers, buyer: f.buyers }, ENDS = { seller: SELLERS, buyer: BUYERS }, CURVES = { seller: raw.sellers as unknown[][], buyer: raw.buyers as unknown[][] }
/** The curves of every party, in the order of the list. */
export const partyCurves = { seller: CURVES.seller.map(curves), buyer: CURVES.buyer.map(curves) }
/** The curves of each route, by "from|to": two regions, or two states. */
export const flowCurves = new Map((raw.flows as unknown[][]).map((r) => [r[0] as string, { days: r[3], load: r[4] } as Curves]))
export function party(side: Side, name: string) {
  const i = LIST[side].findIndex((p) => p.name === name)
  return i < 0 ? null : { ...LIST[side][i], rank: i + 1, of: LIST[side].length, state: ENDS[side][i].state, rows: trades.filter((t) => t[side].name === name), ...curves(CURVES[side][i]) }
}
/** What each utility, a party inside a state's own grid, sold or bought on the last day against the day before. Largest move first. */
export const utilityMoves = (side: Side) => LIST[side].map((p, i) => ({ ...p, ...lastChange(curves(CURVES[side][i]).days)! })).filter((p) => p.state).sort((a, b) => Math.abs(b.by) - Math.abs(a.by))
/** Everything the sellers, or the buyers, of one region or state traded. */
export function area(by: 'region' | 'state', id: string, side: Side) {
  const at = ENDS[side].map((e, i) => (!e.exchange && e[by] === id ? i : -1)).filter((i) => i >= 0)
  return { parties: at.map((i) => LIST[side][i]), rows: trades.filter((t) => !t[side].exchange && t[side][by] === id), ...add(at.map((i) => curves(CURVES[side][i]))) }
}
/** States with a seller or a buyer in the region, or everywhere. */
export const stateNames = new Set([...SELLERS, ...BUYERS].filter((e) => !e.exchange).map((e) => e.state))
/** `id` is "from|to": two regions, or two states. */
export function route(id: string) {
  const r = (raw.flows as unknown[][]).find((x) => x[0] === id), [from, to] = id.split('|')
  if (!r) return null
  const by = from in REGIONS ? 'region' : 'state'
  return { from, to, by: by as 'region' | 'state', energy: r[1] as number, n: r[2] as number, days: r[3] as number[], load: r[4] as number[], rows: trades.filter((t) => !t.seller.exchange && !t.buyer.exchange && t.seller[by] === from && t.buyer[by] === to) }
}
const REGIONS = { NR: 1, WR: 1, SR: 1, ER: 1, NER: 1 }
/** MW in each block of one of the listed schedules. */
export const scheduleLoad = (i: number) => (raw.runs as number[][])[i]

/* ---------- Traders and utilities: 12 months to Aug 2026, MU and ₹/kWh. A null price or margin was not filed. ---------- */
export type Deal12 = { name: string; volume: number; price: number | null; state: string | null }
const twelve = (rows: unknown) => (rows as Row[]).map(([name, volume, price, state]) => ({ name, volume, price, state }) as Deal12)
/** Volume and price of each month since Nov 2024. A month without a filing is null. */
const monthly = (volume: unknown, price: unknown) => (volume ? raw.months.map((m, i) => ({ month: new Date(m).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }), volume: (volume as Row)[i] as number | null, price: (price as Row)[i] as number | null })) : null)
export function trader(name: string) {
  const r = (raw.traders as unknown[][]).find((x) => x[0] === name)
  return r ? {
    clients: r[1] as number, sources: r[2] as number, purchase: r[3] as number | null, marginEarned: r[4] as number | null, months: monthly(r[5], r[6]) ?? [],
    products: (r[7] as Row[]).map(([product, volume, price, bought, margin]) => ({ product, volume, price, bought, margin }) as { product: string; volume: number; price: number | null; bought: number | null; margin: number | null }),
    /** The 30 largest. */ topClients: twelve(r[8]), /** The 30 largest. */ topSources: twelve(r[9]), buyerTypes: (r[10] as [string, number][]).map(([label, value]) => ({ label, value })),
  } : null
}
export function utility(name: string) {
  const r = (raw.utilities as unknown[][]).find((x) => x[0] === name)
  const swap = (rows: unknown) => (rows as [string, number][]).map(([label, value]) => ({ label, value }))
  return r ? {
    /** Null where only the total was filed. */ months: monthly(r[1], r[2]),
    traders: (r[3] as Row[]).map(([trader, volume, price, margin]) => ({ trader, volume, price, margin }) as { trader: string; volume: number; price: number | null; margin: number | null }),
    /** The 30 largest. */ sources: twelve(r[4]), products: twelve(r[5]), bankedIn: swap(r[6]), bankedOut: swap(r[7]),
  } : null
}

/* ---------- Auctions and deals ---------- */
const auctionKey = (no: string) => no.replace(/[^A-Za-z0-9]+/g, '-')
/** Offers of an auction, cheapest first. `awarded` is only known on DEEP. */
export type Bid = { rank: string; price: number; mw: number; awarded: number | null }
export const bidsOf = (no: string) => ((raw.bids as Record<string, unknown>)[auctionKey(no)] as Row[] | undefined ?? []).map(([rank, price, mw, awarded]) => ({ rank, price, mw, awarded }) as Bid)
type Extra = { auction: string; required: number | null; /** MW found in WBES. */ found: number | null; /** % of the allocation. */ delivered: number | null; /** MW the trader filed. */ filed: number | null; approvals: number; schedules: number }
const extras = (raw.deals as Row[]).map(([auction, required, found, delivered, filed, approvals, schedules]) => ({ auction, required, found, delivered, filed, approvals, schedules }) as Extra)
export const deal = (i: number) => ({ ...f.deals[i], ...extras[i] })
/** Deals won in one auction, cheapest first. */
export const dealsIn = (no: string) => f.deals.filter((_, i) => auctionKey(extras[i].auction) === auctionKey(no)).sort((a, b) => (a.price ?? 0) - (b.price ?? 0))

/** Energy with more digits when it is small. */
export const mu = (v: number) => fmt(v, v < 10 ? 2 : v < 100 ? 1 : 0)
