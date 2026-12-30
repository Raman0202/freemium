import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { spanOf } from '../lib/blocks.ts'
import * as o from './open-access.ts'

const day = o.runsOf('2026-12-29', JSON.parse(readFileSync(new URL('../../public/open-access/2026-12-29.json', import.meta.url), 'utf8')))
const sold = o.sideOf(day, 'seller'), bought = o.sideOf(day, 'buyer')
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.001, `${a} is not ${b}`)
const by = (runs: o.Run[], of: (r: o.Run) => string) => Object.fromEntries(o.groupBy(runs, of).map((g) => [g.key, g.energy]))

test('29 Dec gives the figures of the Dashboard sheet', () => {
  assert.deepEqual(o.COUNT, { seller: 817, buyer: 529 })
  const load = o.loadOf(sold), sellers = o.groupBy(sold, (r) => r.seller), buyers = o.groupBy(bought, (r) => r.buyer)
  near(o.energyOf(load), 1612.55675); near(o.energyOf(o.loadOf(bought)), 1607.556205)
  assert.deepEqual([sellers.length, buyers.length], [753, 469])
  near(Math.max(...load), 93430.52); assert.equal(load.indexOf(Math.max(...load)), 49) // 12:15
  assert.deepEqual(sellers.slice(0, 5).map((g) => g.key), ['JPL2', 'UPPCL', 'UTTARPRADESH STATE', 'BIHAR STATE', 'JPNIGRIE JNSTPP'])
  assert.deepEqual(buyers.slice(0, 5).map((g) => g.key), ['TANGEDCO', 'HARYANA', 'GEB BENEFICIARY', 'TELANGANA STATE', 'MPPMCL'])
  near(sellers[0].energy, 54.28528); near(Math.max(...sellers[0].load), 2310); near(buyers[0].energy, 161.09548); near(Math.max(...buyers[0].load), 8354.2)
})
test('regions, segments and power types too', () => {
  const s = by(sold, (r) => r.sellerRegion), b = by(bought, (r) => r.buyerRegion)
  near(s.WR, 661.60746); near(s.NER, 16.230705); near(b.SR, 541.3297125); near(b.ER, 173.242385)
  near(by(sold, (r) => r.segment)['Power Exchange'], 277.511155); near(by(bought, (r) => r.segment)['Power Exchange'], 272.51061)
  const t = by(sold, (r) => r.type), u = by(bought, (r) => r.type)
  near(t.RTC, 827.98567); near(t.Morning, 13.2880375); near(t.Evening, 4.130015); near(t.Solar, 388.0237075); near(u.Other, 425.29352)
})
test('the blocks picked choose the runs', () => {
  const night = spanOf(0, 23), exact = o.matching(sold, night, 'exact')
  assert.ok(exact.length && exact.every((r) => r.type === 'Morning'))
  assert.equal(o.matching(sold, night, 'overlap').length + o.matching(sold, night, 'exclude').length, sold.length)
  near(o.energyOf(o.loadOf(exact), night), o.energyOf(o.loadOf(exact)))
})
