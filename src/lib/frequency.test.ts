import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hzLevel } from './frequency.ts'

test('frequency is normal in the band, an alert outside it, and critical further out', () => {
  for (const hz of [49.9, 50, 50.05, 50.054]) assert.equal(hzLevel(hz), 'normal', String(hz))
  for (const hz of [49.89, 49.85, 50.06, 50.1]) assert.equal(hzLevel(hz), 'alert', String(hz))
  for (const hz of [49.84, 50.11]) assert.equal(hzLevel(hz), 'critical', String(hz))
})
