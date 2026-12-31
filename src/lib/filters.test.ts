import assert from 'node:assert/strict'
import { test } from 'node:test'
import { auctions, startMonth } from '../data/market.ts'
import { filterRows, inUse, optionsOf, type Filter, type Picks, chartFilters, columnFilters, nameOf } from './filters.ts'

type R = { who: string | null; months: string[]; price: number | null }
const rows: R[] = [{ who: 'A', months: ['01', '02'], price: 5 }, { who: 'A', months: ['02'], price: null }, { who: 'B', months: ['03'], price: 9 }, { who: null, months: ['01'], price: 0 }]
const who: Filter<R> = { id: 'who', label: 'Who', of: (r) => r.who }, months: Filter<R> = { id: 'months', label: 'Months', of: (r) => r.months, inOrder: true }, price: Filter<R> = { id: 'price', label: 'Price', unit: '', range: (r) => r.price }
const all = [who, months, price]
const at = (picks: Picks) => filterRows(rows, all, picks).map((r) => rows.indexOf(r))

test('values of one filter widen the list, filters together narrow it', () => {
  assert.deepEqual(at({}), [0, 1, 2, 3])
  assert.deepEqual(at({ who: ['A', 'B'] }), [0, 1, 2])
  assert.deepEqual(at({ who: ['A'], months: ['01'] }), [0])
  assert.deepEqual(at({ who: [''] }), [3]) // rows with no value
})
test('a range takes either end alone, keeps its ends, and leaves out rows with no number', () => {
  assert.deepEqual(at({ price: ['5', ''] }), [0, 2])
  assert.deepEqual(at({ price: ['', '5'] }), [0, 3])
  assert.deepEqual(at({ price: ['', ''] }), [0, 1, 2, 3])
  assert.equal(inUse(price, { price: ['', ''] }), false)
  assert.equal(inUse(who, { who: [''] }), true)
})
test('options count rows under the other filters only, and keep what is ticked', () => {
  const counts = (picks: Picks, f: Filter<R>) => optionsOf(rows, all, picks, f).map((o) => [o.label, o.count])
  assert.deepEqual(counts({ who: ['A'] }, who), [['A', 2], ['B', 1], ['Not given', 1]])
  assert.deepEqual(counts({ who: ['A'], months: ['03'] }, who), [['B', 1], ['A', 0]])
  assert.deepEqual(counts({}, months), [['01', 2], ['02', 2], ['03', 1]])
})
test('every auction has a month its delivery starts in', () => {
  assert.equal(startMonth('21 Dec 2026 to 31 Jan 2027'), '2026-12')
  assert.equal(startMonth('1 Feb to 30 Jun 2027'), '2027-02')
  for (const a of auctions) assert.match(startMonth(a.delivery), /^202[67]-(0[1-9]|1[0-2])$/)
})

test('a table without filters gets one for each column with values', () => {
  const rows = [{ name: 'A', mw: 5, date: '2026-12-03', empty: null }, { name: 'B', mw: 9, date: '2026-12-04', empty: null }]
  const filters = columnFilters<(typeof rows)[number]>([{ key: 'name', label: 'Name' }, { key: 'mw', label: 'Power', unit: 'MW', kind: 'num' }, { key: 'date', label: 'Date', kind: 'mono' }, { key: 'empty', label: 'Empty' }], rows)
  assert.deepEqual(filters.map((f) => f.id), ['name', 'mw', 'date'])
  assert.deepEqual(filterRows(rows, filters, { mw: ['6', ''] }).map((r) => r.name), ['B'])
  assert.equal(nameOf(filters[2], '2026-12-03'), '3 Dec 2026')
})

test('a chart is filtered by its blocks or names, and its series', () => {
  const points = [0, 1, 2].flatMap((at) => [0, 1].map((series) => ({ at, series })))
  assert.deepEqual(filterRows(points, chartFilters(['DAM', 'RTM'], ['1', '2', '3'], true, ''), { x: ['2', ''], series: ['0001'] }), [{ at: 1, series: 1 }, { at: 2, series: 1 }])
  const named = chartFilters(['DAM'], ['Oct', 'Nov', 'Dec'], false, 'Month')
  assert.deepEqual(optionsOf(points, named, {}, named[0]).map((o) => o.label), ['Oct', 'Nov', 'Dec'])
})
