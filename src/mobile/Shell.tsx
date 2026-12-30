import type { CSSProperties, ReactNode } from 'react'
import { Bell, ChevronDown, Search, Zap } from 'lucide-react'
import { SourceStrip } from '../components/SourceStrip.tsx'
import { blockAt, blockTime } from '../lib/format.ts'
import { useAccount, useNow } from '../lib/hooks.ts'
import { PAGES_IN_ORDER, type Section } from '../nav.ts'
import { slideTo } from './motion.ts'

type Open = (what: 'search' | 'alerts' | 'more' | 'account') => void

function Time() {
  const now = useNow(), block = blockAt(now)
  return <p>{new Date(now).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST, block {block + 1} ends {blockTime(block + 1)}</p>
}

/** Tabs from left to right, with Vidyut AI in the middle. The other pages open from the title. A login puts Home first. */
const tabs = (...ids: string[]) => ids.map((id) => PAGES_IN_ORDER.find((s) => s.id === id)!)
const GUEST_TABS = tabs('atlas', 'market', 'vidyut', 'price', 'bess'), MEMBER_TABS = tabs('home', 'atlas', 'vidyut', 'market', 'price')

/** Phone frame: app bar, one scrolling page, and tabs in reach of the thumb. */
export function PhoneShell({ section, alerts, initials, onOpen, children }: { section: Section; alerts: number; initials: string; onOpen: Open; children: ReactNode }) {
  const TABS = useAccount().account ? MEMBER_TABS : GUEST_TABS
  return (
    <div className="m-app">
      <header className="m-top">
        <div><h1><button type="button" aria-haspopup="dialog" aria-label={`${section.label}, all pages`} onClick={() => onOpen('more')}><span>{section.label}</span><ChevronDown size={18} aria-hidden /></button></h1><Time /></div>
        <button type="button" aria-label="Search" onClick={() => onOpen('search')}><Search size={20} aria-hidden /></button>
        <button type="button" aria-label={`Alerts, ${alerts}`} onClick={() => onOpen('alerts')}><Bell size={20} aria-hidden />{alerts > 0 && <em>{alerts}</em>}</button>
        <button type="button" className="m-me" aria-label="Account" onClick={() => onOpen('account')}><span>{initials}</span></button>
      </header>
      <main key={section.id} className="m-page" aria-label={section.label}>{children}<SourceStrip /></main>
      <nav className="m-tabs" aria-label="Sections">
        {section.id !== 'vidyut' && TABS.includes(section) && <span aria-hidden style={{ '--i': TABS.indexOf(section) } as CSSProperties} />}
        {TABS.map((s) => <a key={s.id} href={`#/${s.id}`} className={s.id === 'vidyut' ? 'm-orb' : undefined} aria-current={s === section ? 'page' : undefined} onClick={(e) => { e.preventDefault(); slideTo(`#/${s.id}`) }}>{s.id === 'vidyut' ? <i aria-hidden><Zap size={24} /></i> : <s.icon size={22} aria-hidden />}{s.short}</a>)}
      </nav>
    </div>
  )
}
