import type { ReactNode } from 'react'
import { Bell, Ellipsis, Search } from 'lucide-react'
import { blockAt, blockTime } from '../lib/format.ts'
import { useNow } from '../lib/hooks.ts'
import { SECTIONS, type Section } from '../nav.ts'
import { slideTo } from './motion.ts'

type Open = (what: 'search' | 'alerts' | 'more' | 'account') => void

function Time() {
  const now = useNow(), block = blockAt(now)
  return <p>{new Date(now).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST, block {block + 1} ends {blockTime(block + 1)}</p>
}

/** Phone frame: app bar, one scrolling page, and tabs in reach of the thumb. */
export function PhoneShell({ section, alerts, initials, onOpen, children }: { section: Section; alerts: number; initials: string; onOpen: Open; children: ReactNode }) {
  const more = SECTIONS.indexOf(section) >= 4
  return (
    <div className="m-app">
      <header className="m-top">
        <div><h1>{section.label}</h1><Time /></div>
        <button type="button" aria-label="Search" onClick={() => onOpen('search')}><Search size={20} aria-hidden /></button>
        <button type="button" aria-label={`Alerts, ${alerts}`} onClick={() => onOpen('alerts')}><Bell size={20} aria-hidden />{alerts > 0 && <em>{alerts}</em>}</button>
        <button type="button" className="m-me" aria-label="Account" onClick={() => onOpen('account')}><span>{initials}</span></button>
      </header>
      <main key={section.id} className="m-page" aria-label={section.label}>{children}</main>
      <nav className="m-tabs" aria-label="Sections">
        <span aria-hidden style={{ transform: `translateX(${Math.min(4, SECTIONS.indexOf(section)) * 100}%)` }} />
        {SECTIONS.slice(0, 4).map((s) => <a key={s.id} href={`#/${s.id}`} aria-current={s === section ? 'page' : undefined} onClick={(e) => { e.preventDefault(); slideTo(`#/${s.id}`) }}><s.icon size={22} aria-hidden />{s.short}</a>)}
        <button type="button" aria-current={more ? 'page' : undefined} aria-haspopup="dialog" onClick={() => onOpen('more')}><Ellipsis size={22} aria-hidden />{more ? section.short : 'More'}</button>
      </nav>
    </div>
  )
}
