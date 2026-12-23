export type Cell = string | number | null | undefined
export type Sort = { key: string; dir: 1 | -1 }

export function sortRows<R>(rows: R[], sort?: Sort): R[] {
  if (!sort) return rows
  const v = (r: R) => (r as Record<string, Cell>)[sort.key]
  return rows.toSorted((a, b) => {
    const x = v(a), y = v(b)
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1 // empty last, both directions
    return sort.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true }))
  })
}
