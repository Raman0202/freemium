export type Point = [x: number, y: number]
/** SVG path through every point, smooth but never above or below its neighbours, so a curve shows no peak the data does not have. */
export function curve(p: Point[]) {
  const slope = p.slice(1).map(([x, y], i) => (y - p[i][1]) / (x - p[i][0]))
  const at = p.map((_, i) => {
    const a = slope[i - 1], b = slope[i]
    return a === undefined ? b : b === undefined ? a : a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  const f = (n: number) => +n.toFixed(1)
  return p.map(([x, y], i) => {
    if (!i) return `M${f(x)} ${f(y)}`
    const [x0, y0] = p[i - 1], h = (x - x0) / 3
    return `C${f(x0 + h)} ${f(y0 + at[i - 1] * h)} ${f(x - h)} ${f(y - at[i] * h)} ${f(x)} ${f(y)}`
  }).join('')
}
