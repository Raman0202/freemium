/**
 * SAMPLE DATA. Every figure here is generated, not measured. Names of states, plants,
 * licensees and utilities are real so the screens read correctly; the numbers are not.
 * This module is the only place pages get data from: swap each export for an API call.
 */
import { avg, blockTime, sum } from '../lib/format.ts'
import { STATE_PATHS } from './india-map.ts'

/** Seeded noise in [-1, 1], so the same screen always shows the same numbers. */
function noise(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
  }
}
const one = (seed: string) => noise(seed)()
const bell = (h: number, mid: number, w: number) => Math.exp(-(((h - mid) / w) ** 2))
const blocks = Array.from({ length: 96 }, (_, b) => b)

export type Region = 'NR' | 'WR' | 'SR' | 'ER' | 'NER'
export const REGIONS: Region[] = ['NR', 'WR', 'SR', 'ER', 'NER']
export const REGION_NAME: Record<Region, string> = { NR: 'Northern', WR: 'Western', SR: 'Southern', ER: 'Eastern', NER: 'North-Eastern' }

/* ---------- Demand ---------- */
const STATE_PEAK: [string, Region, number][] = [
  ['Uttar Pradesh', 'NR', 22000], ['Rajasthan', 'NR', 18500], ['Punjab', 'NR', 9500], ['Haryana', 'NR', 9000], ['Delhi', 'NR', 5200],
  ['Jammu & Kashmir', 'NR', 3100], ['Uttarakhand', 'NR', 2400], ['Himachal Pradesh', 'NR', 2100], ['Chandigarh', 'NR', 280],
  ['Maharashtra', 'WR', 28500], ['Gujarat', 'WR', 21000], ['Madhya Pradesh', 'WR', 18000], ['Chhattisgarh', 'WR', 5200], ['Goa', 'WR', 700],
  ['Tamil Nadu', 'SR', 16500], ['Karnataka', 'SR', 15500], ['Telangana', 'SR', 14000], ['Andhra Pradesh', 'SR', 11500], ['Kerala', 'SR', 4300], ['Puducherry', 'SR', 400],
  ['West Bengal', 'ER', 8200], ['Bihar', 'ER', 6200], ['Odisha', 'ER', 5400], ['DVC', 'ER', 3300], ['Jharkhand', 'ER', 2000], ['Sikkim', 'ER', 120],
  ['Assam', 'NER', 1900], ['Meghalaya', 'NER', 400], ['Tripura', 'NER', 290], ['Manipur', 'NER', 250], ['Arunachal Pradesh', 'NER', 190], ['Nagaland', 'NER', 170], ['Mizoram', 'NER', 160],
]
export const demandStates = STATE_PEAK.map(([state, region, base]) => {
  const n = noise('dem' + state)
  const peak = Math.round(base * (1 + n() * 0.03))
  const short = n() > 0.55 ? Math.round(peak * 0.006 * (1 + n())) : 0
  return { state, region, peak, shortage: short, energy: (peak * 24 * (0.83 + n() * 0.04)) / 1000, change: n() * 4.5 }
})
const demandShape = (h: number) => 0.8 + 0.18 * bell(h, 10.5, 2.6) + 0.15 * bell(h, 18.7, 1.9) + 0.07 * bell(h, 14.5, 2.6) - 0.07 * bell(h, 3, 3)

export function demandCurve(region: Region | 'All') {
  const base = sum(STATE_PEAK.filter(([, r]) => region === 'All' || r === region).map((s) => s[2]))
  const n = noise('curve' + region)
  return blocks.map((b) => {
    const forecast = base * demandShape(b / 4)
    return { time: blockTime(b), actual: Math.round(forecast * (1 + 0.012 * Math.sin(b / 9) + n() * 0.004)), forecast: Math.round(forecast) }
  })
}

/* ---------- Generation ---------- */
const solarAt = (h: number) => Math.max(0, Math.sin((Math.PI * (h - 6.5)) / 11.3)) ** 1.3 * (h > 6.5 && h < 17.8 ? 1 : 0)
/** Generation minus demand, MW. Grid frequency rises above 50 Hz when it is positive and falls when negative. */
const imbalance = (() => {
  const n = noise('imbalance')
  return blocks.map((b) => Math.round(1300 * Math.sin(b / 4.3) + 700 * Math.sin(b / 1.9) + n() * 500 - 200))
})()
export const frequencyCurve = imbalance.map((mw) => 50 + mw / 30000)
export const generationCurve = (() => {
  const n = noise('gen')
  return demandCurve('All').map((d, b) => {
    const h = b / 4
    const solar = Math.round(82000 * solarAt(h))
    const wind = Math.round(8200 + 2600 * Math.cos(((h - 2) / 24) * 2 * Math.PI) + n() * 250)
    const hydro = Math.round(9500 + 13500 * bell(h, 18.8, 2.2) + 8500 * bell(h, 8, 1.8) + n() * 200)
    const nuclear = Math.round(7350 + n() * 30)
    return { time: d.time, thermal: d.actual + imbalance[b] - solar - wind - hydro - nuclear, solar, hydro, wind, nuclear }
  })
})()
const mu = (k: 'thermal' | 'solar' | 'hydro' | 'wind' | 'nuclear') => sum(generationCurve.map((g) => g[k])) / 4000
const totalMU = mu('thermal') + mu('solar') + mu('hydro') + mu('wind') + mu('nuclear')
export const fuels = ([
  ['Coal and lignite', 222, mu('thermal') * 0.97], ['Gas', 20.1, mu('thermal') * 0.03], ['Solar', 135, mu('solar')],
  ['Hydro', 51, mu('hydro')], ['Wind', 54, mu('wind')], ['Nuclear', 8.8, mu('nuclear')],
] as [string, number, number][]).map(([fuel, gw, gen]) => ({ fuel, gw, gen, plf: (gen / (gw * 24)) * 100, share: (gen / totalMU) * 100 }))

