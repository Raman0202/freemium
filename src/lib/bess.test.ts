import test from 'node:test'
import assert from 'node:assert/strict'
import { optimiseDispatch } from './bess.ts'

test('buys low, sells high, and revenue matches the schedule', () => {
  const prices = [2, 2, 9, 9]
  const d = optimiseDispatch(prices, 10, 2, 0.9, 1)
  assert.deepEqual(d.steps.map((s) => Math.sign(s.mw)), [-1, -1, 1, 1])
  assert.equal(d.chargedMWh, 20)
  assert.equal(d.dischargedMWh, 18)
  assert.ok(Math.abs(d.revenue - (18 * 9000 - 20 * 2000)) < 1e-6)
})

test('stays idle when the spread does not cover losses', () => {
  assert.equal(optimiseDispatch([5, 5.2], 10, 1, 0.85, 1).revenue, 0)
})

test('never exceeds capacity and ends empty', () => {
  const prices = Array.from({ length: 96 }, (_, i) => 4 + 3 * Math.sin(i / 7))
  const { steps } = optimiseDispatch(prices, 50, 2, 0.85)
  assert.ok(steps.every((s) => s.soc >= 0 && s.soc <= 100))
  assert.equal(steps.at(-1)!.soc, 0)
})
