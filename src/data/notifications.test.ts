import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coalPlants, reservoirs } from './index.ts'
import { NOTE_GROUPS } from './notifications.ts'

const names = (id: string) => NOTE_GROUPS.find((g) => g.id === id)!.notes.map((n) => n.name)

test('every critical plant and low reservoir has one notification, the worst first', () => {
  assert.deepEqual(names('coal'), coalPlants.filter((p) => p.status === 'Critical').sort((a, b) => a.days - b.days).map((p) => p.plant))
  assert.deepEqual(names('reservoir').sort(), reservoirs.filter((r) => r.pct <= r.normal - 10).map((r) => r.reservoir).sort())
})

test('notifications have ids of their own, so that one can be read without the others', () => {
  const ids = NOTE_GROUPS.flatMap((g) => g.notes.map((n) => n.id))
  assert.equal(new Set(ids).size, ids.length)
})
