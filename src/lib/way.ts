/** How a page change looks: a full view opens or closes, another tab of it, the next or previous section, or a plain fade. */
export type Way = 'open' | 'close' | 'tab' | 'on' | 'back' | 'fade'
/** The way from one address to another, #/section/view. `ids` are the sections in menu order; any other page fades. */
export function wayOf(from: string, to: string, ids: string[]): Way {
  const [, a, viewA] = from.split('/'), [, b, viewB] = to.split('/')
  const i = ids.indexOf(a), j = ids.indexOf(b)
  if (i < 0 || j < 0) return 'fade'
  if (i !== j) return j > i ? 'on' : 'back'
  return !viewA ? 'open' : !viewB ? 'close' : 'tab'
}
