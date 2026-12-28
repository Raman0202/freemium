import { Fragment, useEffect, useState, type JSX, type KeyboardEvent } from 'react'
import { CalendarDays, Clock3, Bell, House, Lock, Search, X } from 'lucide-react'
import { Badge, Button, Dialog, DialogTools, Enterprise, IconButton, Logo, Segmented } from './components/index.ts'
import { coalPlants, prices } from './data/index.ts'
import { initialsOf } from './lib/account.ts'
import { blockAt, blockTime, fmt } from './lib/format.ts'
import { useAccount, useFullPage, useHash, useNow, usePhone } from './lib/hooks.ts'
import { SCREENS } from './mobile/screens.tsx'
import { PhoneShell } from './mobile/Shell.tsx'
import { ENTERPRISE, GROUPS, linksOf, pathOf, SECTIONS, TABS } from './nav.ts'
import { Access } from './pages/Access.tsx'
import { PowerAtlas } from './pages/Atlas.tsx'
import { Bess } from './pages/Bess.tsx'
import { Billing } from './pages/Billing.tsx'
import { Epm } from './pages/Epm.tsx'
import { Ies } from './pages/Ies.tsx'
import { Landing } from './pages/Landing.tsx'
import { MarketMonitoring } from './pages/Market.tsx'
import { PriceForecast } from './pages/Price.tsx'
import { Vidyut, VidyutButton } from './pages/Vidyut.tsx'

const PAGES: Record<string, () => JSX.Element> = { atlas: PowerAtlas, price: PriceForecast, market: MarketMonitoring, bess: Bess, ies: Ies, billing: Billing, epm: Epm }

const peakPrice = Math.max(...prices.DAM.map((p) => p.forecast))
const ALERTS = [
  ...(peakPrice >= 8 ? [{ text: `Maximum DAM price forecast: ₹${fmt(peakPrice, 2)}/kWh`, status: 'DAM', path: '#/price/dam' }] : []),
  ...coalPlants.filter((p) => p.status === 'Critical').map((p) => ({ text: `${p.plant}: ${fmt(p.days, 1)} days of coal stock`, status: 'Critical', path: '#/atlas/plants' })),
]
/** The same page on desktop and phone. */
function VidyutPage() {
  const name = useAccount().account?.name ?? 'Guest'
  return <Vidyut account={{ name, initials: initialsOf(name) }} />
}
const DESTINATIONS = SECTIONS.flatMap((s) => linksOf(s).map((v) => ({ section: s.label, ...v })))

const sectionOf = (hash: string) => SECTIONS.find((s) => s.id === hash.split('/')[1]) ?? SECTIONS[0]
/** Whether the address asks for one of the section's full views. */
const hasView = (hash: string) => sectionOf(hash).views.some((v) => v.id === hash.split('/')[2])

