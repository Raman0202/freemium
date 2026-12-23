import test from 'node:test'
import assert from 'node:assert/strict'
import { binOf, quantileEdges } from './bins.ts'

test('bins split evenly, survive few or equal values', () => {
  const v = Array.from({ length: 100 }, (_, i) => i + 1)
  const e = quantileEdges(v, 5)
  assert.equal(e.length, 4)
  assert.deepEqual([binOf(1, e), binOf(100, e)], [0, 4])
  assert.deepEqual(quantileEdges([], 5), [])
  assert.deepEqual(quantileEdges([7, 7, 7], 5), [])
})