/* ---------- Hydro ---------- */
export const hydroStations = ([
  ['Tehri', 'Uttarakhand', 'NR', 1000], ['Nathpa Jhakri', 'Himachal Pradesh', 'NR', 1500], ['Bhakra', 'Himachal Pradesh', 'NR', 1379], ['Karcham Wangtoo', 'Himachal Pradesh', 'NR', 1045],
  ['Koldam', 'Himachal Pradesh', 'NR', 800], ['Dehar', 'Himachal Pradesh', 'NR', 990], ['Salal', 'Jammu & Kashmir', 'NR', 690], ['Baglihar', 'Jammu & Kashmir', 'NR', 900],
  ['Sardar Sarovar', 'Gujarat', 'WR', 1450], ['Indira Sagar', 'Madhya Pradesh', 'WR', 1000], ['Omkareshwar', 'Madhya Pradesh', 'WR', 520], ['Koyna', 'Maharashtra', 'WR', 1956],
  ['Srisailam', 'Andhra Pradesh', 'SR', 1670], ['Nagarjuna Sagar', 'Telangana', 'SR', 816], ['Sharavathy', 'Karnataka', 'SR', 1035], ['Kali Nagjhari', 'Karnataka', 'SR', 900], ['Idukki', 'Kerala', 'SR', 780],
  ['Upper Indravati', 'Odisha', 'ER', 600], ['Teesta V', 'Sikkim', 'ER', 510], ['Teesta III', 'Sikkim', 'ER', 1200], ['Purulia PSP', 'West Bengal', 'ER', 900],
  ['Ranganadi', 'Arunachal Pradesh', 'NER', 405], ['Kameng', 'Arunachal Pradesh', 'NER', 600], ['Kopili', 'Assam', 'NER', 200],
] as [string, string, Region, number][]).map(([station, state, region, mw]) => {
  const plf = 27 + one('hyd' + station) * 14
  return { station, state, region, mw, gen: (mw * 24 * plf) / 100000, plf, change: one('hydc' + station) * 9 }
})
const hydroMix: Record<Region, number> = { NR: 0.36, WR: 0.17, SR: 0.27, ER: 0.13, NER: 0.07 }
export const hydroCurve = generationCurve.map((g) => ({ time: g.time, ...(Object.fromEntries(REGIONS.map((r) => [r, Math.round(g.hydro * hydroMix[r])])) as Record<Region, number>) }))

export const reservoirs = ([
  ['Bhakra', 'Himachal Pradesh', 'NR', 512.06, 6.23], ['Pong', 'Himachal Pradesh', 'NR', 423.67, 6.16], ['Thein', 'Punjab', 'NR', 527.91, 2.34], ['Tehri', 'Uttarakhand', 'NR', 830, 2.62], ['Rihand', 'Uttar Pradesh', 'NR', 268.22, 5.65],
  ['Sardar Sarovar', 'Gujarat', 'WR', 138.68, 5.76], ['Ukai', 'Gujarat', 'WR', 105.16, 6.62], ['Indira Sagar', 'Madhya Pradesh', 'WR', 262.13, 9.75], ['Gandhi Sagar', 'Madhya Pradesh', 'WR', 399.9, 6.83], ['Koyna', 'Maharashtra', 'WR', 657.91, 2.65],
  ['Srisailam', 'Andhra Pradesh', 'SR', 269.75, 6.11], ['Nagarjuna Sagar', 'Telangana', 'SR', 179.83, 5.11], ['Linganamakki', 'Karnataka', 'SR', 554.43, 4.29], ['Supa', 'Karnataka', 'SR', 564, 4.12], ['Idukki', 'Kerala', 'SR', 732.43, 1.46], ['Mettur', 'Tamil Nadu', 'SR', 240.79, 2.65],
  ['Hirakud', 'Odisha', 'ER', 192.02, 4.82], ['Balimela', 'Odisha', 'ER', 462.08, 2.68], ['Indravati', 'Odisha', 'ER', 642, 1.46], ['Maithon', 'Jharkhand', 'ER', 146.3, 0.47],
  ['Khandong', 'Assam', 'NER', 719.3, 0.13], ['Umiam', 'Meghalaya', 'NER', 960.5, 0.12],
] as [string, string, Region, number, number][]).map(([reservoir, state, region, frl, cap]) => {
  const n = noise('res' + reservoir)
  const pct = 71 + n() * 20
  const normal = 66 + n() * 9
  return { reservoir, state, region, frl, level: frl - ((100 - pct) / 100) * (12 + 8 * Math.abs(n())), live: (cap * pct) / 100, cap, pct, normal, departure: pct - normal }
})
export function reservoirBy(key: 'region' | 'state') {
  return [...Map.groupBy(reservoirs, (r) => r[key])].map(([name, rs]) => {
    const live = sum(rs.map((r) => r.live)), cap = sum(rs.map((r) => r.cap))
    return { name: name as string, region: rs[0].region, reservoirs: rs.length, below: rs.filter((r) => r.departure < 0).length, live, cap, pct: (live / cap) * 100, normal: sum(rs.map((r) => r.normal * r.cap)) / cap }
  })
}

