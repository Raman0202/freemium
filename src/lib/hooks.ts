import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { PAGES_IN_ORDER } from '../nav.ts'
import { parseAccount, type Account } from './account.ts'
import { blockAt } from './format.ts'
import { wayOf } from './way.ts'

export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => matchMedia(query).matches,
  )
}
/** Keep in step with the phone media query in mobile/mobile.css */
export const usePhone = () => useMedia(PHONE)
const PHONE = '(max-width: 767px), (max-height: 500px) and (pointer: coarse)'
/** Too small for two panels side by side: show one at a time */
export const useCompact = () => useMedia('(max-width: 1099px), (max-height: 520px)')

/** #/unlock/section/view: the way to Premium, a popup over the section's page. */
export const UNLOCK = /^#\/unlock(?:\/([^/]*))?(?:\/.*)?$/
/** The address on screen while the browser takes its picture of the old page for a transition; null the rest of the time. */
let held: string | null = null
let latest: ViewTransition | undefined
const readers = new Set<() => void>()
const showPage = () => { held = null; flushSync(() => readers.forEach((cb) => cb())) }
/** Every page change goes through here: links, buttons and Back. Larger screens animate it with motion.css; phones do so in mobile/motion.ts. */
addEventListener('hashchange', (e) => {
  const from = held ?? new URL(e.oldURL).hash, way = wayOf(from, location.hash, PAGES_IN_ORDER.map((s) => s.id))
  const root = document.documentElement
  // Tabs and full views only slide the menu's highlight: moving the page as well looks like a reload.
  const still = way === 'tab' || way === 'open' || way === 'close' || UNLOCK.test(from) || UNLOCK.test(location.hash) // the last two: a popup over the page
  if (still || !document.startViewTransition || matchMedia(`${PHONE}, (prefers-reduced-motion: reduce)`).matches) return showPage()
  held = from
  root.dataset.way = way
  // The pause lets a page that is loaded, but drawn lazily, get in before the picture of the new page.
  const move = latest = document.startViewTransition(() => { showPage(); return new Promise<void>((done) => { setTimeout(done, 30) }) })
  move.ready.catch(() => {}) // skipped, for a newer page change or a hidden tab
  move.finished.finally(() => { if (latest === move) delete root.dataset.way })
})
/** The address as it is. */
export const useAddress = () => useSyncExternalStore((cb) => { readers.add(cb); return () => { readers.delete(cb) } }, () => held ?? location.hash)
/** The address of the page on screen: under the Premium popup, that of its section. */
export const useHash = () => useAddress().replace(UNLOCK, (_, id?: string) => `#/${id || 'home'}`)

const onStorage = (cb: () => void) => { addEventListener('storage', cb); return () => removeEventListener('storage', cb) }
/** Who is signed in and what they may open, kept in this browser. A stand-in: take it from the session once sign-in and payment exist, and enforce it on the server. */
export function useAccount() {
  const account = parseAccount(useSyncExternalStore(onStorage, () => localStorage.getItem('account')))
  const save = (a: Account | null) => {
    if (a) localStorage.setItem('account', JSON.stringify(a))
    else for (const key of ['account', 'searches', 'read']) localStorage.removeItem(key) // nothing of theirs stays for the next person
    dispatchEvent(new Event('storage')) // browsers send it to other tabs only
  }
  return { account, level: account?.level ?? 1, save }
}

/** Level 2 opens a full view as a page of its own, at #/section/id. Phones and Level 1 open it in a dialog over the section. */
export function useFullPage() {
  const phone = usePhone(), { level } = useAccount()
  return !phone && level === 2
}

/** Id of the full view to show, opened by the link #/section/id or by the setter. With `page`, the address keeps the id for as long as the view is open. */
export function useLinkedView(page = false) {
  const [, section, linked] = useHash().split('/')
  const [own] = useState(section)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => {
    if (page || !linked || section !== own) return // leaving this page: the rest of the address is for the next one
    history.replaceState(null, '', `#/${section}`) // the link did its job; Back should not reopen it
    setOpen(linked)
  }, [page, own, section, linked])
  const go = useCallback((id: string | null) => { location.hash = id ? `#/${own}/${id}` : `#/${own}` }, [own])
  return page ? [section === own && linked ? linked : null, go] as const : [open, setOpen] as const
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
