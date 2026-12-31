/** A filter of a table: a list of values to tick, or a range of numbers. */
export type Filter<R> = { id: string; label: string; /** Only on phones, which do not show the tiles that do the same. */ phoneOnly?: boolean; /** Filters of different sides narrow separate lists, so they leave each other's values alone. */ side?: string } & (
  | { /** The row's value, or values. */ of: (r: R) => string | null | readonly string[]; /** How a value reads. */ name?: (v: string) => string; /** Says that a row has no value. */ none?: string; /** Order by value, not by number of rows. */ inOrder?: boolean; range?: undefined }
  | { range: (r: R) => number | null; unit: string; of?: undefined }
)
/** What is picked, by filter id: the ticked values, or the text of [from, to], where '' is open. */
export type Picks = Record<string, string[]>

const valuesOf = <R>(f: Filter<R>, r: R): readonly string[] => {
  const v = f.of!(r)
  return typeof v === 'string' ? [v] : v ?? ['']
}
/** Whether a filter is in use. A ticked '' means "no value", so only a range can be all empty. */
export const inUse = <R>(f: Filter<R>, picks: Picks) => (f.range ? !!picks[f.id]?.some((v) => v !== '') : !!picks[f.id]?.length)
export const nameOf = <R>(f: Filter<R>, v: string) => (f.range ? v : v === '' ? f.none ?? 'Not given' : f.name?.(v) ?? v)

/** Rows that pass every filter in use, leaving out the filter `except`. */
export function filterRows<R>(rows: R[], filters: Filter<R>[], picks: Picks, except?: string): R[] {
  const used = filters.filter((f) => f.id !== except && inUse(f, picks))
  if (!used.length) return rows
  return rows.filter((r) => used.every((f) => {
    const picked = picks[f.id]
    if (!f.range) return valuesOf(f, r).some((v) => picked.includes(v))
    const v = f.range(r), [from, to] = picked
    return v !== null && (from === '' || v >= +from) && (to === '' || v <= +to)
  }))
}

/** Values to tick, each with the rows it would give under the other filters. Ticked values stay, even with no rows. */
export function optionsOf<R>(rows: R[], filters: Filter<R>[], picks: Picks, f: Filter<R>) {
  const counts = new Map((picks[f.id] ?? []).map((v) => [v, 0]))
  const near = filters.filter((x) => !x.side || !f.side || x.side === f.side)
  for (const r of filterRows(rows, near, picks, f.id)) for (const v of valuesOf(f, r)) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts].map(([value, count]) => ({ value, count, label: nameOf(f, value) }))
    .sort((a, b) => (!f.range && f.inOrder ? a.value.localeCompare(b.value) : b.count - a.count || a.label.localeCompare(b.label)))
}

const DATE = /^\d{4}-\d{2}-\d{2}/
const dateName = (v: string) => new Date(v.slice(0, 10)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) + v.slice(10).replace('T', ' ')
/** One filter for each column that has values, for a table without filters of its own: ticks for words, a range for numbers. */
export function columnFilters<R extends object>(columns: { key: keyof R & string; label: string; unit?: string; kind?: string }[], rows: R[]): Filter<R>[] {
  if (rows.length < 2) return []
  return columns.flatMap(({ key, label, unit, kind }): Filter<R>[] => {
    const cell = (r: R) => (r as Record<string, unknown>)[key], first = rows.map(cell).find((v) => v != null && v !== '')
    if (first === undefined || !label) return []
    if (kind === 'num' || kind === 'signed') return [{ id: key, label: label === '#' ? 'Rank' : label, unit: unit ?? '', range: (r) => { const v = cell(r); return typeof v === 'number' ? v : null } }]
    return [{ id: key, label, inOrder: kind === 'mono', name: DATE.test(String(first)) ? dateName : undefined, of: (r) => { const v = cell(r); return v == null || v === '' ? null : String(v) } }]
  })
}

/** One figure of a chart: its place on the x axis, and its series. */
export type Point = { at: number; series: number }
/** The filters of a chart: its blocks of the day or the names along its x axis, and its series. */
export function chartFilters(series: string[], places: string[], blocks: boolean, axis: string): Filter<Point>[] {
  const pad = (n: number) => String(n).padStart(4, '0')
  return [
    ...(places.length < 2 ? [] : blocks ? [{ id: 'x', label: 'Time block', unit: 'block', range: (p: Point) => p.at + 1 }] : [{ id: 'x', label: axis, inOrder: true, of: (p: Point) => pad(p.at), name: (v: string) => places[+v] }]),
    ...(series.length < 2 ? [] : [{ id: 'series', label: 'Series', inOrder: true, of: (p: Point) => pad(p.series), name: (v: string) => series[+v] }]),
  ]
}