/* ---------- Coal ---------- */
const PLANTS: [string, string, Region, number][] = [
  ['Singrauli STPS', 'Uttar Pradesh', 'NR', 2000], ['Rihand STPS', 'Uttar Pradesh', 'NR', 3000], ['Anpara TPS', 'Uttar Pradesh', 'NR', 2630], ['Obra TPS', 'Uttar Pradesh', 'NR', 1000], ['Lalitpur TPS', 'Uttar Pradesh', 'NR', 1980],
  ['Suratgarh TPS', 'Rajasthan', 'NR', 1500], ['Chhabra TPP', 'Rajasthan', 'NR', 2320], ['Kota TPS', 'Rajasthan', 'NR', 1240], ['Kalisindh TPS', 'Rajasthan', 'NR', 1200],
  ['Ropar TPS', 'Punjab', 'NR', 840], ['Rajpura TPP', 'Punjab', 'NR', 1400], ['Talwandi Sabo TPP', 'Punjab', 'NR', 1980], ['Jhajjar IGSTPP', 'Haryana', 'NR', 1500], ['Panipat TPS', 'Haryana', 'NR', 710],
  ['Vindhyachal STPS', 'Madhya Pradesh', 'WR', 4760], ['Sasan UMTPP', 'Madhya Pradesh', 'WR', 3960], ['Shree Singaji TPP', 'Madhya Pradesh', 'WR', 2520], ['Satpura TPS', 'Madhya Pradesh', 'WR', 500],
  ['Chandrapur STPS', 'Maharashtra', 'WR', 2920], ['Koradi TPS', 'Maharashtra', 'WR', 2190], ['Tiroda TPS', 'Maharashtra', 'WR', 3300], ['Solapur STPS', 'Maharashtra', 'WR', 1320], ['Bhusawal TPS', 'Maharashtra', 'WR', 1210],
  ['Mundra UMTPP', 'Gujarat', 'WR', 4000], ['Wanakbori TPS', 'Gujarat', 'WR', 2270], ['Ukai TPS', 'Gujarat', 'WR', 1110], ['Korba STPS', 'Chhattisgarh', 'WR', 2600], ['Sipat STPS', 'Chhattisgarh', 'WR', 2980], ['Lara STPS', 'Chhattisgarh', 'WR', 1600],
  ['Ramagundam STPS', 'Telangana', 'SR', 2600], ['Kothagudem TPS', 'Telangana', 'SR', 1800], ['Singareni TPP', 'Telangana', 'SR', 1200], ['Simhadri STPS', 'Andhra Pradesh', 'SR', 2000], ['Rayalaseema TPP', 'Andhra Pradesh', 'SR', 1650], ['Dr. N. Tata Rao TPS', 'Andhra Pradesh', 'SR', 2560],
  ['Raichur TPS', 'Karnataka', 'SR', 1720], ['Bellary TPS', 'Karnataka', 'SR', 1700], ['Kudgi STPS', 'Karnataka', 'SR', 2400], ['Mettur TPS', 'Tamil Nadu', 'SR', 1440], ['North Chennai TPS', 'Tamil Nadu', 'SR', 1830], ['Vallur TPP', 'Tamil Nadu', 'SR', 1500],
  ['Farakka STPS', 'West Bengal', 'ER', 2100], ['Mejia TPS', 'West Bengal', 'ER', 2340], ['Sagardighi TPP', 'West Bengal', 'ER', 1600], ['Kahalgaon STPS', 'Bihar', 'ER', 2340], ['Barh STPS', 'Bihar', 'ER', 3300], ['Nabinagar STPP', 'Bihar', 'ER', 1980],
  ['Talcher STPS', 'Odisha', 'ER', 3000], ['Darlipali STPS', 'Odisha', 'ER', 1600], ['Ib Valley TPS', 'Odisha', 'ER', 1740], ['Koderma TPS', 'Jharkhand', 'ER', 1000], ['North Karanpura STPP', 'Jharkhand', 'ER', 1980], ['Bongaigaon TPS', 'Assam', 'NER', 750],
]
export type CoalStatus = 'Critical' | 'Below norm' | 'Adequate'
/** CEA convention: stock under 25% of the normative requirement is critical. */
export const coalStatus = (pct: number): CoalStatus => (pct < 25 ? 'Critical' : pct < 80 ? 'Below norm' : 'Adequate')
export const coalPlants = PLANTS.map(([plant, state, region, mw]) => {
  const n = noise('coal' + plant)
  const req = (mw * 24 * 0.78 * 0.67) / 1000 // kt/day at 78% PLF, 0.67 kg/kWh
  const norm = req * (n() > 0 ? 17 : 26)
  const pct = Math.max(9, 68 + n() * 58)
  return { plant, state, region, mw, req, stock: (norm * pct) / 100, norm, pct, days: (norm * pct) / 100 / req, status: coalStatus(pct) }
})
export type CoalPlant = (typeof coalPlants)[number]
export function coalBy(key: 'region' | 'state') {
  return [...Map.groupBy(coalPlants, (p) => p[key])].map(([name, ps]) => {
    const [mw, req, stock, norm] = (['mw', 'req', 'stock', 'norm'] as const).map((k) => sum(ps.map((p) => p[k])))
    const pct = (stock / norm) * 100
    return { name: name as string, region: ps[0].region, plants: ps.length, critical: ps.filter((p) => p.status === 'Critical').length, mw, req, stock, norm, pct, days: stock / req, status: coalStatus(pct) }
  })
}

