import { lazy, Suspense } from 'react'

// Home reads the long open access lists, so it loads apart from the public page.
/** Called early by the login page, so that Home is there when the login is done. */
export const loadHome = () => import('./Home.tsx')
const HomePage = lazy(loadHome)
const wait = <p className="empty">Loading…</p>

export const HomeLoader = () => <Suspense fallback={wait}><HomePage /></Suspense>
