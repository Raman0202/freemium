import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sum } from '../lib/format.ts'
import * as t from './market-traders.ts'
import { utilities } from './market-full.ts'
import { licensees, traderTotals } from './market.ts'

const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`)

test('trader filings add up to the published volumes', () => {
  assert.deepEqual(t.TRADERS, licensees.map((l) => l.trader))
  near(sum(t.filed.map((c) => c.volume)), traderTotals.volume, 1)
  for (const l of licensees) near(sum(t.activity(l.trader).map((m) => m.total ?? 0)), l.volume, 1, l.trader)
  for (const p of t.PRODUCTS) near(sum(t.league(p).map((r) => r.share)), 100, 0.01, p)
  const [first] = t.shares('NVVN')
  assert.equal(first.product, 'Long-term'); near(first.share, 18, 0.05); assert.deepEqual([first.rank, first.of], [3, 11])
})
test('every trader and company has its analytics', () => {
  for (const name of t.TRADERS) { const a = t.analytics(name); assert.ok(a.buyers.length && a.price.length + a.margin.length, name) }
  for (const { id, volume } of t.companies) { const c = t.company(id); near(sum(c.used.map((u) => u.volume)), volume, 0.1 + volume * 0.01, id); assert.ok(c.used.length, id) }
  const names = new Set(utilities.map((u) => u.utility))
  for (const p of t.parties.buyer) assert.ok(!p.utility || names.has(p.utility), p.name)
})
test('the months add up to the year', () => {
  assert.deepEqual([t.monthAt(''), t.monthAt('2025-09'), t.monthAt('2026-08')], [null, 0, 11])
  near(sum(t.MONTHS.map((_, i) => t.totalsIn(i).volume)), traderTotals.volume, 1)
  for (let i = 0; i < 12; i++) near(sum(t.league(null, i).map((r) => r.volume)), t.totalsIn(i).volume, 0.01)
})

test('a range of months adds up to its months', () => {
  near(sum(t.league(null, [2, 6]).map((r) => r.volume)), sum([2, 3, 4, 5, 6].map((i) => t.totalsIn(i).volume)), 0.01)
  assert.deepEqual(t.league(null, [3, 3]), t.league(null, 3))
  assert.deepEqual(t.shares('NVVN', [0, 11]), t.shares('NVVN'))
})
