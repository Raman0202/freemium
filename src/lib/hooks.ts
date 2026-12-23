import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { blockAt } from './format.ts'

export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => matchMedia(query).matches,
  )
}
/** Keep in step with the phone media query in mobile/mobile.css */
export const usePhone = () => useMedia('(max-width: 767px), (max-height: 500px) and (pointer: coarse)')
/** Too small for two panels side by side: show one at a time */
export const useCompact = () => useMedia('(max-width: 1099px), (max-height: 520px)')

export const useHash = () => useSyncExternalStore((cb) => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb) }, () => location.hash)

export type Plan = 'free' | 'paid'
const planNow = (): Plan => (localStorage.getItem('plan') === 'paid' ? 'paid' : 'free')
/** Plan being viewed, kept in this browser. For testing only: take it from the session once sign-in exists, and enforce it on the server. */
export function usePlan() {
  const plan = useSyncExternalStore((cb) => { addEventListener('storage', cb); return () => removeEventListener('storage', cb) }, planNow)
  // Browsers send `storage` to other tabs only, so tell this one too.
  const setPlan = (p: Plan) => { localStorage.setItem('plan', p); dispatchEvent(new Event('storage')) }
  return [plan, setPlan] as const
}

/** Id of the full view to show, opened by the link #/section/id or by the setter. */
export function useLinkedView() {
  const [, section, linked] = useHash().split('/')
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => {
    if (!linked) return
    history.replaceState(null, '', `#/${section}`) // the link did its job; Back should not reopen it
    setOpen(linked)
  }, [section, linked])
  return [open, setOpen] as const
}

const everySecond = (cb: () => void) => { const t = setInterval(cb, 1000); return () => clearInterval(t) }
/** Current time in ms, to the second. Re-renders every second, so use it in small components only. */
export const useNow = () => useSyncExternalStore(everySecond, () => Math.floor(Date.now() / 1000) * 1000)

/** Running 15-minute block, 0-95. Re-renders when the block changes. */
export const useBlock = () => useSyncExternalStore(everySecond, () => blockAt(Date.now()))

/** Element size, tracked. Returns [ref, width, height]. */
export function useSize<T extends HTMLElement>() {
  const [el, ref] = useState<T | null>(null)
  const [size, set] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    if (!el) return
    const read = () => set({ w: el.clientWidth, h: el.clientHeight })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [useCallback((n: T | null) => ref(n), []), size.w, size.h] as const
}
