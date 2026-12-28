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
  sold: { GNA: 6100, 'T-GNA': 2222, REMC: 3058, DAM: 1723, RTM: 1382, GDAM: 234 } as Record<AccessMarket, number>,
  /** Average IEX DAM price, weighted by open access load, ₹/MWh. */ priceAtLoad: 5017,
}
/** Applicants on bilateral schedules, largest first. */
export const applicants = ([['SECI Trader', 901.7], ['PTC', 885.3], ['PXIL', 858.8], ['HPXL', 549.5], ['IEXL', 476.3], ['NVVNL', 406.2], ['PCKL', 387.4], ['JPL2', 299.5], ['JSW Mahanadi', 280.9], ['Punjab', 241.6]] as [string, number][]).map(([label, value]) => ({ label, value }))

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

/** The 100 largest of the 33,124 schedules. */
export const schedules = named<{ date: string; seller: string; buyer: string; trader: string | null; market: AccessMarket; from: string; to: string; shape: string; energy: number; peak: number }>(raw.schedules, ['date', 'seller', 'buyer', 'trader', 'market', 'from', 'to', 'shape', 'energy', 'peak']).map((s) => ({ ...s, hours: `${s.from}–${s.to}` }))
export const accessDays = raw.days.map((energy, i) => ({ day: `${i + 1} Dec`, energy }))
export const shapes = [
  { name: 'Round the clock', energy: 7850, sellers: 300 }, { name: 'Solar hours', energy: 3500, sellers: 552 }, { name: 'Mixed hours', energy: 3249, sellers: 429 }, { name: 'Morning', energy: 98.6, sellers: 58 }, { name: 'Evening', energy: 21.5, sellers: 40 },
]

/* ---------- Markets ---------- */
/** IEX by day: prices in ₹/MWh, DAM blocks at the ceiling, and DAM buy bids for each MW of sell bids. */
export const exchangeDays = ([
  [4345, 3968, 3771, 23, 1], [4216, 4792, 4107, 21, 0.99], [4229, 4269, 4314, 21, 0.95], [4277, 4701, 4233, 20, 0.92], [4172, 4826, 4130, 19, 0.89],
  [4148, 4066, 3289, 7, 0.76], [4734, 4795, 4240, 27, 1.11], [4815, 5115, 5031, 28, 1.44], [5394, 5201, 4810, 30, 1.47], [4841, 5026, 5745, 29, 1.61],
]).map(([DAM, RTM, GDAM, ceiling, bids], i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, DAM, RTM, GDAM, ceiling, bids }))
/** Average of the cheapest and of the dearest four hours in a row on IEX, ₹/MWh. */
export const fourHours = { DAM: { low: 2211, high: 9069 }, RTM: { low: 2761, high: 9130 }, GDAM: { low: 2317, high: 8987 } }
/** Buyers in the reverse auctions since 23 Nov, by MW asked for. Fill is % of the MW in auctions with a result. */
export const auctionBuyers = ([
  ['GUVNL', 23, 95000, 11722, 13, 14.68], ['RUVITL', 91, 41300, 871, 4, 10], ['WBSEDCL', 1, 29700, 11905, 40, 17.61], ['TANGEDCO', 40, 27550, 5436, 23, 22.34], ['AEML', 5, 18575, 6900, 64, 15.01],
  ['PFC Consulting', 1, 17420, 570, 3, 11.44], ['PSPCL', 2, 13500, 4122, 31, 7.36], ['HPSEBL', 41, 11800, 108, 2, 9.4], ['CSPDCL', 17, 9700, 0, 0, null], ['TPDDL', 1, 6650, 2633, 40, 10.93],
] as [string, number, number, number, number, number | null][]).map(([buyer, auctions, required, allocated, fill, price]) => ({ buyer, auctions, required, allocated, fill, price }))
/** What the trading licensees sold, by product. Margin is ₹ crore, where it was filed. */
export const traderProducts = [
  { name: 'Long Term', volume: 88978, change: 2.7, margin: 541.5 }, { name: 'DAM', volume: 30479, change: 38, margin: 26.8 }, { name: 'RTM', volume: 27950, change: 15.8, margin: 24.8 },
  { name: 'Short Term', volume: 20136, change: -11.6, margin: 38.5 }, { name: 'Intra State', volume: 17368, change: 58.4, margin: null }, { name: 'TAM', volume: 16761, change: -4.8, margin: 15.9 },
]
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
type RawDeal = { seller: string | null; buyer: string; platform: string; product: string; date: string; from: string; to: string; mw: number; price: number | null; map: keyof typeof MAPPING; due: keyof typeof DELIVERY; unclear: number; trader: string; seen: number; gaps: string }
/** Stands for the seller of a deal where no source names one. */
export const UNNAMED = 'Not named'
export const STEPS = ['Auction', 'Allocation', 'Seller in WBES', 'Trader filing', 'Schedules']
export const deals = named<RawDeal>(raw.deals, ['seller', 'buyer', 'platform', 'product', 'date', 'from', 'to', 'mw', 'price', 'map', 'due', 'unclear', 'trader', 'seen', 'gaps']).map(({ gaps, ...d }) => {
  const list = gaps ? (gaps.split(' ') as Gap[]) : [], known = d.map !== 'deep' && d.map !== 'pend' // DEEP does not name sellers
  const steps: Step[] = [
    'done', 'done', !known ? 'none' : d.map === 'both' || d.map === 'wbes' ? 'done' : d.unclear ? 'part' : 'missing', !known ? 'none' : !d.trader ? 'missing' : list.includes('mwgap') ? 'part' : 'done',
    ({ seen: 'done', notseen: 'missing', unver: 'part', notdue: 'none' } as const)[d.due],
  ]
  return { ...d, seller: d.seller ?? UNNAMED, mapping: MAPPING[d.map], delivery: DELIVERY[d.due], gapList: list, gaps: list.map((g) => GAPS[g][0]).join(', '), steps, progress: steps.filter((s) => s === 'done').length }
})
export type Deal = (typeof deals)[number]
export const dealTotals = { auctions: 458, required: 216953, sellers: 171, price: 12.52, linkedSchedules: 718 }
/** Fill, and the share of MW whose seller is in WBES, are %. */
export const dealProducts = ([
  ['IEX', 'TAM', 134, 45329, 14220, 31, 8.15, 73, 25.1], ['PXIL', 'Any Day', 110, 45490, 15928, 35, 7.47, 69, 37.2], ['PXIL', 'Any Day High Price', 3, 900, 825, 92, 17.82, 100, 0], ['PXIL', 'Any Day Hydro', 1, 150, 75, 50, 7.4, 0, 0],
  ['HPX', 'LDC', 72, 28805, 8854, 31, 8.64, 76, 6.2], ['HPX', 'LDC High Price', 2, 7850, 7850, 100, 15.01, 97, 7.7], ['DEEP', 'DEEP Short Term', 136, 88429, 39713, 45, 16.38, null, null],
] as [string, string, number, number, number, number, number, number | null, number | null][]).map(([platform, product, auctions, required, allocated, fill, price, found, seen]) => ({ platform, product, auctions, required, allocated, fill, price, found, seen }))
/** Deals a trading licensee filed with CERC. */
export const dealRoutes = named<{ seller: string | null; trader: string; buyer: string; deals: number; mw: number; price: number }>(raw.routes, ['seller', 'trader', 'buyer', 'deals', 'mw', 'price']).map((r) => ({ ...r, seller: r.seller ?? UNNAMED }))
