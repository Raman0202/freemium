import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { parseAccount, type Account } from './account.ts'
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

const onStorage = (cb: () => void) => { addEventListener('storage', cb); return () => removeEventListener('storage', cb) }
/** Who is signed in and what they may open, kept in this browser. A stand-in: take it from the session once sign-in and payment exist, and enforce it on the server. */
export function useAccount() {
  const account = parseAccount(useSyncExternalStore(onStorage, () => localStorage.getItem('account')))
  const save = (a: Account | null) => {
    if (a) localStorage.setItem('account', JSON.stringify(a))
    else localStorage.removeItem('account')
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