/** The bare address is the landing page, #/login and #/unlock the way in, and #/section the app. */
export function App() {
  const hash = useHash()
  const phone = usePhone()
  const fullPage = useFullPage()
  if (/^#\/(login|unlock)(\/|$)/.test(hash)) return <Access />
  const home = /^#?\/?$/.test(hash)
  const { id } = sectionOf(hash)
  // One button for every page, so that it can move between its two forms.
  return <>{home ? <Landing /> : <Shell />}{(home || (!phone && id !== 'vidyut')) && <VidyutButton bar={!home && id === 'atlas' && !(fullPage && hasView(hash))} />}</>
}

function Shell() {
  const hash = useHash()
  const phone = usePhone()
  const { account, level, save } = useAccount()
  const initials = initialsOf(account?.name ?? 'Guest')
  const [open, setOpen] = useState<'search' | 'alerts' | 'more' | 'account' | null>(null)
  const section = sectionOf(hash)
  const fullPage = useFullPage()
  const full = fullPage && section.id !== 'vidyut' && hasView(hash)
  const [tools, setTools] = useState<HTMLElement | null>(null)
  const Page = section.id === 'vidyut' ? VidyutPage : (phone ? SCREENS : PAGES)[section.id]

  const page = section.enterprise ? <Enterprise section={section}><Page /></Enterprise> : <Page />

  useEffect(() => { document.title = `${section.label} · GNAi` }, [section])
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => o ?? 'search') }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const goSection = (id: string) => { location.hash = `#/${id}` }
  // Replaces the dialog's own history entry, so Back returns to the previous page and not to the dialog.
  const goFromDialog = (path: string) => { location.replace(path); setOpen(null) }

  return (
    <>
      {phone ? <PhoneShell section={section} alerts={ALERTS.length} initials={initials} onOpen={setOpen}>{page}</PhoneShell> : <div className="app">
      <header className="top">
        <a className="brand" href="#/" aria-label="GNAi home"><Logo /></a>
        <nav className="ent" aria-label={ENTERPRISE}>{SECTIONS.filter((s) => s.enterprise).map((s) => <a key={s.id} href={pathOf(s)} aria-current={s === section ? 'page' : undefined} title={`${s.label}: enterprise product, contact sales`}><i><s.icon size={14} aria-hidden /><Lock size={8} strokeWidth={3} aria-label="Locked" /></i>{s.label}</a>)}</nav>
        <button type="button" className="search-open" onClick={() => setOpen('search')}><Search size={18} aria-hidden /><span>Search demand, price forecast, traders, coal stock…</span><kbd>Ctrl K</kbd></button>
        <IconButton className="bell" label={`Alerts, ${ALERTS.length}`} icon={Bell} onClick={() => setOpen('alerts')}>{ALERTS.length > 0 && <em>{ALERTS.length}</em>}</IconButton>
        {account ? <button type="button" className="avatar" aria-label="Account" title="Account" onClick={() => setOpen('account')}>{initials}</button> : <a className="btn btn-primary login" href={`#/login/${section.id}`}>Login</a>}
      </header>
      <div className="nav-row">{full ? <><a className="full-tab" href={pathOf(section)} aria-label={`Close, back to ${section.label}`} title="Close full view"><section.icon size={15} aria-hidden /><span>{section.label}</span><i aria-hidden><X size={14} strokeWidth={2.5} /></i></a><div ref={setTools} className="full-tools" /></> : <Segmented variant="bar" label="Sections" value={section.id} onChange={goSection} options={TABS.map((s) => ({ value: s.id, label: s.label, icon: s.icon }))} />}<Clock /></div>

      <main key={section.id} className="page" aria-label={section.label}>
        <DialogTools value={full ? tools : null}>{page}</DialogTools>
      </main>
      </div>}

      {open === 'search' && <SearchPalette onClose={() => setOpen(null)} onGo={goFromDialog} />}
      {open === 'alerts' && (
        <Dialog title="Alerts" onClose={() => setOpen(null)}>
          <ul className="alerts">{ALERTS.map((a) => <li key={a.text}><button type="button" onClick={() => goFromDialog(a.path)}><span>{a.text}</span><Badge tone={a.status === 'DAM' ? 'warning' : undefined}>{a.status}</Badge></button></li>)}</ul>
        </Dialog>
      )}
      {open === 'account' && (
        <Dialog title="Account" onClose={() => setOpen(null)}>
          <div className="account"><i className="avatar" aria-hidden>{initials}</i><div><b>{account?.name ?? 'Guest'}</b><span>{account?.email ?? 'Not logged in'}</span></div><Badge tone={level === 2 ? 'success' : 'soft'}>{level === 2 ? 'Premium' : 'Basic'}</Badge></div>
          <p>{level === 2 ? 'Every full view is open. Enterprise products are separate: contact sales.' : 'Every market page is open. Premium opens the full data behind them.'}</p>
          <div className="account-actions">
            {level === 1 && <Button variant="primary" onClick={() => goFromDialog(`#/unlock/${section.id}`)}>Unlock Premium</Button>}
            {account ? <Button onClick={() => { save(null); setOpen(null) }}>Log out</Button> : <Button onClick={() => goFromDialog(`#/login/${section.id}`)}>Login</Button>}
          </div>
        </Dialog>
      )}
      {open === 'more' && (
        <Dialog title="All pages" onClose={() => setOpen(null)}>
          <div className="more"><button type="button" onClick={() => goFromDialog('#/')}><i aria-hidden><House size={20} /></i><span>Home</span></button>{GROUPS.map((g) => <Fragment key={g.name}><h3 data-group={g.name}>{g.name}</h3>{g.sections.map((s) => <button key={s.id} type="button" aria-current={s === section ? 'page' : undefined} onClick={() => goFromDialog(pathOf(s))}><i aria-hidden><s.icon size={20} /></i><span>{s.label}</span></button>)}</Fragment>)}</div>
        </Dialog>
      )}
    </>
  )
}