/* ---------- Solar and wind ---------- */
const RE: [string, Region, number, number][] = [
  ['Rajasthan', 'NR', 37500, 5200], ['Gujarat', 'WR', 26000, 14200], ['Maharashtra', 'WR', 17500, 5600], ['Tamil Nadu', 'SR', 12200, 12000], ['Karnataka', 'SR', 10900, 8100],
  ['Madhya Pradesh', 'WR', 6400, 3300], ['Andhra Pradesh', 'SR', 6200, 4400], ['Telangana', 'SR', 5100, 130], ['Uttar Pradesh', 'NR', 3900, 0], ['Haryana', 'NR', 2300, 0], ['Punjab', 'NR', 1500, 0], ['Kerala', 'SR', 1800, 70], ['Chhattisgarh', 'WR', 1500, 0], ['Odisha', 'ER', 800, 0], ['Bihar', 'ER', 400, 0],
]
const share = (rows: number[]) => { const t = sum(rows); return rows.map((x) => x / t) }
const solarShare = share(RE.map((r) => r[2] * (1 + one('s' + r[0]) * 0.08)))
const windShare = share(RE.map((r) => r[3] * (1 + one('w' + r[0]) * 0.15)))
export const reStates = RE.map(([state, region, solarMW, windMW], i) => {
  const solarGen = mu('solar') * solarShare[i]
  const windGen = windMW ? mu('wind') * windShare[i] : null
  return { state, region, solarMW, solarGen, solarCuf: (solarGen * 100000) / (solarMW * 24), windMW: windMW || null, windGen, windCuf: windGen && (windGen * 100000) / (windMW * 24) }
})

/* ---------- Generation by region ---------- */
/** Each region's part of installed capacity and of generation, by source. Each list adds up to 1, so regions add up to `fuels`. */
const regionParts: Record<string, { gw: number[]; gen: number[] }> = (() => {
  const by = (v: (r: Region) => number) => share(REGIONS.map(v))
  const uneven = (parts: number[], key: string) => share(parts.map((p, i) => p * (1 + one(key + REGIONS[i]) * 0.08)))
  const coal = by((r) => sum(PLANTS.filter((p) => p[2] === r).map((p) => p[3])))
  const gas = [0.23, 0.44, 0.26, 0, 0.07], nuclear = [0.25, 0.37, 0.38, 0, 0]
  const re = (r: Region, k: 'solarMW' | 'solarGen' | 'windMW' | 'windGen') => sum(reStates.filter((s) => s.region === r).map((s) => s[k] ?? 0))
  const hydro = by((r) => sum(hydroCurve.map((h) => h[r])))
  return {
    'Coal and lignite': { gw: coal, gen: uneven(coal, 'coalgen') }, Gas: { gw: gas, gen: uneven(gas, 'gasgen') }, Nuclear: { gw: nuclear, gen: uneven(nuclear, 'nucgen') },
    Hydro: { gw: uneven(hydro, 'hydrogw'), gen: hydro }, Solar: { gw: by((r) => re(r, 'solarMW')), gen: by((r) => re(r, 'solarGen')) }, Wind: { gw: by((r) => re(r, 'windMW')), gen: by((r) => re(r, 'windGen')) },
  }
})()
/** `fuels` for one region, without the sources it does not have. */
export function fuelsOf(region: Region | 'All') {
  if (region === 'All') return fuels
  const at = REGIONS.indexOf(region)
  const rows = fuels.filter((f) => regionParts[f.fuel].gw[at] > 0).map((f) => {
    const parts = regionParts[f.fuel], gw = f.gw * parts.gw[at], gen = f.gen * parts.gen[at]
    return { fuel: f.fuel, gw, gen, plf: (gen / (gw * 24)) * 100 }
  })
  const all = sum(rows.map((r) => r.gen))
  return rows.map((r) => ({ ...r, share: (r.gen / all) * 100 }))
}

