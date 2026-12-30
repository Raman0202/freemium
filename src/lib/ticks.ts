/** Round axis values from `low` or below to `high` or above, in three to five steps, with as little empty space as they allow. */
export function roundTicks(low: number, high: number) {
  if (!(high > low)) return [low, low + 1]
  const size = 10 ** Math.floor(Math.log10((high - low) / 5))
  const options = [1, 2, 2.5, 5, 10, 20, 25, 50].map((n) => {
    const step = n * size, from = Math.floor(low / step), count = Math.ceil(high / step) - from
    return Array.from({ length: count + 1 }, (_, i) => (from + i) * step)
  }).filter((t) => t.length >= 4 && t.length <= 6)
  const span = (t: number[]) => t.at(-1)! - t[0]
  return options.length ? options.reduce((a, b) => (span(b) < span(a) ? b : a)) : [low, high]
}
