import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bidAreas, fuels, fuelsOf, regionFlows, REGIONS } from './index.ts'
import { sum } from '../lib/format.ts'

test('region flows add up to each region\'s purchase and sale', () => {
  for (const r of REGIONS) for (const [end, k] of [['from', 'sell'], ['to', 'buy']] as const) {
    const flow = sum(regionFlows.filter((f) => f[end] === r).map((f) => f.value))
    assert.ok(Math.abs(flow - sum(bidAreas.filter((a) => a.region === r).map((a) => a[k]))) < 1e-6, `${r} ${k}`)
  }
})

test('regional generation and capacity add up to All India', () => {
  const rows = REGIONS.flatMap((r) => fuelsOf(r))
  for (const f of fuels) for (const k of ['gw', 'gen'] as const) {
    assert.ok(Math.abs(sum(rows.filter((r) => r.fuel === f.fuel).map((r) => r[k])) - f[k]) < 1e-6, `${f.fuel} ${k}`)
  }
  for (const r of REGIONS) assert.ok(Math.abs(sum(fuelsOf(r).map((f) => f.share)) - 100) < 1e-6, r)
  assert.ok(rows.every((r) => r.plf > 0 && r.plf < 100))
})
