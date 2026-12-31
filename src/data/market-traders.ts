/**
 * The Traders tab of Market Monitoring: what the trading licensees filed for Sep 2025 to Aug 2026, a fixed copy like market-full.ts.
 * Volumes are MU, prices and margins ₹/kWh. A null price or margin was not filed. Only the Traders pages load this file.
 */
import { sum } from '../lib/format.ts'
import raw from './market-traders.json' with { type: 'json' }

type Cell = string | number | null
export type Side = 'buyer' | 'seller'
export const TRADERS = raw.traders, PRODUCTS = raw.products
/** Apr 2022 to Aug 2026. */
const ALL_MONTHS = Array.from({ length: 53 }, (_, i) => new Date(Date.UTC(2022, 3 + i)).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }))
/** The 12 months of the page. The cube also has the 12 before them. */
export const MONTHS = ALL_MONTHS.slice(-12)
/** The place in those months of a month such as 2026-08, or null for all of them. */
export const monthAt = (month: string) => (month ? +month.slice(0, 4) * 12 + +month.slice(5, 7) - (2025 * 12 + 9) : null)

type Filed = { trader: number; product: number; month: number; volume: number; price: number | null; priced: number; margin: number | null; earned: number }
/** `priced` and `earned` are the MU with a price and with a margin. `month` is 0 to 11 in the page's months, and below 0 in the year before. */
const cube = (raw.cube as (number | null)[][]).map(([trader, product, month, volume, price, priced, margin, earned]) => ({ trader, product, month: month! - 12, volume, price, priced, margin, earned }) as Filed)
export const filed = cube.filter((c) => c.month >= 0)
const volumeOf = (rows: Filed[]) => sum(rows.map((c) => c.volume))
/** Average weighted by the MU it was filed for. */
const weighted = (rows: Filed[], value: 'price' | 'margin', by: 'priced' | 'earned') => { const known = rows.filter((c) => c[value] !== null), mu = sum(known.map((c) => c[by])); return mu ? sum(known.map((c) => c[value]! * c[by])) / mu : null }

/** One month, the first and last of a range, or null for all 12. */
export type At = number | readonly [from: number, to: number] | null
/** `back` looks that many months earlier. */
const inMonth = (c: Filed, at: At, back = 0) => at === null || (typeof at === 'number' ? c.month + back === at : c.month + back >= at[0] && c.month + back <= at[1])
/** Everything filed for a month: MU, weighted price and margin, ₹ crore earned, and the change from a year earlier. */
export function totalsIn(month: number) {
  const now = filed.filter((c) => c.month === month), before = volumeOf(cube.filter((c) => c.month === month - 12)), volume = volumeOf(now)
  return { volume, change: before ? (volume / before - 1) * 100 : null, price: weighted(now, 'price', 'priced'), margin: weighted(now, 'margin', 'earned'), marginEarned: sum(now.map((c) => (c.margin ?? 0) * c.earned)) / 10 }
}
/** The product a trader sold most of. */
const topOf = (rows: Filed[]) => { const by = PRODUCTS.map((product, p) => ({ product, volume: volumeOf(rows.filter((c) => c.product === p)) })).reduce((a, b) => (b.volume > a.volume ? b : a)); return { top: by.product, topShare: (by.volume / volumeOf(rows)) * 100 } }
/** Who sold one product, or all of them, largest first, with the change from the 12 months before. With a month or a range, from the same months a year before. */
export function league(product: string | null, month: At = null) {
  const p = product === null ? -1 : PRODUCTS.indexOf(product), all = cube.filter((c) => (product === null || c.product === p) && (inMonth(c, month) || inMonth(c, month, 12))), total = volumeOf(all.filter((c) => c.month >= 0))
  return TRADERS.map((trader, t) => {
    const of = all.filter((c) => c.trader === t), now = of.filter((c) => c.month >= 0), volume = volumeOf(now), before = volumeOf(of.filter((c) => c.month < 0))
    return { trader, volume, share: (volume / total) * 100, change: before ? (volume / before - 1) * 100 : null, price: weighted(now, 'price', 'priced'), margin: weighted(now, 'margin', 'earned'), ...(product === null && volume ? topOf(now) : { top: null, topShare: null }) }
  }).filter((r) => r.volume > 0).sort((a, b) => b.volume - a.volume)
}
/** Share and rank in each product, over the months the trader filed. */
export function shares(trader: string, month: At = null) {
  const t = TRADERS.indexOf(trader), mine = filed.filter((c) => c.trader === t && inMonth(c, month)), months = new Set(mine.map((c) => c.month)), all = filed.filter((c) => months.has(c.month))
  return PRODUCTS.map((product, p) => {
    const rows = all.filter((c) => c.product === p), by = [...new Set(rows.map((c) => c.trader))].map((q) => ({ q, volume: volumeOf(rows.filter((c) => c.trader === q)) })).sort((a, b) => b.volume - a.volume), at = by.findIndex((r) => r.q === t)
    return at < 0 ? null : { product, volume: by[at].volume, share: (by[at].volume / volumeOf(rows)) * 100, rank: at + 1, of: by.length }
  }).filter((r) => r !== null).sort((a, b) => b.volume - a.volume)
}
/** MU of each month, by product. */
export const activity = (trader: string) => MONTHS.map((month, i) => {
  const rows = filed.filter((c) => c.month === i && TRADERS[c.trader] === trader)
  return { month, total: rows.length ? volumeOf(rows) : null, ...Object.fromEntries(rows.map((c) => [PRODUCTS[c.product], c.volume])) }
})

