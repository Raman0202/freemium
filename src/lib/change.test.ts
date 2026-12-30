import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lastChange } from './change.ts'

test('the last day against the one before', () => {
  assert.deepEqual(lastChange([10, 20, 15]), { from: 20, to: 15, by: -5, pct: -25, average: 15 })
  assert.deepEqual(lastChange([10, null, 20]), { from: 10, to: 20, by: 10, pct: 100, average: 15 })
  assert.equal(lastChange([-10, -5])?.pct, 50) // towards zero is up
  assert.equal(lastChange([0, 5])?.pct, null)
  assert.equal(lastChange([null, 5]), null)
})
