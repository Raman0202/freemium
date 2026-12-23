import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, X } from 'lucide-react'
import { usePhone } from '../lib/hooks.ts'
import { IconButton } from './controls.tsx'

/** Place in the open dialog's header, beside the title, for a view's own controls. */
export const DialogTools = createContext<HTMLElement | null>(null)
/** Renders its children in that place. Use inside a Dialog. */
export function InDialogHeader({ children }: { children: ReactNode }) {
  const tools = useContext(DialogTools)
  return tools && createPortal(children, tools)
}

/**
 * Native modal dialog (focus trap, Esc, focus return). On phones it is a bottom sheet:
 * drag the handle to 70% or 50%, or flick down to close. A `large` one fills the phone, like a page of its own. Browser Back closes it.
 */
export function Dialog({ title, onClose, children, bare, large, wide }: { title: string; onClose: () => void; children: ReactNode; bare?: boolean; large?: boolean; /** With `large`: use more of a wide screen. */ wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const phone = usePhone()
  const page = phone && large
  const [tools, setTools] = useState<HTMLElement | null>(null)
  const drag = useRef<{ y: number; h: number; t: number } | null>(null)
  const latest = useRef(onClose)
  latest.current = onClose
  const onPhone = useRef(phone)
  onPhone.current = phone

  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    // Dialogs can stack, so each one closes only when its own history entry is no longer current.
    const id = `${Date.now()}-${Math.random()}`
    history.pushState({ dialog: id }, '')
    const pop = () => { if (history.state?.dialog !== id) leave() }
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [])
  /** On phones it goes back out the way it came in. */
  const leave = () => {
    const el = ref.current!
    if (!onPhone.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return latest.current()
    const timing = { duration: 240, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' } as const
    el.animate({ opacity: 0 }, { ...timing, pseudoElement: '::backdrop' })
    el.animate({ transform: page ? 'translateX(100%)' : 'translateY(100%)' }, timing).finished.then(() => { if (el.isConnected) latest.current() }, () => {})
  }
  const close = () => history.back() // popstate then calls onClose, so Back and X share one path

  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, h: ref.current!.offsetHeight, t: e.timeStamp }
    ref.current!.style.transition = 'none'
  }
  const move = (e: PointerEvent) => {
    if (drag.current) ref.current!.style.height = `${Math.min(innerHeight * 0.8, drag.current.h + drag.current.y - e.clientY)}px`
  }
  const up = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const el = ref.current!
    el.style.transition = ''
    const speed = (e.clientY - d.y) / Math.max(1, e.timeStamp - d.t) // px/ms, down is positive
    const pct = (el.offsetHeight / innerHeight) * 100
    if (speed > 0.6 || pct < 38) return close()
    el.style.height = `${speed < -0.6 || pct > 75 ? 80 : pct > 60 ? 70 : 50}dvh`
  }
  return (
    <dialog ref={ref} className={`dialog${bare ? ' palette' : ''}${large ? ' large' : ''}${wide ? ' wide' : ''}`} aria-label={title}
      onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === ref.current) close() }}>
      {!page && <div className="sheet-handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden><i /></div>}
      {!bare && <header>{page && <IconButton label="Back" icon={ArrowLeft} onClick={close} />}<h2>{title}</h2><div ref={setTools} className="dialog-tools" />{!page && <IconButton label="Close" icon={X} onClick={close} />}</header>}
      <div className="dialog-body"><DialogTools value={tools}>{children}</DialogTools></div>
    </dialog>
  )
}