/* ---------- Buyers and sellers ---------- */
export const totals = raw.totals as unknown as Record<Side, [volume: number, count: number]>
export const types = Object.fromEntries(Object.entries(raw.types).map(([side, rows]) => [side, (rows as unknown as [string, number, number][]).map(([type, volume, n]) => ({ type, volume, n }))])) as Record<Side, { type: string; volume: number; n: number }[]>
const party = ([name, state, type, volume, traders, trader, product, utility]: Cell[]) => ({ name, state, type, volume, traders, trader, product, /** Its name in the list of utilities, where it is one. */ utility: utility ?? null }) as { name: string; state: string | null; type: string; volume: number; traders: number; trader: string; product: string; utility: string | null }
/** Everyone with 1 MU or more, largest first. */
export const parties = { buyer: (raw.buyers as Cell[][]).map(party), seller: (raw.sellers as Cell[][]).map(party) }
export type Party = (typeof parties)['buyer'][number]
/** What each state bought and sold through the traders, and the trader with the most of it. */
export const states = (raw.places as [string, string, number, number, number][]).map(([side, state, volume, t, share]) => ({ side: side === 'buyer' ? 'Bought' : 'Sold', state, volume, trader: TRADERS[t], share }))
/** Energy lent between utilities and given back, since 2018. */
export const banking = (raw.banking as [string, string, number, number][]).map(([from, to, given, returned]) => ({ from, to, given, returned, open: given - returned }))

/* ---------- One trader, or one company ---------- */
/** Months are bits, Sep 2025 first. */
const monthsIn = (mask: number) => MONTHS.filter((_, i) => mask & (1 << i)).length
const FLAG = [null, 'New', 'No longer'] as const
type Versus = [product: number, mine: number, others: number | null, low: number, high: number]
const versus = (rows: unknown) => (rows as Versus[]).map(([p, mine, others, low, high]) => ({ product: PRODUCTS[p], mine, others, low, high }))
export type Against = ReturnType<typeof versus>[number]
const clients = (rows: unknown) => (rows as Cell[][]).map(([name, volume, share, change, flag]) => ({ name, volume, share, change, status: FLAG[flag as number] }) as { name: string; volume: number; share: number; change: number | null; status: string | null })
export type Client = ReturnType<typeof clients>[number]
export function analytics(trader: string) {
  const r = raw.analytics[TRADERS.indexOf(trader)] as unknown as Record<string, unknown>
  return {
    /** Months the change is measured over: those filed in both years. */ compared: r.yoy as number,
    buyers: clients(r.buyers), sellers: clients(r.sellers), /** All, new and no longer. */ buyerCount: r.buyerCount as number[], sellerCount: r.sellerCount as number[],
    margins: (r.clients as [number, string, number, number][]).map(([p, name, volume, margin]) => ({ product: PRODUCTS[p], name, volume, margin })),
    pairs: (r.pairs as [string, string, number, number, number, number | null][]).map(([seller, buyer, p, mask, volume, margin]) => ({ seller, buyer, product: PRODUCTS[p], months: monthsIn(mask), volume, margin })),
    price: versus(r.price), margin: versus(r.margin),
  }
}
type RawCompany = { name: string; side: Side; volume: number; used: Cell[][]; months: [number, number][]; hours: [string, number][]; price: unknown; margin: unknown; partners: Cell[][]; change: [number, number, number, number][] }
const COMPANIES = raw.companies as unknown as RawCompany[]
/** `id` names the company and its side, as "buyer|Name". */
export const companies = COMPANIES.map((c) => ({ id: `${c.side}|${c.name}`, name: c.name, side: c.side, volume: c.volume }))
export function company(id: string) {
  const c = COMPANIES.find((q) => `${q.side}|${q.name}` === id)!, months = new Map(c.months)
  return {
    name: c.name, side: c.side, volume: c.volume, price: versus(c.price), margin: versus(c.margin),
    used: (c.used as number[][]).map(([t, p, volume, price, margin]) => ({ trader: TRADERS[t], product: PRODUCTS[p], volume, share: (volume / c.volume) * 100, price: price as number | null, margin: margin as number | null })),
    months: ALL_MONTHS.map((month, i) => ({ month, volume: months.get(i) ?? null })),
    hours: c.hours.map(([label, value]) => ({ label, value })),
    partners: c.partners.map(([name, t, p, mask, volume, margin]) => ({ name, trader: TRADERS[t as number], product: PRODUCTS[p as number], months: monthsIn(mask as number), volume, margin }) as { name: string; trader: string; product: string; months: number; volume: number; margin: number | null }),
    change: c.change.map(([t, p, before, now]) => ({ trader: TRADERS[t], product: PRODUCTS[p], before, now, change: now - before })),
  }
}