/** Indian time, whatever the device's time zone, and the 15-minute block it falls in. */
function Clock() {
  const now = useNow()
  const block = blockAt(now)
  return (
    <dl className="clock" title="Indian Standard Time. The bar shows how much of this 15-minute block has passed.">
      <div><dt><CalendarDays size={15} strokeWidth={2} aria-hidden /><span className="sr">Current date</span></dt><dd>{new Date(now).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}</dd></div>
      <div className="clock-time"><dt><Clock3 size={15} strokeWidth={2} aria-hidden /><span className="sr">Current time</span></dt><dd>{new Date(now).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' })} <small>IST</small></dd></div>
      <div className="clock-block" style={{ backgroundSize: `${((now % 900_000) / 900_000) * 100}% 2px` }}><dt>Block {block + 1}</dt><dd>{blockTime(block)}–{blockTime(block + 1)}</dd></div>
    </dl>
  )
}

function SearchPalette({ onClose, onGo }: { onClose: () => void; onGo: (path: string) => void }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const [scope, setScope] = useState('All')
  const hits = DESTINATIONS.filter((x) => (scope === 'All' || x.section === scope) && `${x.section} ${x.id} ${x.label}`.toLowerCase().includes(q.trim().toLowerCase()))
  const at = Math.min(i, hits.length - 1)
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && hits[at]) { e.preventDefault(); onGo(hits[at].path) }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step && hits.length) {
      e.preventDefault()
      const next = (at + step + hits.length) % hits.length
      setI(next)
      document.getElementById(`hit${next}`)?.scrollIntoView({ block: 'nearest' })
    }
  }
  return (
    <Dialog bare title="Search" onClose={onClose}>
      <div className="palette-input"><Search size={18} aria-hidden /><input autoFocus value={q} placeholder="Search pages" onChange={(e) => { setQ(e.target.value); setI(0) }} onKeyDown={keys} role="combobox" aria-expanded aria-controls="hits" aria-activedescendant={hits[at] ? `hit${at}` : undefined} aria-label="Search pages" /></div>
      <div className="scopes" role="group" aria-label="Filter by section">{['All', ...SECTIONS.map((s) => s.label)].map((s) => <button key={s} type="button" aria-pressed={s === scope} onClick={() => { setScope(s); setI(0) }}>{s}</button>)}</div>
      <ul id="hits" role="listbox" aria-label="Pages" className="hits">
        {hits.map((h, n) => <Fragment key={h.path}>{h.section !== hits[n - 1]?.section && <li role="presentation" className="hits-label">{h.section}</li>}<li id={`hit${n}`} role="option" aria-selected={n === at} onClick={() => onGo(h.path)} onPointerMove={() => n !== at && setI(n)}><i aria-hidden><h.icon size={16} /></i><span>{h.label}</span></li></Fragment>)}
        {!hits.length && <li className="empty">No results found.</li>}
      </ul>
      <footer><kbd>↑</kbd><kbd>↓</kbd> Move <kbd>Enter</kbd> Open <kbd>Esc</kbd> Close</footer>
    </Dialog>
  )
}
