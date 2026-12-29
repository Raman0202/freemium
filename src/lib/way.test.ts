import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wayOf } from './way.ts'

test('the way from one page to another', () => {
  const way = (a: string, b: string) => wayOf(a, b, ['atlas', 'market', 'price'])
  assert.equal(way('#/market', '#/market/traders'), 'open')
  assert.equal(way('#/market/traders', '#/market'), 'close')
  assert.equal(way('#/market/traders', '#/market/flow'), 'tab')
  assert.equal(way('#/atlas', '#/price'), 'on')
  assert.equal(way('#/market/traders', '#/atlas'), 'back')
  assert.equal(way('', '#/market'), 'fade')
  assert.equal(way('#/login/market', '#/market'), 'fade')
})
