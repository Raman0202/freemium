/** Best charge/discharge schedule for one battery against a known price curve. */
export type DispatchStep = { mw: number; soc: number } // mw > 0 discharge, < 0 charge; soc in % after the block

export type Dispatch = { steps: DispatchStep[]; revenue: number; chargedMWh: number; dischargedMWh: number }

/**
 * Dynamic programme over state of charge. One level = one block at full power, so the
 * result is the true optimum for full-power blocks. Starts and ends the day empty.
 * Round-trip loss is taken on discharge.
 * ponytail: no degradation cost or cycle cap; add a per-MWh wear cost to `sell` if needed.
 * @param prices Rs/kWh per block
 * @returns revenue in Rs
 */
export function optimiseDispatch(prices: number[], powerMW: number, hours: number, rte: number, blockHours = 0.25): Dispatch {
  const levels = Math.round(hours / blockHours)
  const n = prices.length
  const mwh = powerMW * blockHours
  // best[t][s] = most money obtainable from block t onward holding s levels
  const best = Array.from({ length: n + 1 }, () => new Array<number>(levels + 1).fill(-Infinity))
  best[n][0] = 0
  const action = Array.from({ length: n }, () => new Array<number>(levels + 1).fill(0))
  for (let t = n - 1; t >= 0; t--) {
    const buy = -prices[t] * 1000 * mwh
    const sell = prices[t] * 1000 * mwh * rte
    for (let s = 0; s <= levels; s++) {
      let v = best[t + 1][s]
      let a = 0
      if (s < levels && buy + best[t + 1][s + 1] > v) { v = buy + best[t + 1][s + 1]; a = 1 }
      if (s > 0 && sell + best[t + 1][s - 1] > v) { v = sell + best[t + 1][s - 1]; a = -1 }
      best[t][s] = v
      action[t][s] = a
    }
  }
  let s = 0
  let charged = 0
  let discharged = 0
  const steps = prices.map((_, t) => {
    const a = action[t][s]
    s += a
    if (a > 0) charged += mwh
    if (a < 0) discharged += mwh * rte
    return { mw: a > 0 ? -powerMW : a < 0 ? powerMW * rte : 0, soc: (s / levels) * 100 }
  })
  return { steps, revenue: best[0][0], chargedMWh: charged, dischargedMWh: discharged }
}
