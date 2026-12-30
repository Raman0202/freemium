import test from 'node:test'
import assert from 'node:assert/strict'
import { blockAt, blockTime, dateText } from './format.ts'

test('current block follows Indian time and wraps at midnight', () => {
  const at = (iso: string) => blockAt(Date.parse(iso))
  assert.equal(at('2026-01-01T00:00:00+05:30'), 0)
  assert.equal(at('2026-01-01T23:59:59+05:30'), 95)
  assert.equal(blockTime(at('2026-01-01T09:00:00Z')), '14:30')
  assert.equal(at('2026-01-01T14:44:59+05:30') + 1, at('2026-01-01T14:45:00+05:30'))
})

test('stored dates read as dates, other text is left alone', () => {
  assert.equal(dateText('2026-12-17 12:00'), '17 Dec 2026, 12:00')
  assert.equal(dateText('2026-12-07'), '7 Dec 2026')
  assert.equal(dateText('115122600004'), '115122600004')
  assert.equal(dateText('2026-27 tender'), '2026-27 tender')
})
