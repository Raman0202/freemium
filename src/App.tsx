import { Fragment, useEffect, useState, type JSX, type KeyboardEvent } from 'react'
import { Clock3, Bell, Search } from 'lucide-react'
import { Badge, Dialog, IconButton, Logo, Segmented } from './components/index.ts'
import { coalPlants, prices } from './data/index.ts'
import { blockAt, blockTime, fmt } from './lib/format.ts'
import { useHash, useNow, usePhone, usePlan } from './lib/hooks.ts'
import { SCREENS } from './mobile/screens.tsx'
import { PhoneShell } from './mobile/Shell.tsx'
import { pathOf, SECTIONS, TABS } from './nav.ts'
import { AllIndia } from './pages/AllIndia.tsx'
import { PowerAtlas } from './pages/Atlas.tsx'
import { Bess } from './pages/Bess.tsx'
import { Billing } from './pages/Billing.tsx'
import { Ies } from './pages/Ies.tsx'
import { Landing } from './pages/Landing.tsx'
import { MarketMonitoring } from './pages/Market.tsx'
import { PriceForecast } from './pages/Price.tsx'
import { Vidyut, VidyutButton } from './pages/Vidyut.tsx'

const PAGES: Record<string, () => JSX.Element> = { atlas: PowerAtlas, 'all-india': AllIndia, price: PriceForecast, market: MarketMonitoring, bess: Bess, ies: Ies, billing: Billing }

const peakPrice = Math.max(...prices.DAM.map((p) => p.forecast))
const ALERTS = [
  ...(peakPrice >= 8 ? [{ text: `Maximum DAM price forecast: ₹${fmt(peakPrice, 2)}/kWh`, status: 'DAM', path: '#/price/dam' }] : []),
  ...coalPlants.filter((p) => p.status === 'Critical').map((p) => ({ text: `${p.plant}: ${fmt(p.days, 1)} days of coal stock`, status: 'Critical', path: '#/all-india/coal' })),
]
// Placeholder until sign-in exists: fill from the session.
const ACCOUNT = { initials: 'AD', name: 'Admin' }
/** The same page on desktop and phone. */
const VidyutPage = () => <Vidyut account={ACCOUNT} />
const DESTINATIONS = SECTIONS.flatMap((s) => s.views.map((v) => ({ section: s.label, ...v, path: pathOf(s, v) })))

/** The bare address is the landing page; #/section is the app. */
export const App = () => (/^#?\/?$/.test(useHash()) ? <><Landing /><VidyutButton /></> : <Shell />)

function Shell() {
  const hash = useHash()
  const phone = usePhone()
  const [plan, setPlan] = usePlan()
  const [open, setOpen] = useState<'search' | 'alerts' | 'more' | 'account' | null>(null)
  const section = SECTIONS.find((s) => s.id === hash.split('/')[1]) ?? SECTIONS[0]
  const Page = section.id === 'vidyut' ? VidyutPage : (phone ? SCREENS : PAGES)[section.id]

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
      {phone ? <PhoneShell section={section} alerts={ALERTS.length} initials={ACCOUNT.initials} onOpen={setOpen}><Page /></PhoneShell> : <div className="app">
      <header className="top">
        <a className="brand" href="#/" aria-label="GNAi home"><Logo /></a>
        <button type="button" className="search-open" onClick={() => setOpen('search')}><Search size={18} aria-hidden /><span>Search demand, price forecast, traders, grants…</span><kbd>Ctrl K</kbd></button>
        <IconButton className="bell" label={`Alerts, ${ALERTS.length}`} icon={Bell} onClick={() => setOpen('alerts')}>{ALERTS.length > 0 && <em>{ALERTS.length}</em>}</IconButton>
        <button type="button" className="avatar" aria-label="Account" title="Account" onClick={() => setOpen('account')}>{ACCOUNT.initials}</button>
      </header>
      <div className="nav-row"><Segmented variant="bar" label="Sections" value={section.id} onChange={goSection} options={TABS.map((s, i) => ({ value: s.id, label: s.label, icon: s.icon, group: s.group === TABS[i - 1]?.group ? undefined : s.group }))} /><Clock /></div>

      <main key={section.id} className="page" aria-label={section.label}>
        <Page />
      </main>
      </div>}
      {section.id !== 'vidyut' && <VidyutButton />}

      {open === 'search' && <SearchPalette onClose={() => setOpen(null)} onGo={goFromDialog} />}
      {open === 'alerts' && (
        <Dialog title="Alerts" onClose={() => setOpen(null)}>
          <ul className="alerts">{ALERTS.map((a) => <li key={a.text}><button type="button" onClick={() => goFromDialog(a.path)}><span>{a.text}</span><Badge tone={a.status === 'DAM' ? 'warning' : undefined}>{a.status}</Badge></button></li>)}</ul>
        </Dialog>
      )}
      {open === 'account' && (
        <Dialog title="Account" onClose={() => setOpen(null)}>
          <div className="account"><i className="avatar" aria-hidden>{ACCOUNT.initials}</i><b>{ACCOUNT.name}</b><Segmented label="Plan" value={plan} onChange={setPlan} options={[{ value: 'free', label: 'Free' }, { value: 'paid', label: 'Paid' }]} /></div>
          <dl className="tiles"><div><dt>Email</dt><dd>Not provided</dd></div><div><dt>Sign-in</dt><dd>Not connected</dd></div></dl>
        </Dialog>
      )}
      {open === 'more' && (
        <Dialog title="All pages" onClose={() => setOpen(null)}>
          {SECTIONS.map((s) => (
            <section key={s.id} className="more"><h3>{s.label}</h3><div>
              {s.views.map((v) => <button key={v.id} type="button" onClick={() => goFromDialog(pathOf(s, v))}><i aria-hidden><v.icon size={20} /></i><span>{v.label}</span></button>)}
            </div></section>
          ))}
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
      <div><dt><Clock3 size={15} strokeWidth={2} aria-hidden /><span className="sr">Current time</span></dt><dd>{new Date(now).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' })} <small>IST</small></dd></div>
      <div className="clock-block" style={{ backgroundSize: `${((now % 900_000) / 900_000) * 100}% 2px` }}><dt>Block {block + 1}</dt><dd>{blockTime(block)}–{blockTime(block + 1)}</dd></div>
    </dl>
  )
}

function SearchPalette({ onClose, onGo }: { onClose: () => void; onGo: (path: string) => void }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const [scope, setScope] = useState('All')
  const hits = DESTINATIONS.filter((x) => (scope === 'All' || x.section === scope) && `${x.section} ${x.label}`.toLowerCase().includes(q.trim().toLowerCase()))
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
