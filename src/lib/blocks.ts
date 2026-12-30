/** Whether a 15-minute block (0 to 95) lies in hours such as "00:00–09:00, 18:00–24:00". Hours can pass midnight. Unknown hours hold no block. */
export function inHours(hours: string | null | undefined, block: number) {
  const at = block * 15
  return [...(hours ?? '').matchAll(/(\d\d):(\d\d)\s*[–-]\s*(\d\d):(\d\d)/g)].some(([, h1, m1, h2, m2]) => {
    const from = +h1 * 60 + +m1, to = +h2 * 60 + +m2
    return from < to ? at >= from && at < to : at >= from || at < to
  })
}
