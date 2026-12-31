import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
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
/** The same for a card: its toggle goes to the header that `DialogTools` names, or stays in place without one, as on phones. */
export function InCardHeader({ children }: { children: ReactNode }) {
  const tools = useContext(DialogTools)
  return tools ? createPortal(children, tools) : children
}
/** The right end of the second bar, for the date and time block of a full view. Null in a dialog and on narrow screens. */
export const BarEnd = createContext<HTMLElement | null>(null)
/** Renders its children there, or else beside the view's own controls. */
export function InBarEnd({ children }: { children: ReactNode }) {
  const end = useContext(BarEnd)
  return end ? createPortal(children, end) : <InDialogHeader>{children}</InDialogHeader>
}

/**
 * Native modal dialog (focus trap, Esc, focus return). On phones it is a bottom sheet:
 * drag the handle to 70% or 50%, or flick down to close. A `large` one fills the phone, like a page of its own. Browser Back closes it.
 */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** The transform that puts `el` exactly over `origin`. */
const over = (el: HTMLElement, origin: HTMLElement) => {
  const a = origin.getBoundingClientRect(), b = el.getBoundingClientRect()
  return `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`
}
export function Dialog({ title, onClose, children, bare, large, wide, side, kind, from }: { title: string; /** What the title names, in small letters beside the cross. */ kind?: string; /** Slides in from the right and fills the height. `popup`: out of the right edge of the popup under it, and no further than that popup. A page of its own on phones. */ side?: boolean | 'popup'; onClose: () => void; children: ReactNode; bare?: boolean; large?: boolean; /** With `large`: use more of a wide screen. */ wide?: boolean; /** Grows out of this element, and shrinks back into it. Not on phones. */ from?: RefObject<HTMLElement | null> }) {
  const ref = useRef<HTMLDialogElement>(null)
  const phone = usePhone()
  const page = phone && (large || side)
  const [tools, setTools] = useState<HTMLElement | null>(null)
  const drag = useRef<{ y: number; h: number; t: number } | null>(null)
  const latest = useRef(onClose)
  latest.current = onClose
  const onPhone = useRef(phone)
  onPhone.current = phone

  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    if (from?.current && !onPhone.current && !still()) {
      el.style.transformOrigin = '0 0'
      el.animate([{ transform: over(el, from.current), opacity: 0.4 }, { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2, 0, 0, 1)' })
    }
    return () => el.close()
  }, [])
  useEffect(() => {
    // Dialogs can stack, so each entry names all that are open, and one closes only when the current entry no longer names it.
    const id = `${Date.now()}-${Math.random()}`
    history.pushState({ dialog: id, open: [...(history.state?.open ?? []), id] }, '')
    const pop = () => { if (!history.state?.open?.includes(id)) leave() }
    addEventListener('popstate', pop)
    return () => removeEventListener('popstate', pop)
  }, [])
  /** On phones, or with `from`, it goes back out the way it came in. */
  const leave = () => {
    const el = ref.current!
    const origin = from?.current
    if (still() || (!onPhone.current && !origin && !side)) return latest.current()
    const timing = { duration: 240, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' } as const
    el.animate({ opacity: 0 }, { ...timing, pseudoElement: '::backdrop' })
    const end = !onPhone.current && side === 'popup' ? { transform: ['none', 'translateX(100%)'], clipPath: ['inset(0 0 0 -80px)', 'inset(0 100% 0 -80px)'] } : !onPhone.current && origin ? { transform: over(el, origin), opacity: 0 } : { transform: page || side ? 'translateX(calc(100% + 12px))' : 'translateY(100%)' }
    el.animate(end, timing).finished.then(() => { if (el.isConnected) latest.current() }, () => {})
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
    <dialog ref={ref} className={`dialog${bare ? ' palette' : ''}${large || side ? ' large' : ''}${side ? ' side' : ''}${side === 'popup' ? ' in-popup' : ''}${wide ? ' wide' : ''}`} aria-label={title}
      onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === ref.current) close() }}>
      {!page && <div className="sheet-handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden><i /></div>}
      {!bare && <header>{page && <IconButton label="Back" icon={ArrowLeft} onClick={close} />}<h2>{title}</h2><div ref={setTools} className="dialog-tools" />{kind && <small className="dialog-kind">{kind}</small>}{!page && <IconButton label="Close" icon={X} onClick={close} />}</header>}
      <div className="dialog-body"><BarEnd value={null}><DialogTools value={tools}>{children}</DialogTools></BarEnd></div>
    </dialog>
  )
}