/* ---------- Prices ---------- */
export const PRICE_CAP = 10
const clampPrice = (p: number) => Math.min(PRICE_CAP, Math.max(0.5, p))
export type Market = 'DAM' | 'RTM'
function priceCurve(m: Market) {
  const n = noise('price' + m)
  const rtm = m === 'RTM'
  return blocks.map((b) => {
    const h = b / 4
    const base = 3.5 + 3.9 * bell(h, 8.3, 1.6) + 5.6 * bell(h, 18.6, 2) - 1.4 * bell(h, 12.8, 2.6) - 0.5 * bell(h, 2.5, 2.5) + (rtm ? 0.45 * Math.sin(b / 5) - 0.15 : 0)
    const forecast = clampPrice(base + n() * 0.12)
    const width = (rtm ? 0.8 : 0.5) + 0.08 * base
    const previous = clampPrice(base * (1 + 0.05 * Math.sin(b / 11)) + n() * 0.3)
    return { block: b + 1, time: blockTime(b), forecast, low: clampPrice(forecast - width), high: clampPrice(forecast + width), previous, change: forecast - previous }
  })
}
export const prices: Record<Market, ReturnType<typeof priceCurve>> = { DAM: priceCurve('DAM'), RTM: priceCurve('RTM') }
export const hourly = (rows: (typeof prices)['DAM']) => Array.from({ length: 24 }, (_, h) => {
  const q = rows.slice(h * 4, h * 4 + 4)
  const m = (k: 'forecast' | 'low' | 'high' | 'previous' | 'change') => avg(q.map((r) => r[k]))
  return { block: h + 1, time: q[0].time, forecast: m('forecast'), low: m('low'), high: m('high'), previous: m('previous'), change: m('change') }
})
export const spread = prices.DAM.map((d, i) => ({ time: d.time, dam: d.forecast, rtm: prices.RTM[i].forecast, spread: prices.RTM[i].forecast - d.forecast }))

/* ---------- Market monitoring ---------- */
export const EXCHANGES = ['IEX', 'PXIL', 'HPX'] as const
const PRODUCTS: [string, string, number, number][] = [
  ['DAM', 'Day-ahead', 185, 4.4], ['RTM', 'Real-time', 128, 4.1], ['GDAM', 'Green day-ahead', 27, 4.6], ['HPDAM', 'High price day-ahead', 0.4, 11.8], ['DAC', 'Day-ahead contingency', 5.2, 5.1],
  ['Intraday', 'Term-ahead', 1.4, 5.3], ['Daily', 'Term-ahead', 6.1, 4.9], ['Weekly', 'Term-ahead', 4.4, 4.8], ['Monthly', 'Term-ahead', 12.6, 5], ['Any-day', 'Single-sided reverse auction', 9.8, 5.2],
]
const EX_SHARE: Record<string, [number, number, number]> = { 'Day-ahead': [0.995, 0.003, 0.002], 'Real-time': [0.996, 0.002, 0.002], 'Green day-ahead': [0.97, 0.02, 0.01] }
export const products = PRODUCTS.flatMap(([product, market, vol, price]) => EXCHANGES.map((exchange, i) => {
  const n = noise('prod' + product + exchange)
  const cleared = vol * (EX_SHARE[market] ?? [0.52, 0.29, 0.19])[i]
  const p = price * (1 + n() * 0.04)
  return { product, market, exchange, buy: cleared * (1.5 + n() * 0.3), sell: cleared * (1.7 + n() * 0.4), cleared, price: p, change: n() * 8 }
}))
export const traders = ([
  ['PTC India', 'I', 98], ['NTPC Vidyut Vyapar Nigam', 'I', 61], ['Adani Enterprises', 'I', 48], ['Tata Power Trading', 'I', 37], ['Manikaran Power', 'I', 31], ['Kreate Energy', 'I', 24], ['Arunachal Pradesh Power', 'I', 19],
  ['JSW Power Trading', 'I', 17], ['GMR Energy Trading', 'I', 14], ['Refex Industries', 'I', 9], ['Instinct Infra & Power', 'II', 6], ['Shree Cement', 'II', 5], ['Ambitious Power Trading', 'III', 3], ['Statkraft Markets', 'II', 3],
] as [string, string, number][]).map(([trader, category, v]) => {
  const n = noise('trd' + trader)
  const volume = v * (1 + n() * 0.1)
  return { trader, category: `Category ${category}`, volume, price: 4.7 + n() * 0.6, margin: 3.2 + n() * 2.4, change: n() * 9, share: 0 }
}).map((t, _, all) => ({ ...t, share: (t.volume / sum(all.map((x) => x.volume))) * 100 }))

