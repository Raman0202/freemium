/**
 * Market Monitoring in full: the open access, utility and deal lists behind GNAi Power Markets, a fixed copy like market.ts.
 * Schedules are for 1 to 10 Dec 2026, trader filings for 12 months to Aug 2026, deals for results from Nov 2025 to Dec 2026.
 * The lists are in market-full.json, one array per row. Only the full views load this file. Replace each export with an API call.
 */
import { blockTime } from '../lib/format.ts'
import raw from './market-full.json' with { type: 'json' }
import type { Region } from './index.ts'

type Cell = string | number | null
/** Names the values of each row. */
const named = <R>(rows: unknown, keys: (keyof R)[]) => (rows as Cell[][]).map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]])) as R)

export const DEAL_PERIOD = 'Nov 2025 to Dec 2026'

/* ---------- Open access. Energy is MU, sold unless it says bought. ---------- */
export const MARKETS = ['GNA', 'T-GNA', 'REMC', 'DAM', 'RTM', 'GDAM'] as const
export type AccessMarket = (typeof MARKETS)[number]
export const access = {
  energy: 14720, perDay: 1472, applicants: 418, linkedEnergy: 76.1, linkedSchedules: 400, schedules: 33124,
  exchanges: 3340, pairs: 1678,
  sold: { GNA: 6100, 'T-GNA': 2222, REMC: 3058, DAM: 1723, RTM: 1382, GDAM: 234 } as Record<AccessMarket, number>,
  bought: raw.bought as Record<AccessMarket, number>,
}
export type Party = { name: string; region: Region | null; state: string | null; energy: number; peak: number; peakAt: string; market: AccessMarket; partner: string | null; applicant: string | null; /** On schedules that belong to a reverse auction. */ linked: number | null; share: number }
const parties = (rows: unknown, total: number) => named<Party>(rows, ['name', 'region', 'state', 'energy', 'peak', 'peakAt', 'market', 'partner', 'applicant', 'linked']).map((p) => ({ ...p, share: (p.energy / total) * 100 }))
export const sellers = parties(raw.sellers, 14720)
export const buyers = parties(raw.buyers, 14553)

/** Bilateral energy from state to state. ISTS is a seller connected straight to the interstate grid. Schedules that name no state are left out. */
export const stateRoutes = named<{ from: string; fromRegion: Region | null; to: string; toRegion: Region | null; value: number; pairs: number; seller: string; buyer: string }>(raw.states, ['from', 'fromRegion', 'to', 'toRegion', 'value', 'pairs', 'seller', 'buyer'])

/** The average day in MW, with the IEX price of each block in ₹/MWh. */
export type AccessBlock = { time: string; block: number; title: string; sold: number; bought: number; priceDAM: number; priceRTM: number } & Record<AccessMarket, number>
export const accessBlocks = named<AccessBlock>(raw.blocks, ['sold', 'bought', ...MARKETS, 'priceDAM', 'priceRTM']).map((b, i) => ({ ...b, block: i + 1, time: blockTime(i), title: `${blockTime(i)}–${blockTime(i + 1)}` }))
/** `price` is IEX DAM, ₹/MWh. */
export const windows = [
  { name: 'Night', hours: '22:00–06:00', energy: 3829, sellers: 481, price: 3834 }, { name: 'Morning', hours: '06:00–10:00', energy: 2586, sellers: 749, price: 7577 },
  { name: 'Solar', hours: '10:00–18:00', energy: 6294, sellers: 760, price: 3337 }, { name: 'Evening', hours: '18:00–22:00', energy: 2011, sellers: 551, price: 6961 },
]

