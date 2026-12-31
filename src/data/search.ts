/** What the search can find: pages, and the records behind them. `loadFull` adds the long lists, which only Level 2 may open. */
import { blockTime, dateText } from '../lib/format.ts'
import type { Doc, Kind } from '../lib/search.ts'
import { HOME, linksOf, SECTIONS } from '../nav.ts'
import { atlas, coalPlants, demandStates, hydroStations, prices, REGION_NAME, reservoirs, type Region } from './index.ts'
import { auctions, licensees } from './market.ts'

/** In the order they are listed when equally good. */
export const KINDS: Kind[] = [
  { id: 'page', label: 'Pages' }, { id: 'state', label: 'States' }, { id: 'plant', label: 'Coal plants' }, { id: 'reservoir', label: 'Reservoirs' }, { id: 'hydro', label: 'Hydro stations' }, { id: 'trader', label: 'Traders' },
  { id: 'utility', label: 'Utilities' }, { id: 'seller', label: 'Sellers' }, { id: 'buyer', label: 'Buyers' }, { id: 'auction', label: 'Auctions' }, { id: 'deal', label: 'Deals' }, { id: 'block', label: 'Price forecast' },
]

const PAGE_WORDS: Record<string, string> = {
  home: 'overview start gna tgna collective bilateral reservoir forecast',
  coal: 'thermal stock fuel', solar: 'renewable re', wind: 'renewable re', hydro: 'water dam renewable', bess: 'battery storage', power: 'frequency load generation shortage', regions: 'zone', generation: 'fuel mix thermal nuclear gas', sources: 're solar wind hydro',
  reservoir: 'water dam storage', plants: 'coal thermal stock critical', prices: 'mcp rate dam rtm', exchange: 'iex pxil hpx mcp clearing dam rtm gdam', auctions: 'ra deep tender bid', traders: 'trading licensee margin', trader: 'licensee', utilities: 'discom',
  deals: 'tracker mapping', flow: 'corridor route interregional', schedules: 'wbes gna', summary: 'gna tgna remc', realtime: 'iex mcp rate market price today live dam rtm gdam', forecast: 'dam rtm day ahead spread', dam: 'day ahead market price tomorrow', rtm: 'real time market price', billing: 'invoice bill verification dsm', epm: 'enterprise portfolio procurement deviation dsm', ies: 'india energy stack dataset',
  'landed-cost': 'charges losses', documents: 'pdf regulation order',
}
const STATE_CODES: Record<string, string> = {
  'Uttar Pradesh': 'UP', Rajasthan: 'RJ', Punjab: 'PB', Haryana: 'HR', Delhi: 'DL NCT', 'Jammu & Kashmir': 'JK', Uttarakhand: 'UK', 'Himachal Pradesh': 'HP', Maharashtra: 'MH MSEB', Gujarat: 'GJ GEB', 'Madhya Pradesh': 'MP', Chhattisgarh: 'CG CSEB', Goa: 'GA',
  'Tamil Nadu': 'TN Tamilnadu', Karnataka: 'KA', Telangana: 'TS TG', 'Andhra Pradesh': 'AP', Kerala: 'KL', Puducherry: 'PY Pondicherry', 'West Bengal': 'WB', Bihar: 'BR', Odisha: 'OD Orissa', Jharkhand: 'JH', Sikkim: 'SK', Assam: 'AS', Meghalaya: 'ML', Tripura: 'TR', Manipur: 'MN', 'Arunachal Pradesh': 'AR', Nagaland: 'NL', Mizoram: 'MZ',
}
const squash = (s: string) => s.toLowerCase().replace(/ (state|ut)$/, '').replace(/[^a-z]/g, '')
const FULL_NAME = new Map(Object.entries(STATE_CODES).flatMap(([name, codes]) => [name, ...codes.split(' '), name.replace(/ Pradesh$/, '')].map((n) => [squash(n), name] as const)))
/** A state with its short name. The open access lists write states their own way, such as "Uttarpradesh State". */
const stateText = (s: string | null) => {
  if (!s) return null
  const name = FULL_NAME.get(squash(s)) ?? s
  return [...new Set([s, name, STATE_CODES[name]])].filter(Boolean).join(' ')
}
const place = (state: string | null, region: Region | null) => ({ state: stateText(state), region: region && `${REGION_NAME[region]} ${region}` })
const list = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ')

