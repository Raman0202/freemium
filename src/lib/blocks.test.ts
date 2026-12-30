import assert from 'node:assert/strict'
import { test } from 'node:test'
import { auctionParts, deals, exchangeDays, heat, schedules } from '../data/market-full.ts'
import { inHours } from './blocks.ts'

test('a block is in the hours it starts in', () => {
  assert.deepEqual([23, 24, 39, 40].map((b) => inHours('06:00–10:00', b)), [false, true, true, false])
  assert.deepEqual([0, 35, 36, 71, 72, 95].map((b) => inHours('00:00–09:00, 18:00-24:00', b)), [true, true, false, false, true, true])
  assert.deepEqual([87, 88, 23, 24].map((b) => inHours('22:00–06:00', b)), [false, true, true, false]) // past midnight
  assert.equal(inHours(null, 0), false)
})
test('all hours in the data can be read', () => {
  const read = (hours: string) => Array.from({ length: 96 }, (_, b) => inHours(hours, b)).some(Boolean)
  for (const hours of [...schedules.map((s) => s.hours), ...deals.map((x) => x.window).filter((w) => w.trim()), // one deal has no hours
    ...auctionParts.flatMap((p) => p.hours ?? [])]) assert.ok(read(hours), hours)
})
test('row n of the prices by block is day n of the exchange days', () => {
  for (const r of exchangeDays.filter((x) => x.exchange === 'IEX')) {
    const row = heat[r.product][+r.date.slice(8) - 1]
    assert.ok(Math.abs(Math.min(...row) - r.low!) <= 1 && Math.abs(Math.max(...row) - r.high!) <= 1, `${r.product} ${r.date}`)
  }
})
