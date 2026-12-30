import { avg, blockTime } from './format.ts'

/** How the hours of a schedule, an auction or a deal are held against the blocks picked. */
export type Mode = 'include' | 'exclude' | 'overlap' | 'within' | 'exact'

const known = new Map<string, Set<number>>()
/** The 15-minute blocks (0 to 95) in hours such as "00:00–09:00, 18:00–24:00". Hours can pass midnight. Unknown hours have none. */
export function blocksOf(hours: string | null | undefined): Set<number> {
  const text = hours ?? ''
  let blocks = known.get(text)
  if (!blocks) {
    blocks = new Set()
    for (const [, h1, m1, h2, m2] of text.matchAll(/(\d\d):(\d\d)\s*(?:–|-|to)\s*(\d\d):(\d\d)/g)) {
      const from = +h1 * 60 + +m1, to = +h2 * 60 + +m2
      for (let b = 0; b < 96; b++) if (from < to ? b * 15 >= from && b * 15 < to : b * 15 >= from || b * 15 < to) blocks.add(b)
    }
    known.set(text, blocks)
  }
  return blocks
}

/** The blocks from one to another, both included. A first block after the last one passes midnight. */
export const spanOf = (from: number, to: number) => Array.from({ length: ((to - from + 96) % 96) + 1 }, (_, i) => (from + i) % 96)
/** "06:00–10:00" */
export const spanHours = (from: number, to: number) => `${blockTime(from)}–${to === 95 ? '24:00' : blockTime(to + 1)}`
export const allBut = (blocks: number[]) => Array.from({ length: 96 }, (_, b) => b).filter((b) => !blocks.includes(b))

/** Whether hours fit the blocks picked. Unknown hours never do. */
export function fits(hours: string | null | undefined, picked: number[], mode: Mode) {
  const own = blocksOf(hours), shared = picked.filter((b) => own.has(b)).length
  if (!own.size) return false
  return { include: shared === picked.length, exclude: !shared, overlap: shared > 0, within: shared === own.size, exact: shared === own.size && shared === picked.length }[mode]
}

/** One row for several blocks: the average of every number. Texts are those of the first block. */
export function meanOf<R extends object>(rows: R[], blocks: number[]): R {
  const first = rows[blocks[0]]
  return Object.fromEntries(Object.entries(first).map(([k, v]) => [k, typeof v === 'number' ? avg(blocks.map((b) => (rows[b] as Record<string, number>)[k])) : v])) as R
}

/** Blocks in a row, as pairs of a first and a last one. */
export const runsOf = (blocks: number[]) => blocks.toSorted((a, b) => a - b).reduce<[number, number][]>((runs, b) => {
  const last = runs.at(-1)
  if (last && last[1] === b - 1) last[1] = b
  else runs.push([b, b])
  return runs
}, [])