export const entities = ([
  ['UPPCL', 'DISCOM', 'Uttar Pradesh', 38, 1], ['PSPCL', 'DISCOM', 'Punjab', 24, 2], ['MSEDCL', 'DISCOM', 'Maharashtra', 31, 4], ['GUVNL', 'DISCOM', 'Gujarat', 29, 6], ['TNPDCL', 'DISCOM', 'Tamil Nadu', 33, 3], ['TGSPDCL', 'DISCOM', 'Telangana', 27, 2],
  ['APEPDCL', 'DISCOM', 'Andhra Pradesh', 18, 5], ['RUVITL', 'DISCOM', 'Rajasthan', 12, 14], ['WBSEDCL', 'DISCOM', 'West Bengal', 9, 11], ['BSPHCL', 'DISCOM', 'Bihar', 14, 1], ['KSEBL', 'DISCOM', 'Kerala', 11, 3], ['HPSEBL', 'DISCOM', 'Himachal Pradesh', 8, 2],
  ['Jindal Power', 'Generator', 'Chhattisgarh', null, 26], ['Sembcorp Energy', 'Generator', 'Andhra Pradesh', null, 22], ['Teesta Urja', 'Generator', 'Sikkim', null, 7], ['Jhabua Power', 'Generator', 'Madhya Pradesh', null, 11], ['MB Power', 'Generator', 'Madhya Pradesh', null, 13], ['DB Power', 'Generator', 'Chhattisgarh', null, 15],
  ['Indian Railways', 'Open access consumer', 'Multiple', 6, null], ['Hindalco', 'Open access consumer', 'Odisha', 4, 1],
] as [string, string, string, number | null, number | null][]).map(([entity, type, state, b, s]) => {
  const n = noise('ent' + entity)
  const buy = b && b * (1 + n() * 0.1)
  const sell = s && s * (1 + n() * 0.1)
  return { entity, type, state, buy, sell, net: (sell ?? 0) - (buy ?? 0), price: 4.4 + n() * 0.9 }
})
export const bidAreas = ([
  ['A1', 'NER', 4, 7], ['A2', 'NER', 5, 3], ['E1', 'ER', 21, 34], ['E2', 'ER', 7, 13], ['N1', 'NR', 24, 9], ['N2', 'NR', 58, 41], ['N3', 'NR', 33, 6],
  ['S1', 'SR', 46, 35], ['S2', 'SR', 27, 19], ['S3', 'SR', 13, 2], ['W1', 'WR', 41, 32], ['W2', 'WR', 38, 49], ['W3', 'WR', 23, 90],
] as [string, Region, number, number][]).map(([area, region, buy, sell]) => {
  const p = one('area' + area) * 0.05
  return { area, region, regionName: REGION_NAME[region], buy, sell, net: sell - buy, price: 4.4 + (region === 'SR' ? 0.35 : 0) + p }
})
/** Energy sold from region to region, MU. Each region's flows add up to its purchase and sale in `bidAreas`; the split between buyers is a placeholder. */
export const regionFlows = (() => {
  const total = sum(bidAreas.map((a) => a.sell)), viaExchange = 0.18
  const of = (r: Region, k: 'buy' | 'sell') => sum(bidAreas.filter((a) => a.region === r).map((a) => a[k]))
  return REGIONS.flatMap((r) => [
    ...REGIONS.map((to) => ({ from: r as string, to: to as string, value: (of(r, 'sell') * of(to, 'buy') * (1 - viaExchange)) / total })),
    { from: r, to: 'Exchange', value: of(r, 'sell') * viaExchange },
    { from: 'Exchange', to: r, value: of(r, 'buy') * viaExchange },
  ])
})()

/* ---------- BESS ---------- */
export const bessProjects = ([
  ['Rajasthan BESS 1', 'Rajasthan', 500, 1000, 'Operational'], ['Rajasthan BESS 2', 'Rajasthan', 250, 500, 'Under construction'], ['Gujarat BESS 1', 'Gujarat', 200, 400, 'Operational'], ['Gujarat BESS 2', 'Gujarat', 350, 700, 'Awarded'],
  ['Maharashtra BESS 1', 'Maharashtra', 300, 600, 'Under construction'], ['Delhi BESS 1', 'Delhi', 20, 40, 'Operational'], ['Chhattisgarh BESS 1', 'Chhattisgarh', 40, 120, 'Operational'], ['Kerala BESS 1', 'Kerala', 125, 500, 'Awarded'],
  ['Tamil Nadu BESS 1', 'Tamil Nadu', 500, 1000, 'Under construction'], ['Andhra Pradesh BESS 1', 'Andhra Pradesh', 225, 450, 'Awarded'], ['Telangana BESS 1', 'Telangana', 250, 500, 'Awarded'], ['Karnataka BESS 1', 'Karnataka', 100, 200, 'Under construction'], ['Uttar Pradesh BESS 1', 'Uttar Pradesh', 150, 600, 'Awarded'],
] as [string, string, number, number, string][]).map(([project, state, mw, mwh, status]) => {
  const n = noise('bess' + project)
  const live = status === 'Operational'
  return { project, state, mw, mwh, hours: mwh / mw, availability: live ? 96.5 + n() * 1.8 : null, rte: live ? 86 + n() * 1.6 : null, status }
})

/** Example result on the BESS start screen. Fixed figures: money in Rs crore, LCOS in Rs/MWh, hourly MW. */
const sampleCharge = [2, 4, 8, 8, 2, 0, 0, 0, 4, 4, 40, 68, 76, 84, 36, 1, 0, 0, 0, 0, 0, 0, 1, 16]
const sampleDischarge = [48, 28, 0, 0, 2, 4, 28, 32, 12, 0, 0, 0, 0, 0, 0, 2, 12, 24, 48, 52, 16, 4, 4, 2]
export const bessSample = {
  mwh: 400, npv: 57, irr: 11.6, lcos: 5850,
  hours: sampleCharge.map((c, h) => ({ time: `${String(h).padStart(2, '0')}:00`, charge: -c, discharge: sampleDischarge[h] })),
  mws: [100, 200],
  sizes: [
    { mwh: 200, cells: [{ npv: 27.2, irr: 11.4 }, { npv: -3.68, irr: 8.7 }] },
    { mwh: 400, cells: [{ npv: 57, irr: 11.6 }, { npv: 54.4, irr: 11.4 }] },
  ],
}