/** Pages, and the records whose lists every page loads anyway. */
export const BASE: Doc[] = [
  ...SECTIONS.filter((s) => s.views.length).map((s): Doc => ({ kind: 'page', title: s.label, note: s.group, words: s.short, path: `#/${s.id}` })),
  ...[HOME, ...SECTIONS].flatMap((s) => linksOf(s).map((v): Doc => ({ kind: 'page', title: v.label, note: s.views.length ? s.label : s === HOME ? 'After login' : s.group, words: `${v.id} ${PAGE_WORDS[v.id] ?? ''}`, path: v.path }))),
  ...atlas.map((a): Doc => {
    const s = demandStates.find((x) => x.state === a.state)
    return { kind: 'state', title: a.state, alias: STATE_CODES[a.state], note: a.region ? `${REGION_NAME[a.region]} Region` : undefined, words: 'demand peak load', facets: place(a.state, a.region), nums: s && { mw: s.peak, mu: s.energy, change: s.change }, path: '#/atlas', target: { kind: 'state', id: a.state } }
  }),
  ...coalPlants.map((p): Doc => ({ kind: 'plant', title: p.plant, note: list(p.state, p.region, p.status), words: 'thermal power station stock', facets: { ...place(p.state, p.region), status: p.status }, nums: { mw: p.mw, days: p.days, pct: p.pct }, path: '#/atlas/plants', target: { kind: 'plant', id: p.state }, locked: true })),
  ...reservoirs.map((r): Doc => {
    const status = r.departure < 0 ? 'Below normal' : 'Above normal'
    return { kind: 'reservoir', title: r.reservoir, note: list(r.state, r.region, status), words: 'water dam level storage', facets: { ...place(r.state, r.region), status }, nums: { pct: r.pct }, path: '#/atlas/reservoir', target: { kind: 'reservoir', id: r.state }, locked: true }
  }),
  ...hydroStations.map((h): Doc => ({ kind: 'hydro', title: h.station, note: list(h.state, h.region), words: 'hydel power plant', facets: place(h.state, h.region), nums: { mw: h.mw, mu: h.gen, change: h.change }, path: '#/atlas/hydro', locked: true })),
  ...licensees.map((t): Doc => ({ kind: 'trader', title: t.trader, note: t.mix.map(([p]) => p).join(', ') || 'Trading licensee', words: 'trading licensee', nums: { mu: t.volume, price: t.price, share: t.share, margin: t.margin, change: t.change }, path: '#/market/traders', target: { kind: 'trader', id: t.trader }, locked: true })),
  ...auctions.map((a): Doc => ({ kind: 'auction', title: a.buyer, note: list(a.platform, a.product, a.delivery, a.no), words: `reverse ra tender ${a.allocated === null ? 'notice upcoming' : 'result'}`, facets: { platform: a.platform, product: a.product, status: a.status, buyer: a.buyer }, nums: { mw: a.required, price: a.price }, path: '#/market/auctions', target: { kind: 'auction', id: a.no }, locked: true })),
  ...prices.DAM.map((p, b): Doc => ({ kind: 'block', title: `${blockTime(b)} to ${b === 95 ? '24:00' : blockTime(b + 1)}`, note: `Block ${b + 1}`, words: 'dam rtm day ahead real time', facets: { time: blockTime(b) }, nums: { dam: p.forecast, rtm: prices.RTM[b].forecast, price: p.forecast }, path: '#/market/dam', locked: true })),
]

/** Every open access seller and buyer, utility and deal. Loaded apart: the file is large, and for Level 2 only. */
export async function loadFull(): Promise<Doc[]> {
  const f = await import('./market-full.ts')
  const party = (kind: 'seller' | 'buyer', rows: typeof f.sellers) => rows.map((p): Doc => ({ kind, title: p.name, note: list(p.state, p.region, p.market), words: 'open access', facets: { ...place(p.state, p.region), product: p.market, trader: p.applicant }, nums: { mu: p.energy, mw: p.peak, share: p.share }, path: `#/market/${kind}s`, target: { kind, id: p.name }, locked: true }))
  return [
    ...f.utilities.map((u): Doc => ({ kind: 'utility', title: u.utility, note: list(u.state, u.top && `mostly from ${u.top}`), words: 'discom', facets: { ...place(u.state, null), trader: u.top }, nums: { mu: u.volume, price: u.price, change: u.change }, path: '#/market/utilities', target: { kind: 'utility', id: u.utility }, locked: true })),
    ...party('seller', f.sellers), ...party('buyer', f.buyers),
    ...f.deals.map((x): Doc => {
      const seller = x.seller === f.UNNAMED ? null : x.seller
      return { kind: 'deal', title: seller ? `${seller} to ${x.buyer}` : x.buyer, note: list(x.platform, x.product, `from ${dateText(x.from)}`, x.status), words: x.wbes, facets: { platform: x.platform, product: x.product, status: x.status, buyer: x.buyer, seller, trader: x.trader }, nums: { mw: x.mw, price: x.price }, path: '#/market/deals', target: { kind: 'deal', id: String(x.id) }, locked: true }
    }),
  ]
}
/** What an account may search. On Level 1 the figures of locked records are left out, so that no filter can give them away. */
export const docsFor = (level: 1 | 2, full: Doc[]) => (level === 2 ? [...BASE, ...full] : BASE.map((d) => (d.locked ? { ...d, nums: undefined, target: undefined } : d)))
