import { useEffect, useRef } from 'react'

/** One record to open on the page at `path`: what a search result leads to. Kept out of the address, which only knows pages. */
export type Target = { path: string; kind: string; id: string }
let target: Target | null = null
const waiting = new Set<() => void>()
/** Call it after the address has changed. The page may already be open, or may still have to load. */
export const aimAt = (t: Target | null) => { target = t; waiting.forEach((take) => take()) }
/** Opens the record a search result asked for on this page, once. */
export function useTarget(path: string, open: (t: Target) => void) {
  const latest = useRef(open)
  latest.current = open
  useEffect(() => {
    const take = () => { if (target?.path !== path) return; const t = target; target = null; latest.current(t) }
    take()
    waiting.add(take)
    return () => { waiting.delete(take) }
  }, [path])
}
