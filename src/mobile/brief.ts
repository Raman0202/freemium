import * as d from '../data/index.ts'
import { exchange, licensees, regionTrade } from '../data/market.ts'
import { blockTime, fmt, sum } from '../lib/format.ts'

/** One finding: what it is, the figure behind it, and where to read more. `watch` marks what needs attention. */
export type Finding = { kind: 'demand' | 'price' | 'low' | 'spread' | 'coal' | 'water' | 'traders' | 'buyer'; watch?: boolean; head: string; note: string; path: string }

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
  const top3 = licensees.slice(0, 3), buyer = regionTrade.toSorted((x, y) => y.bought - y.sold - (x.bought - x.sold))[0]
  return [
    { kind: 'price', path: '#/market/exchange', watch: true, head: `DAM hit the price ceiling in ${exchange.ceilingBlocks} of ${exchange.blocks} blocks`, note: `Cheapest four hours are ${exchange.cheapest}` },
    { kind: 'buyer', path: '#/market/flow', head: `${d.REGION_NAME[buyer.region]} region is the largest net buyer`, note: `${fmt(buyer.bought - buyer.sold)} MU more bought than sold` },
    { kind: 'traders', path: '#/market/traders', head: `Three traders hold ${fmt(sum(top3.map((t) => t.share)))}% of volume`, note: `Led by ${top3[0].trader}, ${fmt(top3[0].share, 1)}%` },
  ]
}

/** What stands out on a section at block `b`. Worked out from the section's own figures by fixed rules: no model writes these. */
export function brief(section: string, b: number): Finding[] {
  switch (section) {
    case 'atlas': return [...demandAhead(b, '#/atlas/power'), priceAhead(b, '#/price'), water('#/atlas/reservoir'), coal('#/atlas/plants')]
    case 'price': return [...windows('#/price/dam'), spread('#/price/rtm')]
    case 'market': return market()
    default: return []
  }
}
