import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sum } from '../lib/format.ts'
import { access, accessBlocks, accessDays, buyers, dealProducts, dealRoutes, deals, dealTotals, GAPS, MARKETS, schedules, sellers, shapes, stateRoutes, traderProducts, UNNAMED, utilities, utilityTotals, windows, type Deal, type Gap } from './market-full.ts'
import { flow, traderTotals } from './market.ts'

const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('open access lists add up to the published totals', () => {
  assert.deepEqual([sellers.length, buyers.length, stateRoutes.length, accessBlocks.length, schedules.length], [779, 496, flow.stateRoutes, 96, 100])
  near(sum(sellers.map((s) => s.energy)), access.energy, 1)
  near(sum(stateRoutes.map((r) => r.value)), 11152, 1) // less than all bilateral energy: some schedules name no state
  assert.ok(11152 < flow.bilateral)
  for (const rows of [accessDays, windows, shapes]) near(sum(rows.map((r) => r.energy)), access.energy, 1)
  for (const k of MARKETS) near((sum(accessBlocks.map((b) => b[k])) / 4 / 1000) * 10, access.sold[k], 1) // average MW over 10 days, in MU
  near(sum(utilities.map((u) => u.volume)), utilityTotals.volume, 60)
  assert.ok(sum(traderProducts.map((p) => p.volume)) <= traderTotals.volume)
})
test('deals agree with the published journey and gaps', () => {
  const mw = (f: (d: Deal) => boolean) => sum(deals.filter(f).map((d) => d.mw))
  assert.equal(deals.length, 1016)
  near(mw(() => true), 87465, 1)
  near(mw((d) => d.steps[2] === 'done'), 34267, 1)
  near(mw((d) => d.map === 'both' || d.map === 'trader'), 4645, 1)
  near(mw((d) => d.due !== 'notdue'), 6685, 1)
  near(mw((d) => d.due === 'seen'), 5420, 1)
  near(sum(dealRoutes.map((r) => r.mw)), 4645, 1)
  assert.deepEqual((Object.keys(GAPS) as Gap[]).map((g) => deals.filter((d) => d.gapList.includes(g)).length), [541, 159, 110, 68, 32, 22, 15])
  assert.equal(deals.filter((d) => d.gaps).length, 813)
  assert.equal(new Set(deals.map((d) => d.seller).filter((s) => s !== UNNAMED)).size, dealTotals.sellers)
  for (const p of dealProducts) near(mw((d) => d.platform === p.platform && d.product === p.product), p.allocated, 1)
  near(sum(dealProducts.map((p) => p.required)), dealTotals.required, 1)
})
