import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sum } from '../lib/format.ts'
import { auctionNotices, auctionResults, auctions, clearing, corridors, exchangeBlocks, flow, licensees, newResults, regionTrade, traderTotals } from './market.ts'

const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('auctions add up to the published totals', () => {
  assert.deepEqual([auctions.length, auctionResults.length, auctionNotices.length], [302, 165, 137])
  near(sum(auctionResults.map((a) => a.allocated!)), 51414, 0.5)
  assert.deepEqual([newResults.ra.rows.length, newResults.deep.rows.length], [25, 5])
  near(sum(newResults.ra.rows.map((a) => a.allocated!)), 626, 0.5)
  near(sum(newResults.deep.rows.map((a) => a.allocated!)), 12946, 0.5)
})
test('exchange, flow and trader rows agree with their totals', () => {
  assert.equal(exchangeBlocks.length, 96)
  near((sum(exchangeBlocks.map((b) => b.cleared)) / 4 / 1000) * 10, clearing.DAM.volume, 1) // average MW over 10 days, in MU
  for (const c of Object.values(clearing)) near(sum(c.exchanges.map((e) => e.volume)), c.volume, 1)
  near(sum(regionTrade.map((r) => r.exchange)), flow.exchangeLegs, 1)
  assert.ok(sum(corridors.map((c) => c.value)) <= flow.interRegional)
  for (const t of licensees) {
    near((t.volume / traderTotals.volume) * 100, t.share, 0.06)
    if (t.mix.length) near(sum(t.mix.map((m) => m[1])), t.volume, 3)
  }
})
