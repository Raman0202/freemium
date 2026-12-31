import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CSP, fileAllowed, plain } from './security.ts'

const SRC = join(import.meta.dirname, '..')
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts')).map((f) => ({ f, code: readFileSync(join(SRC, f), 'utf8') }))

test('no code turns text into HTML or script', () => {
  const sink = /dangerouslySetInnerHTML|\.(inner|outer)HTML\b|insertAdjacentHTML|document\.write|\beval\(|new Function\(|javascript:|srcdoc/i
  assert.deepEqual(files.filter(({ code }) => sink.test(code)).map(({ f }) => f), [])
})

test('links to a new tab do not hand over the page or its address, and nothing uses plain http', () => {
  for (const { f, code } of files) {
    for (const [, after] of code.matchAll(/target(?:=|: )['"]_blank['"](.{0,40})/g)) assert.match(after, /noreferrer/, f)
    assert.doesNotMatch(code, /['"`]http:\/\//, f)
  }
})

test('the policy allows no inline or outside script', () => {
  assert.doesNotMatch(CSP, /unsafe|\*|https?:/)
  assert.match(CSP, /script-src 'self';/)
})

test('only documents of a sensible size can be attached', () => {
  assert.ok(fileAllowed({ name: 'Tariff order.PDF', size: 1000 }))
  for (const bad of [{ name: 'a.exe', size: 1 }, { name: 'a.pdf.html', size: 1 }, { name: 'a.svg', size: 1 }, { name: 'a.pdf', size: 0 }, { name: 'a.pdf', size: 21 * 1024 * 1024 }]) assert.equal(fileAllowed(bad), false, bad.name)
  assert.equal(plain('a\u202Efdp.exe\n'), 'afdp.exe')
})
