import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BASE, docsFor, KINDS, loadFull } from '../data/search.ts'
import { buildIndex, completion, distance, explain, marks, parse, search } from './search.ts'

const index = buildIndex(BASE, KINDS)
const docs = (q: string, kind?: string) => search(index, q).groups.filter((g) => !kind || g.kind.id === kind).flatMap((g) => g.docs)
const first = (q: string) => docs(q)[0]?.title

test('every page is found by its own name', () => {
  for (const d of BASE.filter((x) => x.kind === 'page')) assert.ok(docs(d.title, 'page').slice(0, 2).some((x) => x.title === d.title), d.title)
})
test('words in any order, short names, plurals and typing mistakes', () => {
  assert.equal(first('UP'), 'Uttar Pradesh')
  assert.equal(first('j&k'), 'Jammu & Kashmir')
  assert.equal(first('stock coal'), 'Coal Stock')
  assert.equal(first('gujrat'), 'Gujarat')
  assert.deepEqual(search(index, 'maharastra').fixes, [['maharastra', 'maharashtra']])
  const plants = docs('critical coal plants in uttar pradesh', 'plant')
  assert.ok(plants.length && plants.every((p) => p.facets!.status === 'Critical' && p.facets!.state!.startsWith('Uttar Pradesh')))
  assert.equal(distance('ptc', 'pct'), 1)
})
test('figures: symbols, words, units, ranges and a missing figure', () => {
  const mw = (q: string) => docs(q, 'plant').map((p) => p.nums!.mw!)
  assert.ok(mw('coal plants above 3,000 mw').length && mw('coal plants above 3,000 mw').every((v) => v > 3000))
  assert.deepEqual(mw('coal plants above 3 gw'), mw('type:plant mw>3000'))
  assert.ok(mw('coal plants mw>=3000').includes(3000))
  assert.ok(mw('coal plants between 1000 and 2000 mw').every((v) => v >= 1000 && v <= 2000))
  assert.deepEqual(mw('type:plant mw:1000..2000'), mw('type:plant between 1000 and 2000 mw'))
  assert.ok(docs('type:trader price<5').length && docs('type:trader price<5').every((t) => t.nums!.price! < 5)) // NLC India has no price
  assert.ok(docs('coal stock under 10 days', 'plant').every((p) => p.nums!.days! < 10))
})
test('ranks, exclusions, phrases and key:value', () => {
  const top = docs('top 5 coal plants', 'plant').map((p) => p.nums!.mw!)
  assert.equal(top.length, 5)
  assert.deepEqual(top, top.toSorted((a, b) => b - a))
  const cheap = docs('cheapest traders', 'trader').map((t) => t.nums!.price!)
  assert.equal(cheap[0], Math.min(...cheap))
  assert.ok(docs('type:plant -gujarat').length && docs('type:plant -gujarat').every((p) => !p.facets!.state!.includes('Gujarat')))
  assert.ok(docs('type:plant state:bihar,odisha').length && docs('type:plant state:bihar,odisha').every((p) => /Bihar|Odisha/.test(p.facets!.state!)))
  assert.ok(docs('type:plant -region:nr').length && docs('type:plant -region:nr').every((p) => !p.facets!.region!.endsWith(' NR')))
  assert.equal(first('"tata power"'), 'Tata Power Trading')
})
test('a time is its 15-minute block', () => {
  assert.deepEqual(docs('18:37').map((b) => b.title), ['18:30 to 18:45'])
  assert.deepEqual(docs('6:30 pm price').map((b) => b.title), ['18:30 to 18:45'])
  assert.deepEqual(docs('12 am').map((b) => b.title), ['00:00 to 00:15'])
})
test('half-typed and odd input never throws', () => {
  for (const q of ['', ' ', '"', '-', ':', 'state:', 'state:,', 'mw>', '>', 'in', 'top', '(', '[*', '\\', '25:99', 'type:', 'sort:', 'mw:..', '"a', '99 pm', 'constructor', '__proto__:x', 'constructor:x']) {
    const r = search(index, q)
    marks('Coal (Stock)', r.plan)
    explain(r.plan)
    completion(index, q)
  }
  assert.deepEqual(docs('zzzzqqqq'), [])
})
test('says how it understood the search, and finishes words', () => {
  assert.deepEqual(explain(parse('plants above 2000 mw')), ['MW over 2,000'])
  assert.deepEqual(explain(parse('top 5 traders by price')), ['Highest price first, top 5'])
  assert.equal(completion(index, 'guj'), 'arat')
  assert.deepEqual(marks('Coal Stock', parse('stock')), [['Coal ', false], ['Stock', true]])
})
test('Level 1 gets no figures of locked records, by filter or by sort', () => {
  const basic = buildIndex(docsFor(1, []), KINDS)
  for (const q of ['type:plant mw>0', 'cheapest traders', 'type:auction price>0']) assert.ok(search(basic, q).groups.every((g) => g.docs.every((d) => !d.locked)), q)
  assert.ok(search(basic, 'mundra').total > 0)
})
test('the long lists are searchable, and fast', async () => {
  const all = buildIndex(docsFor(2, await loadFull()), KINDS)
  assert.ok(search(all, 'tamil nadu buyers').groups.some((g) => g.kind.id === 'buyer'))
  const deals = search(all, 'type:deal platform:hpx price<5').groups
  assert.ok(deals.length && deals.every((g) => g.docs.every((d) => d.nums!.price! < 5)))
  const t = performance.now()
  for (let i = 0; i < 10; i++) search(all, 'maharastra buyrs above 5 mu')
  assert.ok((performance.now() - t) / 10 < 100)
})
