/** Upper edges that split values into up to `n` equal-count groups, rounded for the legend. */
export function quantileEdges(values: number[], n: number): number[] {
  const v = values.toSorted((a, b) => a - b)
  if (!v.length) return []
  const cuts = Array.from({ length: n - 1 }, (_, i) => Number(v[Math.floor(((i + 1) * v.length) / n)].toPrecision(2)))
  return [...new Set(cuts)].filter((c) => c > v[0] && c <= v.at(-1)!)
}
/** Index of the group a value falls in: below edges[0] is 0, and so on. */
export const binOf = (v: number, edges: number[]) => edges.filter((e) => v >= e).length