/** The 100 largest bilateral schedules, the 100 largest exchange trades and all 400 linked to a reverse auction, of 33,124. Largest first. */
export const schedules = named<{ date: string; seller: string; buyer: string; trader: string | null; market: AccessMarket; from: string; to: string; shape: string; energy: number; peak: number; exchange: number; linked: number }>(raw.schedules, ['date', 'seller', 'buyer', 'trader', 'market', 'from', 'to', 'shape', 'energy', 'peak', 'exchange', 'linked']).map((s) => ({ ...s, hours: `${s.from}–${s.to}` }))
/** The 100 largest pairs of a seller and a buyer. */
export const pairs = (raw.pairs as unknown as [string, string, AccessMarket[], number, number][]).map(([seller, buyer, markets, energy, peak]) => ({ seller, buyer, markets, energy, peak }))
/** Energy from region to region, in MU. EX is the power exchanges. */
export const matrix = new Map((raw.matrix as unknown as [string, string, number][]).map(([from, to, v]) => [`${from}|${to}`, v]))
export const accessDays = raw.days.map((energy, i) => ({ day: `${i + 1} Dec`, energy }))
/** Sold less bought in each region, exchange trades included, on each day. */
export const netDays = accessDays.map(({ day }, i) => ({ day, ...Object.fromEntries(Object.entries(raw.net).map(([r, v]) => [r, v[i]])) }) as { day: string } & Record<Region, number>)
export const shapes = [
  { name: 'Round the clock', energy: 7850, sellers: 300 }, { name: 'Solar hours', energy: 3500, sellers: 552 }, { name: 'Mixed hours', energy: 3249, sellers: 429 }, { name: 'Morning', energy: 98.6, sellers: 58 }, { name: 'Evening', energy: 21.5, sellers: 40 },
]

/* ---------- Markets ---------- */
export type Product = 'DAM' | 'RTM' | 'GDAM'
/** Each day of each market of each exchange. Price is weighted by the volume, in ₹/MWh, volumes are MU, and `cap` counts the blocks at the ceiling. */
export const exchangeDays = named<{ date: string; exchange: string; product: Product; price: number | null; high: number | null; low: number | null; cap: number; cleared: number; buy: number; sell: number }>(raw.finder, ['date', 'exchange', 'product', 'price', 'high', 'low', 'cap', 'cleared', 'buy', 'sell']).map((r) => ({ ...r, ratio: r.sell ? r.buy / r.sell : null, unmet: r.buy - r.cleared }))
/** IEX price of each block of each day, ₹/MWh. */
export const heat = raw.heat as Record<Product, number[][]>
type Peak = [value: number, date: string, block: number]
/** Average, and the highest block of the night, the morning, the solar hours and the evening, in MW. */
const position = (name: string, [average, ...peaks]: unknown[]) => ({ name, average, ...Object.fromEntries((peaks as Peak[]).map(([v], i) => [windows[i].name, v])), at: Object.fromEntries((peaks as Peak[]).map(([, date, b], i) => [windows[i].name, `${+date.slice(8)} Dec, ${blockTime(b)}`])) }) as { name: string; average: number; Night: number; Morning: number; Solar: number; Evening: number; at: Record<string, string> }
export const demand = position('All India demand', raw.demand)
export const positions = (p: Product) => [...raw.position[p].map((r, i) => position(['Cleared', 'Buy bids', 'Sell bids'][i], r)), demand]
/** Average of the cheapest and of the dearest four hours in a row on IEX, ₹/MWh. */
export const fourHours = { DAM: { low: 2211, high: 9069 }, RTM: { low: 2761, high: 9130 }, GDAM: { low: 2317, high: 8987 } }
/** Each part of the day of each reverse auction since 23 Nov. `offered` is not known on DEEP. */
export const auctionParts = named<{ no: string; hours: string | null; required: number; min: number | null; offered: number | null; allocated: number | null; price: number | null }>(raw.auctionParts, ['no', 'hours', 'required', 'min', 'offered', 'allocated', 'price'])
/** Utilities buying through a trading licensee. Price is ₹/kWh, and `topShare` is the largest trader's share of the volume, %. */
export const utilities = named<{ utility: string; state: string; volume: number; change: number | null; price: number | null; traders: number; top: string; topShare: number; sellers: number }>(raw.utilities, ['utility', 'state', 'volume', 'change', 'price', 'traders', 'top', 'topShare', 'sellers'])
export const utilityTotals = { volume: 124259, change: -2, price: 4.39, top5: 42.7 }

