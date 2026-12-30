import assert from 'node:assert/strict'
import { test } from 'node:test'
import { auctionParts, deals, exchangeDays, heat, schedules } from '../data/market-full.ts'
import { allBut, blocksOf, fits, meanOf, runsOf, spanHours, spanOf, type Mode } from './blocks.ts'

test('hours are read as the blocks that start in them', () => {
  assert.deepEqual([...blocksOf('06:00–07:00')], [24, 25, 26, 27])
  assert.equal(blocksOf('00:00–09:00, 18:00-24:00').size, 60)
  assert.deepEqual([87, 88, 23, 24].map((b) => blocksOf('22:00–06:00').has(b)), [false, true, true, false]) // past midnight
  assert.equal(blocksOf('00:00–24:00').size, 96)
  assert.equal(blocksOf(null).size, 0)
})
test('spans can be one block, a range, or pass midnight', () => {
  assert.deepEqual(spanOf(40, 40), [40])
  assert.equal(spanOf(0, 95).length, 96)
  assert.deepEqual(new Set(spanOf(88, 23)), blocksOf(spanHours(88, 23)))
  assert.equal(spanHours(88, 95), '22:00–24:00')
  assert.equal(allBut(spanOf(24, 39)).length, 80)
  assert.deepEqual(runsOf(spanOf(94, 1)), [[0, 1], [94, 95]])
})
test('each way to match hours with 06:00–10:00', () => {
  const picked = spanOf(24, 39), ways: Mode[] = ['include', 'exclude', 'overlap', 'within', 'exact']
  const of = (hours: string | null) => ways.filter((w) => fits(hours, picked, w))
  assert.deepEqual(of('00:00–24:00'), ['include', 'overlap'])
  assert.deepEqual(of('06:00–10:00'), ['include', 'overlap', 'within', 'exact'])
  assert.deepEqual(of('07:00–08:00'), ['overlap', 'within'])
  assert.deepEqual(of('09:00–12:00'), ['overlap'])
  assert.deepEqual(of('10:00–18:00'), ['exclude'])
  assert.deepEqual(of(null), [])
})
test('a row for several blocks has their average', () => {
  assert.deepEqual(meanOf([{ t: 'a', v: 1 }, { t: 'b', v: 2 }, { t: 'c', v: 6 }], [1, 2]), { t: 'b', v: 4 })
})
test('all hours in the data can be read', () => {
  const windows = deals.map((x) => x.window).filter((w) => w.trim()) // one deal has no hours
  for (const hours of [...schedules.map((s) => s.hours), ...windows, ...auctionParts.flatMap((p) => p.hours ?? [])]) assert.ok(blocksOf(hours).size, hours)
})
test('row n of the prices by block is day n of the exchange days', () => {
  for (const r of exchangeDays.filter((x) => x.exchange === 'IEX')) {
    const row = heat[r.product][+r.date.slice(8) - 1]
    assert.ok(Math.abs(Math.min(...row) - r.low!) <= 1 && Math.abs(Math.max(...row) - r.high!) <= 1, `${r.product} ${r.date}`)
  }
})
