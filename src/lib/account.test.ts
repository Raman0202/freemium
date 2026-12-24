import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initialsOf, nameFrom, parseAccount } from './account.ts'

test('only a well-formed account counts as signed in, and only level 2 opens level 2', () => {
  for (const bad of [null, '', '{', '1', '{}', '{"name":"","email":"a@b.c"}']) assert.equal(parseAccount(bad), null)
  assert.equal(parseAccount('{"name":"A","email":"a@b.c","level":"2"}')?.level, 1)
  assert.equal(parseAccount('{"name":"A","email":"a@b.c","level":2}')?.level, 2)
})

test('name and initials from an email address', () => {
  assert.equal(nameFrom('asha.rao@example.com'), 'Asha Rao')
  assert.equal(nameFrom('...@example.com'), '...@example.com')
  assert.equal(initialsOf('Asha Devi Rao'), 'AD')
})
