import assert from 'node:assert/strict'
import test from 'node:test'
import { sum } from '../lib/format.ts'
import { companies } from './market-traders.ts'
import { utilityPath } from './utility-path.ts'

test('the paths of a utility add up to its volume, and its other sources are found', () => {
  for (const c of companies) {
    const u = utilityPath(c.id), used = sum(u.used.map((r) => r.volume))
    assert.ok(Math.abs(sum(u.paths.map((p) => p.volume)) - used) <= Math.max(0.5, used * 0.001), c.id)
    assert.ok(u.paths.every((p) => p.volume > 0), c.id)
  }
  const punjab = utilityPath('buyer|Punjab State Power Corporation')
  for (const rows of [punjab.given, punjab.received, punjab.schedules, punjab.deals, punjab.requirements]) assert.ok(rows.length)
  assert.ok(punjab.info && punjab.schedules.every((q) => q.buyer.state === 'Punjab'))
})
