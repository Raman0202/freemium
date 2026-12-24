import test from 'node:test'
import assert from 'node:assert/strict'
import { bestWindow, brief } from './brief.ts'

test('finds the cheapest and costliest two hours', () => {
  const v = Array.from({ length: 96 }, (_, i) => (i >= 40 && i < 48 ? 1 : i >= 70 && i < 78 ? 9 : 5))
  assert.deepEqual(bestWindow(v), { at: 40, mean: 1 })
  assert.deepEqual(bestWindow(v, -1), { at: 70, mean: 9 })
})
test('every block of the day gives readable findings', () => {
  for (const s of ['atlas', 'all-india', 'price', 'market']) for (let b = 0; b < 96; b++) {
    const found = brief(s, b)
    assert.ok(found.length >= 2, `${s} ${b}`)
    for (const f of found) assert.doesNotMatch(f.head + f.note, /—|NaN|undefined|Infinity/)
  }
})
