import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bidAreas, bills, fuels, fuelsOf, regionFlows, REGIONS } from './index.ts'
import { sum } from '../lib/format.ts'

test('region flows add up to each region\'s purchase and sale', () => {
  for (const r of REGIONS) for (const [end, k] of [['from', 'sell'], ['to', 'buy']] as const) {
    const flow = sum(regionFlows.filter((f) => f[end] === r).map((f) => f.value))
    assert.ok(Math.abs(flow - sum(bidAreas.filter((a) => a.region === r).map((a) => a[k]))) < 1e-6, `${r} ${k}`)
  }
})

test('bills: amounts are in lakh, and any difference from the records is a mismatch', () => {
  const [energy] = bills
  assert.ok(Math.abs(energy.billed * 1e5 - energy.qty * 1e6 * energy.rate) < 1e-3)
  for (const b of bills) {
    const same = b.records && b.records.qty === b.qty && b.records.rate === b.rate
    assert.equal(b.status, !b.records ? 'Pending' : same ? 'Verified' : 'Mismatch', b.id)
  }
  assert.deepEqual(new Set(bills.map((b) => b.type)), new Set(['Generator', 'DSM', 'DISCOM', 'SLDC']))
})

test('regional generation and capacity add up to All India', () => {
  const rows = REGIONS.flatMap((r) => fuelsOf(r))
  for (const f of fuels) for (const k of ['gw', 'gen'] as const) {
    assert.ok(Math.abs(sum(rows.filter((r) => r.fuel === f.fuel).map((r) => r[k])) - f[k]) < 1e-6, `${f.fuel} ${k}`)
  }
  for (const r of REGIONS) assert.ok(Math.abs(sum(fuelsOf(r).map((f) => f.share)) - 100) < 1e-6, r)
  assert.ok(rows.every((r) => r.plf > 0 && r.plf < 100))
})
