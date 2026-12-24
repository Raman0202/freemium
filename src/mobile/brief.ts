import * as d from '../data/index.ts'
import { blockTime, fmt, sum } from '../lib/format.ts'

/** One finding: what it is, the figure behind it, and where to read more. `watch` marks what needs attention. */
export type Finding = { kind: 'demand' | 'balance' | 'price' | 'low' | 'spread' | 'coal' | 'water' | 'traders' | 'area' | 'buyer'; watch?: boolean; head: string; note: string; path: string }

const HOURS_2 = 8 // blocks
/** First block of the two hours with the lowest (or, with sign -1, highest) average, and that average. */
export function bestWindow(values: number[], sign: 1 | -1 = 1) {
  let at = 0, best = Infinity
  for (let b = 0; b + HOURS_2 <= values.length; b++) {
    const mean = sum(values.slice(b, b + HOURS_2)) / HOURS_2
    if (mean * sign < best) { best = mean * sign; at = b }
  }
  return { at, mean: best * sign }
}

const DEMAND = d.demandCurve('All')
const DAM = d.prices.DAM.map((p) => p.forecast), RTM = d.prices.RTM.map((p) => p.forecast)

function demandAhead(b: number, path: string): Finding[] {
  const to = Math.min(95, b + HOURS_2)
  if (to === b) return []
  const now = DEMAND[b].forecast, by = DEMAND[to].forecast - now
  return [{ kind: 'demand', path, head: `Demand ${by < 0 ? 'falls' : 'rises'} ${fmt(Math.abs(by))} MW by ${blockTime(to)}`, note: `Forecast ${fmt(DEMAND[to].forecast)} MW, ${fmt(Math.abs(by / now) * 100, 1)}% ${by < 0 ? 'lower' : 'higher'}` }]
}
function priceAhead(b: number, path: string): Finding {
  const left = DAM.slice(b), top = Math.max(...left), at = b + left.indexOf(top)
  return at === b
    ? { kind: 'price', path, head: 'DAM price is at its peak', note: `₹${fmt(top, 2)}/kWh, the highest left today` }
    : { kind: 'price', path, watch: top >= 8, head: `DAM price peaks at ₹${fmt(top, 2)} at ${blockTime(at)}`, note: `₹${fmt(DAM[b], 2)}/kWh in this block` }
}
function balance(b: number, path: string): Finding {
  const { time: _, ...by } = d.generationCurve[b]
  const gap = sum(Object.values(by)) - DEMAND[b].actual, hz = d.frequencyCurve[b], off = hz < 49.9 || hz > 50.05
  return { kind: 'balance', path, watch: off, head: `Generation is ${fmt(Math.abs(gap))} MW ${gap < 0 ? 'below' : 'above'} demand`, note: `${fmt(hz, 2)} Hz, ${off ? 'outside' : 'inside'} the 49.90 to 50.05 band` }
}
function coal(path: string): Finding {
  const low = d.coalPlants.toSorted((x, y) => x.days - y.days)[0], n = d.coalPlants.filter((p) => p.status === 'Critical').length
  return { kind: 'coal', path, watch: n > 0, head: n ? `${n} coal plant${n > 1 ? 's' : ''} at critical stock` : 'No coal plant at critical stock', note: `Lowest is ${low.plant}, ${fmt(low.days, 1)} days` }
}
function water(path: string): Finding {
  const low = d.reservoirs.toSorted((x, y) => x.departure - y.departure)[0], n = d.reservoirs.filter((r) => r.departure < 0).length
  return { kind: 'water', path, head: `${n} of ${d.reservoirs.length} reservoirs below normal`, note: `Furthest from normal is ${low.reservoir}, ${fmt(low.pct)}% full` }
}
const span = (b: number) => `${blockTime(b)} to ${blockTime(b + HOURS_2)}`
function windows(path: string): Finding[] {
  const low = bestWindow(DAM), high = bestWindow(DAM, -1)
  return [
    { kind: 'low', path, head: `Cheapest two hours: ${span(low.at)}`, note: `DAM averages ₹${fmt(low.mean, 2)}/kWh` },
    { kind: 'price', path, watch: true, head: `Costliest two hours: ${span(high.at)}`, note: `DAM averages ₹${fmt(high.mean, 2)}/kWh, ${fmt(high.mean / low.mean, 1)} times as much` },
  ]
}
function spread(path: string): Finding {
  const gap = RTM.map((r, i) => DAM[i] - r), top = Math.max(...gap)
  return { kind: 'spread', path, head: `RTM is cheaper than DAM in ${gap.filter((g) => g > 0).length} of 96 blocks`, note: top > 0 ? `Up to ₹${fmt(top, 2)}/kWh cheaper, at ${blockTime(gap.indexOf(top))}` : 'DAM is the cheaper market all day' }
}
function market(): Finding[] {
  const top3 = d.traders.toSorted((x, y) => y.share - x.share).slice(0, 3)
  const areas = d.bidAreas.toSorted((x, y) => y.price - x.price), high = areas[0], low = areas.at(-1)!
  const buyer = d.entities.toSorted((x, y) => x.net - y.net)[0]
  return [
    { kind: 'traders', path: '#/market/traders', head: `Three traders hold ${fmt(sum(top3.map((t) => t.share)))}% of volume`, note: `Led by ${top3[0].trader}, ${fmt(top3[0].share, 1)}%` },
    { kind: 'area', path: '#/market/region', head: `₹${fmt(high.price - low.price, 2)}/kWh gap between bid areas`, note: `${high.area} clears at ₹${fmt(high.price, 2)}, ${low.area} at ₹${fmt(low.price, 2)}` },
    { kind: 'buyer', path: '#/market/entities', head: `${buyer.entity} is the largest net buyer`, note: `${fmt(-buyer.net, 1)} MU, ${buyer.state}` },
  ]
}

/** What stands out on a section at block `b`. Worked out from the section's own figures by fixed rules: no model writes these. */
export function brief(section: string, b: number): Finding[] {
  switch (section) {
    case 'atlas': return [...demandAhead(b, '#/all-india'), priceAhead(b, '#/price'), coal('#/all-india')]
    case 'all-india': return [balance(b, '#/all-india/demand'), water('#/all-india/reservoir'), coal('#/all-india/coal')]
    case 'price': return [...windows('#/price/dam'), spread('#/price/rtm')]
    case 'market': return market()
    default: return []
  }
}
