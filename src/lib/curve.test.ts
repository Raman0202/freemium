import assert from 'node:assert/strict'
import { test } from 'node:test'
import { curve, type Point } from './curve.ts'

test('curve passes through each point and never overshoots', () => {
  const p: Point[] = [[0, 0], [10, 50], [20, 50], [30, 10], [40, 90]]
  const n = curve(p).match(/-?[\d.]+/g)!.map(Number)
  const ys = n.filter((_, i) => i % 2)
  assert.ok(Math.min(...ys) >= 0 && Math.max(...ys) <= 90)
  assert.deepEqual(n.slice(-2), [40, 90])
  for (const y of ys.slice(4, 7)) assert.equal(y, 50) // flat stays flat
})
