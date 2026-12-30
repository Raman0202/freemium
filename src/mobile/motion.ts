import { useEffect, useRef, useState } from 'react'
import { PAGES_IN_ORDER } from '../nav.ts'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const settle = (t: number) => 1 - (1 - t) ** 4

/** Numbers that glide to new values. With `snap`, or a different count, they jump: a finger on a chart must never wait. */
export function useGlide(target: number[], snap = false, ms = 450) {
  const [shown, setShown] = useState(target)
  const latest = useRef(target)
  const key = target.join()
  useEffect(() => {
    const from = latest.current, to = target
    const put = (v: number[]) => { latest.current = v; setShown(v) }
    if (snap || calm() || from.length !== to.length) return put(to)
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms)), k = settle(t)
      put(t === 1 ? to : to.map((v, i) => from[i] + (v - from[i]) * k))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [key, snap, ms])
  return snap || shown.length !== target.length ? target : shown
}

const place = (hash: string) => PAGES_IN_ORDER.findIndex((s) => s.id === hash.split('/')[1])
/** Goes to a section with the page sliding from the side its tab is on. Browsers without view transitions just go. */
export function slideTo(path: string) {
  if (path === location.hash) return document.querySelector('.m-page')?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })
  if (!document.startViewTransition || calm()) { location.hash = path; return }
  document.documentElement.dataset.slide = place(path) < place(location.hash) ? 'back' : 'on'
  document.startViewTransition(() => new Promise<void>((done) => {
    // React draws the new page on hashchange; the timer is a way out if that event never comes.
    addEventListener('hashchange', () => setTimeout(done, 30), { once: true })
    setTimeout(done, 300)
    location.hash = path
  }))
}
