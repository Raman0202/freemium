import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sum } from '../lib/format.ts'
import * as x from './market-details.ts'
import * as f from './market-full.ts'
import * as m from './market.ts'

const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`)

test('each side panel adds up to the list it opens from', () => {
  assert.equal(sum(x.trades.map((t) => t.n)), f.access.schedules)
  for (const [side, list] of [['seller', f.sellers], ['buyer', f.buyers]] as const) for (const p of list) {
    const d = x.party(side, p.name)!
    near(x.energyOf(d.rows), p.energy, 0.02, p.name); near(sum(d.days), p.energy, 0.02 + p.energy * 0.002, p.name)
    near(Math.max(...d.load), p.peak, 1 + p.peak * 0.006, p.name)
  }
  for (const r of m.regionTrade) {
    near(x.energyOf(x.area('region', r.region, 'seller').rows), r.sold, 1, r.region)
    near(x.energyOf(x.area('region', r.region, 'buyer').rows), r.bought, 1, r.region)
  }
  for (const c of m.corridors) { const d = x.route(`${c.from}|${c.to}`)!; near(d.energy, c.value, 1); near(x.energyOf(d.rows), d.energy, 1) }
  for (const s of f.stateRoutes) { const d = x.route(`${s.from}|${s.to}`); assert.ok(d, `${s.from}|${s.to}`); near(x.energyOf(d.rows), s.value, 0.1, `${s.from}|${s.to}`) }
})
test('every trader, utility, schedule and deal has its details', () => {
  for (const t of m.licensees) assert.ok(x.trader(t.trader), t.trader)
  for (const u of f.utilities) assert.ok(x.utility(u.utility), u.utility)
  f.schedules.forEach((s, i) => near(sum(x.scheduleLoad(i)) / 4000, s.energy, 0.1, s.seller))
  f.deals.forEach((_, i) => assert.ok(x.deal(i).auction))
})

test('utility moves are sorted by size and leave out plants on the interstate grid', () => {
  for (const side of ['buyer', 'seller'] as const) {
    const rows = x.utilityMoves(side)
    assert.ok(rows.length > 5 && rows.every((r, i) => r.state && (!i || Math.abs(r.by) <= Math.abs(rows[i - 1].by))))
    assert.deepEqual([rows[0].to, rows[0].to - rows[0].from], [x.party(side, rows[0].name)!.days.at(-1), rows[0].by])
  }
})
test('the curves of parties and routes add up to their energy, so a date or a time block can be picked', () => {
  const mu = (c: x.Curves) => [sum(c.days), sum(c.load) / 400] // 10 average days
  for (const [side, list] of [['seller', f.sellers], ['buyer', f.buyers]] as const) list.forEach((p, i) => { for (const v of mu(x.partyCurves[side][i])) assert.ok(Math.abs(v - p.energy) < 1, `${p.name} ${v}`) })
  for (const r of f.stateRoutes) for (const v of mu(x.flowCurves.get(`${r.from}|${r.to}`)!)) assert.ok(Math.abs(v - r.value) < 2, `${r.from} to ${r.to} ${v}`)
})