/* ---------- Deals: every MW an auction awarded, followed to its delivery ---------- */
export const MAPPING = { both: 'Trader + WBES', wbes: 'WBES only', trader: 'Trader only', none: 'Unmapped', pend: 'Mapping pending', deep: 'Not published' } as const
export const DELIVERY = { seen: 'Seen in schedules', notseen: 'Not seen', notdue: 'Not due', unver: 'Not verifiable' } as const
export const GAPS = {
  nofile: ['No trader filing', 'Seller found in WBES, but no trader filed the sale with CERC'], unid: ['Seller unknown', 'No WBES schedule matches the allocation'], lowdel: ['Low delivery', 'WBES delivered less than 80% of the allocation'], amb: ['Seller unclear', 'Several WBES sellers fit the allocation'],
  mwgap: ['MW mismatch', 'The trader filed over 5% more or less than the allocation'], pend: ['Mapping pending', 'The result is not in the WBES mapping yet'], notseen: ['Not scheduled', 'Due by now, but no schedule belongs to the deal'],
} as const
export type Gap = keyof typeof GAPS
/** How far a step of a deal has come. */
export type Step = 'done' | 'part' | 'missing' | 'none'
/** Whether the seller of an award was found. */
export const STATUS = { full: 'Mapped', part: 'Semi mapped', conf: 'Ambiguous', none: 'Unmapped', pend: 'Mapping pending', np: 'Not published' } as const
export const CLASSES = { rtc: 'Round the clock', mor: 'Morning', sol: 'Solar hours', eve: 'Evening', night: 'Night', mix: 'Mixed hours' } as const
/** Where the seller comes from: the WBES schedules alone, or the trader filings too. */
export type Level = 'wbes' | 'trader'
type Found = keyof typeof STATUS
type RawDeal = { seller: string | null; /** The buyer's name in WBES, or in the auction where WBES has none. */ wbes: string; platform: string; product: string; date: string; from: string; to: string; mw: number; price: number | null; map: keyof typeof MAPPING; due: keyof typeof DELIVERY; unclear: number; trader: string; seen: number; gaps: string; buyer: string; inWbes: string | null; foundWbes: Found; inBoth: string | null; foundBoth: Found; /** Deals of one auction share it. */ auction: number; window: string; class: keyof typeof CLASSES }
/** Stands for the seller of a deal where no source names one. */
export const UNNAMED = 'Not named'
export const STEPS = ['Auction', 'Allocation', 'Seller in WBES', 'Trader filing', 'Schedules']
export const deals = named<RawDeal>(raw.deals, ['seller', 'wbes', 'platform', 'product', 'date', 'from', 'to', 'mw', 'price', 'map', 'due', 'unclear', 'trader', 'seen', 'gaps', 'buyer', 'inWbes', 'foundWbes', 'inBoth', 'foundBoth', 'auction', 'window', 'class']).map(({ gaps, ...d }, id) => {
  const list = gaps ? (gaps.split(' ') as Gap[]) : [], known = d.map !== 'deep' && d.map !== 'pend' // DEEP does not name sellers
  const steps: Step[] = [
    'done', 'done', !known ? 'none' : d.map === 'both' || d.map === 'wbes' ? 'done' : d.unclear ? 'part' : 'missing', !known ? 'none' : !d.trader ? 'missing' : list.includes('mwgap') ? 'part' : 'done',
    ({ seen: 'done', notseen: 'missing', unver: 'part', notdue: 'none' } as const)[d.due],
  ]
  return { ...d, id, seller: d.seller ?? UNNAMED, status: STATUS[d.foundBoth] as string, hours: CLASSES[d.class], mapping: MAPPING[d.map], delivery: DELIVERY[d.due], gapList: list, gaps: list.map((g) => GAPS[g][0]).join(', '), steps, progress: steps.filter((s) => s === 'done').length }
})
export type Deal = (typeof deals)[number]
/** The deals with the seller and the status of one mapping level. */
export const dealsAt = (level: Level): Deal[] => deals.map((d) => ({ ...d, seller: (level === 'wbes' ? d.inWbes : d.inBoth) ?? UNNAMED, status: STATUS[level === 'wbes' ? d.foundWbes : d.foundBoth] }))
/** Every auction since Nov 2025: with an award, without one, or still waiting for its result. MW and ₹/kWh. */
export const events = named<{ buyer: string; platform: string; product: string; /** Null where only the result was published. */ notice: string | null; /** Of the result. */ date: string | null; from: string; result: 'res' | 'rej' | 'not'; required: number; allocated: number | null; price: number | null }>(raw.events, ['buyer', 'platform', 'product', 'notice', 'date', 'from', 'result', 'required', 'allocated', 'price'])
