import test from 'node:test'
import assert from 'node:assert/strict'
import { sortRows } from './sort.ts'

test('empty values sort last in both directions', () => {
  const rows = [{ v: 2 }, { v: null }, { v: 1 }]
  assert.deepEqual(sortRows(rows, { key: 'v', dir: 1 }).map((r) => r.v), [1, 2, null])
  assert.deepEqual(sortRows(rows, { key: 'v', dir: -1 }).map((r) => r.v), [2, 1, null])
})