/* ---------- IES ---------- */
export const datasets = [
  ['Discom tariff orders', 'Tariff', 'SERC', 'Open', 'Published'], ['ToD tariff schedules', 'Tariff', 'DISCOM', 'Open', 'Published'], ['ARR filings', 'Regulatory', 'DISCOM', 'Open', 'Published'], ['Smart meter interval data', 'Metering', 'DISCOM', 'Consent', 'Published'],
  ['Consumer billing history', 'Metering', 'DISCOM', 'Consent', 'Published'], ['Feeder load profile', 'Network', 'DISCOM', 'Grant', 'Published'], ['Outage events', 'Network', 'DISCOM', 'Grant', 'Published'], ['DER registry', 'Asset', 'DISCOM', 'Grant', 'Draft'],
  ['EV charging stations', 'Asset', 'CPO', 'Open', 'Published'], ['Day-ahead market prices', 'Market', 'Power exchange', 'Open', 'Published'], ['State generation schedule', 'Market', 'SLDC', 'Grant', 'Draft'],
].map(([dataset, category, provider, access, status], i) => ({ dataset, category, provider, access, version: `1.${i % 4}`, status }))
const CONSUMERS = ['Energy analytics firm', 'Trading licensee', 'EV aggregator', 'Research institute', 'DER aggregator', 'Financial institution']
export const accessRequests = Array.from({ length: 16 }, (_, i) => ({
  id: `REQ-${2041 - i}`, dataset: datasets[(i * 3) % datasets.length].dataset, consumer: CONSUMERS[(i * 5) % 6], purpose: ['Load forecasting', 'Tariff analysis', 'Demand response', 'Credit assessment'][i % 4], days: [30, 90, 180, 365][i % 4],
  status: ['Pending', 'Approved', 'Approved', 'Denied', 'Pending'][i % 5],
}))
export const grants = accessRequests.filter((r) => r.status === 'Approved').map((r, i) => ({ id: r.id.replace('REQ', 'GRT'), dataset: r.dataset, consumer: r.consumer, days: r.days, used: [184, 12, 967, 45, null, 310, 78][i % 7], status: i === 4 ? 'Revoked' : 'Active' }))
export const transactions = Array.from({ length: 42 }, (_, i) => {
  const n = noise('tx' + i)
  const failed = i % 13 === 5
  return { id: `TXN-${90412 - i}`, action: ['search', 'select', 'init', 'confirm', 'status'][i % 5], callback: ['on_search', 'on_select', 'on_init', 'on_confirm', 'on_status'][i % 5], consumer: CONSUMERS[(i * 5) % 6], latency: failed ? null : Math.round(310 + n() * 190), status: failed ? 'Failed' : 'Success' }
})

/* ---------- Billing Desk ---------- */
type BillInput = { type: 'Generator' | 'DSM' | 'DISCOM' | 'SLDC'; charge: string; qty: number; unit: string; rate: number; rateUnit: string; /** Turns quantity x rate into ₹ lakh. */ toLakh: number; source: string; /** What the source says; null until the bill is checked. */ records: { qty: number; rate: number } | null }
const perKWh = { unit: 'MU', rateUnit: '₹/kWh', toLakh: 10 } // 1 MU at ₹1/kWh is ₹10 lakh
const BILLS: BillInput[] = [
  { type: 'Generator', charge: 'Energy charge', qty: 62.4, rate: 3.42, ...perKWh, source: 'REA and PPA', records: { qty: 60.8, rate: 3.42 } },
  { type: 'Generator', charge: 'Capacity charge', qty: 120, unit: 'MW', rate: 9.6, rateUnit: '₹ lakh/MW', toLakh: 1, source: 'REA and PPA', records: { qty: 120, rate: 9.6 } },
  { type: 'DSM', charge: 'Deviation, week 1', qty: 1.8, rate: 3.1, ...perKWh, source: 'Weekly DSM account', records: { qty: 1.6, rate: 3.1 } },
  { type: 'DSM', charge: 'Deviation, week 2', qty: 1.2, rate: 3.1, ...perKWh, source: 'Weekly DSM account', records: { qty: 1.2, rate: 3.1 } },
  { type: 'DISCOM', charge: 'Wheeling charge', qty: 21.3, rate: 0.68, ...perKWh, source: 'Tariff order', records: { qty: 21.3, rate: 0.64 } },
  { type: 'DISCOM', charge: 'Cross-subsidy surcharge', qty: 9.1, rate: 1.42, ...perKWh, source: 'Meter data', records: { qty: 9.1, rate: 1.42 } },
  { type: 'SLDC', charge: 'System operation charge', qty: 340, unit: 'MW', rate: 1850, rateUnit: '₹/MW', toLakh: 1e-5, source: 'SLDC fee order', records: { qty: 340, rate: 1850 } },
  { type: 'SLDC', charge: 'Scheduling charge', qty: 30, unit: 'days', rate: 2000, rateUnit: '₹/day', toLakh: 1e-5, source: 'SLDC fee order', records: null },
]
/** Amounts are in ₹ lakh. A bill is verified when nothing was billed above or below the records. */
export const bills = BILLS.map((b, i) => {
  const billed = b.qty * b.rate * b.toLakh
  const payable = b.records && b.records.qty * b.records.rate * b.toLakh
  const excess = payable === null ? null : billed - payable
  const status: 'Verified' | 'Mismatch' | 'Pending' = excess === null ? 'Pending' : Math.abs(excess) < 0.005 ? 'Verified' : 'Mismatch'
  return { ...b, id: `BIL-${3124 - i}`, billed, payable, excess, status }
})
export type Bill = (typeof bills)[number]

