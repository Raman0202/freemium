export type DayChange = { from: number; to: number; /** To less from. */ by: number; /** The same in %, null when it started from nothing. */ pct: number | null; average: number }
/** The last day against the one before it, and the average of all days. Days without a value are left out. */
export function lastChange(days: (number | null)[]): DayChange | null {
  const known = days.filter((v) => v !== null)
  if (known.length < 2) return null
  const [from, to] = known.slice(-2)
  return { from, to, by: to - from, pct: from ? ((to - from) / Math.abs(from)) * 100 : null, average: known.reduce((a, b) => a + b, 0) / known.length }
}
