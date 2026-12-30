import test from 'node:test'
import assert from 'node:assert/strict'
import { roundTicks } from './ticks.ts'

test('axis values are round, hold the data and leave little space', () => {
  assert.deepEqual(roundTicks(0, 231_000), [0, 50_000, 100_000, 150_000, 200_000, 250_000])
  assert.deepEqual(roundTicks(173_000, 233_000), [160_000, 180_000, 200_000, 220_000, 240_000])
  for (const [low, high] of [[0, 0.7], [0, 1], [0, 89_226], [-877, 1929], [49.8, 50.1], [0, 9.99], [3, 1e6]]) {
    const t = roundTicks(low, high)
    assert.ok(t[0] <= low && t.at(-1)! >= high && t.length >= 4 && t.length <= 6, `${low} to ${high}: ${t}`)
  }
  assert.deepEqual(roundTicks(0, 0), [0, 1])
})