/* ---------- Power Atlas: one row per state and UT on the map ---------- */
const EXTRA_REGION: Record<string, Region> = { Ladakh: 'NR', 'Dadra and Nagar Haveli and Daman and Diu': 'WR' }
const total = <R extends { state: string }>(rows: R[], state: string, v: (r: R) => number | null) => sum(rows.filter((r) => r.state === state).map((r) => v(r) ?? 0)) || null
const coalStates = coalBy('state')
export const atlas = Object.keys(STATE_PATHS).map((state) => {
  const demand = demandStates.find((s) => s.state === state)
  return {
    state, region: demand?.region ?? EXTRA_REGION[state] ?? null, demand: demand?.peak ?? null, coal: coalStates.find((c) => c.name === state)?.pct ?? null,
    solar: total(reStates, state, (r) => r.solarGen), wind: total(reStates, state, (r) => r.windGen), hydro: total(hydroStations, state, (r) => r.mw), bess: total(bessProjects, state, (r) => r.mw),
  }
})
export type AtlasRow = (typeof atlas)[number]

/* ---------- Power Atlas: everything for one 15-minute block (0-95) ---------- */
/** Average MW cleared over a day, from the daily volumes in MU. */
const clearedMW = (match: (product: string, market: string) => boolean) => (sum(PRODUCTS.filter(([p, m]) => match(p, m)).map((p) => p[2])) * 1000) / 24
export function blockSnapshot(b: number) {
  const { time: _, thermal, ...rest } = generationCurve[b]
  const gas = Math.round(thermal * 0.03) // same split as `fuels`, where thermal is coal, lignite and gas
  const generation = { thermal: thermal - gas, ...rest, gas }
  const demand = demandCurve('All')[b].actual
  const peaks = sum(demandStates.map((s) => s.peak))
  const dam = prices.DAM[b].forecast
  const cleared = (m: string) => clearedMW((p) => p === m) * demandShape(b / 4) * (1 + one('mcv' + m + b) * 0.03)
  return {
    demand, generation, totalGeneration: sum(Object.values(generation)),
    states: Object.fromEntries(atlas.map((s) => [s.state, s.demand && (s.demand / peaks) * demand])) as Record<string, number | null>,
    // HPDAM has its own, higher ceiling than PRICE_CAP. TAM contracts are not priced by block, so it is the latest price.
    prices: { RTM: prices.RTM[b].forecast, DAM: dam, GDAM: clampPrice(dam * 1.04 + one('gdam' + b) * 0.15), HPDAM: 10.6 + dam * 0.3 + one('hpdam' + b) * 0.05, TAM: 4.9 },
    /** Market clearing volume, MW. */
    volumes: { RTM: cleared('RTM'), DAM: cleared('DAM'), GDAM: cleared('GDAM'), HPDAM: cleared('HPDAM'), TAM: clearedMW((_, m) => m === 'Term-ahead') },
  }
}

/** Winter mean temperature, °C: by region, with the hill states and islands set apart. */
const WARMTH: Record<Region, number> = { NR: 15, WR: 23, SR: 26, ER: 20, NER: 18 }
const WARMTH_BY_STATE: Record<string, number> = { Ladakh: -6, 'Jammu & Kashmir': 6, 'Himachal Pradesh': 9, Uttarakhand: 11, Sikkim: 8, 'Arunachal Pradesh': 12 }

/** One state in one 15-minute block (0-95). `demand` and `supply` are null where the state reports none. */
export function stateSnapshot(state: string, b: number) {
  const row = atlas.find((s) => s.state === state)!
  const reported = demandStates.find((s) => s.state === state)
  const demand = blockSnapshot(b).states[state]
  const re = reStates.find((r) => r.state === state)
  const capacity = {
    coal: total(coalPlants, state, (p) => p.mw), solar: re?.solarMW ?? null, wind: re?.windMW ?? null, hydro: row.hydro,
  }
  const n = noise('wx' + state)
  const day = Math.cos(((b / 4 - 15) / 24) * 2 * Math.PI) // 1 at 15:00, -1 at 03:00
  const cloud = Math.round(38 + n() * 34)
  return {
    demand, supply: demand && reported ? demand * (1 - reported.shortage / reported.peak) : null,
    capacity, installed: sum(Object.values(capacity).map((v) => v ?? 0)) || null,
    weather: {
      temp: (WARMTH_BY_STATE[state] ?? (row.region ? WARMTH[row.region] : 28)) + n() * 2 + day * 5,
      rain: Math.max(0, (cloud - 55) / 10), humidity: 62 + n() * 16 - day * 12, wind: 10 + n() * 4 + day * 3, cloud,
    },
  }
}
