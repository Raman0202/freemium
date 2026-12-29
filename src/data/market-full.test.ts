import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sum } from '../lib/format.ts'
import { access, accessBlocks, accessDays, auctionParts, buyers, deals, dealsAt, events, exchangeDays, GAPS, heat, MARKETS, matrix, netDays, pairs, positions, schedules, sellers, shapes, stateRoutes, STATUS, UNNAMED, utilities, utilityTotals, windows, type Deal, type Gap } from './market-full.ts'
import { auctions, exchange, flow, regionTrade } from './market.ts'

const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('open access lists add up to the published totals', () => {
  assert.deepEqual([sellers.length, buyers.length, stateRoutes.length, accessBlocks.length, schedules.length, pairs.length], [779, 496, flow.stateRoutes, 96, 600, 100])
  near(sum(sellers.map((s) => s.energy)), access.energy, 1)
  near(sum(stateRoutes.map((r) => r.value)), 11152, 1) // less than all bilateral energy: some schedules name no state
  assert.ok(11152 < flow.bilateral)
  for (const rows of [accessDays, windows, shapes]) near(sum(rows.map((r) => r.energy)), access.energy, 1)
  for (const k of MARKETS) near((sum(accessBlocks.map((b) => b[k])) / 4 / 1000) * 10, access.sold[k], 1) // average MW over 10 days, in MU
  near(sum(utilities.map((u) => u.volume)), utilityTotals.volume, 60)
})
test('regions, schedules and exchange days agree with the totals', () => {
  assert.deepEqual([schedules.filter((s) => s.linked).length, schedules.filter((s) => s.exchange).length], [access.linkedSchedules, 100])
  near(sum(schedules.filter((s) => s.linked).map((s) => s.energy)), access.linkedEnergy, 0.1)
  near(sum(Object.values(access.bought)), 14553, 1)
  for (const r of regionTrade) {
    const of = (side: 0 | 1) => sum([...matrix].filter(([k]) => k.split('|')[side] === r.region).map(([, v]) => v))
    near(of(0), r.sold, 1); near(of(1), r.bought, 1)
    near(sum(netDays.map((day) => day[r.region])), r.sold - r.bought, 1)
  }
  const dam = exchangeDays.filter((r) => r.exchange === 'IEX' && r.product === 'DAM')
  assert.equal(sum(dam.map((r) => r.cap)), exchange.ceilingBlocks)
  assert.equal(heat.DAM.flat().filter((v) => v >= exchange.ceiling).length, exchange.ceilingBlocks)
  near(sum(dam.map((r) => r.price! * r.cleared)) / sum(dam.map((r) => r.cleared)), 4500, 1)
  near(positions('DAM')[0].average * 0.24, sum(dam.map((r) => r.cleared)), 1) // average MW over 240 hours, in MU
  const known = new Set(auctions.map((a) => a.no))
  assert.deepEqual(auctionParts.filter((p) => !known.has(p.no)), [])
  assert.deepEqual([...known].filter((no) => !auctionParts.some((p) => p.no === no)), [])
})
test('deals agree with the published journey and gaps', () => {
  const mw = (f: (d: Deal) => boolean) => sum(deals.filter(f).map((d) => d.mw))
  assert.equal(deals.length, 1016)
  near(mw(() => true), 87465, 1)
  near(mw((d) => d.steps[2] === 'done'), 34267, 1)
  near(mw((d) => d.map === 'both' || d.map === 'trader'), 4645, 1)
  near(mw((d) => d.due !== 'notdue'), 6685, 1)
  near(mw((d) => d.due === 'seen'), 5420, 1)
  assert.deepEqual((Object.keys(GAPS) as Gap[]).map((g) => deals.filter((d) => d.gapList.includes(g)).length), [541, 159, 110, 68, 32, 22, 15])
  assert.equal(deals.filter((d) => d.gaps).length, 813)
  const named = (level: 'wbes' | 'trader') => new Set(dealsAt(level).map((d) => d.seller).filter((s) => s !== UNNAMED)).size
  assert.deepEqual([named('wbes'), named('trader')], [151, 171])
  assert.deepEqual(Object.values(STATUS).map((s) => dealsAt('wbes').filter((d) => d.status === s).length), [607, 24, 68, 159, 22, 136])
  assert.equal(new Set(deals.map((d) => d.auction)).size, 338)
  assert.deepEqual([events.filter((e) => e.notice).length, events.filter((e) => e.result !== 'not').length, events.filter((e) => e.result === 'res').length], [490, 444, 338])
  assert.equal(new Set(events.map((e) => e.buyer)).size, 33)
})
