import { Fragment, lazy, Suspense, useEffect, useState, type JSX } from 'react'
import { CalendarDays, Clock3, Bell, House, Lock, Search } from 'lucide-react'
import { Badge, Button, Dialog, DialogTools, IconButton, Logo, SourceStrip } from './components/index.ts'
import { coalPlants, prices } from './data/index.ts'
import { initialsOf } from './lib/account.ts'
import { blockAt, blockTime, fmt } from './lib/format.ts'
import { useAccount, useFullPage, useHash, useNow, usePhone } from './lib/hooks.ts'
import { aimAt, type Target } from './lib/target.ts'
import { SCREENS } from './mobile/screens.tsx'
import { PhoneShell } from './mobile/Shell.tsx'
import { ENTERPRISE, GROUPS, HOME, isPublic, PAGES_IN_ORDER, pathOf, SECTIONS, TABS } from './nav.ts'
import { Access } from './pages/Access.tsx'
import { PowerAtlas } from './pages/Atlas.tsx'
import { Bess } from './pages/Bess.tsx'
import { Billing } from './pages/Billing.tsx'
import { Epm } from './pages/Epm.tsx'
import { Ies } from './pages/Ies.tsx'
import { HomeLoader } from './pages/HomeLoader.tsx'
import { Landing } from './pages/Landing.tsx'
import { MarketMonitoring } from './pages/Market.tsx'
import { PriceForecast } from './pages/Price.tsx'
import { Vidyut, VidyutButton } from './pages/Vidyut.tsx'

const loadSearch = () => import('./components/SearchPalette.tsx')
const SearchPalette = lazy(loadSearch)

const PAGES: Record<string, () => JSX.Element> = { home: HomeLoader, atlas: PowerAtlas, price: PriceForecast, market: MarketMonitoring, bess: Bess, ies: Ies, billing: Billing, epm: Epm }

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

const sectionOf = (hash: string) => PAGES_IN_ORDER.find((s) => s.id === hash.split('/')[1]) ?? SECTIONS[0]
/** Whether the address asks for one of the section's full views. */
const hasView = (hash: string) => sectionOf(hash).views.some((v) => v.id === hash.split('/')[2])

/** Takes the place of a page that needs a login. The address after #/login is where to go next, and Back skips the locked page. */
function ToLogin({ hash }: { hash: string }) {
  useEffect(() => { location.replace(`#/login/${hash.replace(/^#\//, '')}`) }, [hash])
  return null
}

/** The bare address is the landing page, #/login and #/unlock the way in, and #/section the app. */
export function App() {
  const { account } = useAccount()
  const hash = useHash()
  const phone = usePhone()
  const fullPage = useFullPage()
  if (/^#\/(login|unlock)(\/|$)/.test(hash)) return <Access />
  const home = /^#?\/?$/.test(hash)
  const section = sectionOf(hash), { id } = section
  if (!home && !account && !isPublic(section)) return <ToLogin hash={hash} />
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
  const menu = fullPage && section.id !== 'vidyut' && section.views.length > 0 // the page fills it, see PageMenu
  const [tools, setTools] = useState<HTMLElement | null>(null)
  const Page = section.id === 'vidyut' ? VidyutPage : (phone ? SCREENS : PAGES)[section.id]

  const page = <Page />

  useEffect(() => { document.title = `${section.label} · GNAi` }, [section])
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => o ?? 'search') }
      // A plain / too, unless something is being typed or a dialog is open.
      else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]') && !(e.target as Element).closest('input, textarea, select, [contenteditable]')) { e.preventDefault(); setOpen((o) => o ?? 'search') }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  // Replaces the dialog's own history entry, so Back returns to the previous page and not to the dialog.
  const goFromDialog = (path: string, target?: Target) => { location.replace(path); setOpen(null); setTimeout(() => aimAt(target ?? null)) }

  return (
    <>
      {phone ? <PhoneShell section={section} alerts={ALERTS.length} initials={initials} onOpen={setOpen}>{page}</PhoneShell> : <div className="app">
      <header className="top">
        <a className="brand" href={account ? '#/home' : '#/'} aria-label="GNAi home"><Logo /></a>
        <nav className="sections" aria-label="Sections">{(account ? [HOME, ...TABS] : TABS).map((s) => { const Icon = account || isPublic(s) ? s.icon : Lock; return <a key={s.id} href={pathOf(s)} aria-label={s.label} aria-current={s === section ? 'page' : undefined}><Icon size={15} aria-hidden /><span>{s.label}</span><span className="short">{s.short}</span></a> })}</nav>
        <nav className="ent" aria-label={ENTERPRISE}>{SECTIONS.filter((s) => s.enterprise).map((s) => <a key={s.id} href={pathOf(s)} aria-current={s === section ? 'page' : undefined} title={`${s.label}: enterprise product, contact sales`}><i><s.icon size={14} aria-hidden /><Lock size={8} strokeWidth={3} aria-label="Locked" /></i>{s.label}</a>)}</nav>
        <IconButton className="search-open" label="Search (Ctrl K)" icon={Search} onPointerEnter={() => void loadSearch()} onClick={() => setOpen('search')} />
        <IconButton className="bell" label={`Alerts, ${ALERTS.length}`} icon={Bell} onClick={() => setOpen('alerts')}>{ALERTS.length > 0 && <em>{ALERTS.length}</em>}</IconButton>
        {account ? <button type="button" className="avatar" aria-label="Account" title="Account" onClick={() => setOpen('account')}>{initials}</button> : <a className="btn btn-primary login" href="#/login">Login</a>}
      </header>
      <div className="nav-row">{menu ? <div className="nav-bar"><div ref={setTools} className="full-tools" /></div> : <p className="nav-page"><section.icon size={15} aria-hidden />{section.label}</p>}<Clock /></div>

      <main key={section.id} className="page" aria-label={section.label}>
        <DialogTools value={menu ? tools : null}>{page}</DialogTools>
      </main>
      <SourceStrip />
      </div>}

      {open === 'search' && <Suspense fallback={null}><SearchPalette onClose={() => setOpen(null)} onGo={goFromDialog} /></Suspense>}
      {open === 'alerts' && (
        <Dialog title="Alerts" onClose={() => setOpen(null)}>
          <ul className="alerts">{ALERTS.map((a) => <li key={a.text}><button type="button" onClick={() => goFromDialog(a.path)}><span>{a.text}</span><Badge tone={a.status === 'DAM' ? 'warning' : undefined}>{a.status}</Badge></button></li>)}</ul>
        </Dialog>
      )}
      {open === 'account' && (
        <Dialog title="Account" onClose={() => setOpen(null)}>
          <div className="account"><i className="avatar" aria-hidden>{initials}</i><div><b>{account?.name ?? 'Guest'}</b><span>{account?.email ?? 'Not logged in'}</span></div><Badge tone={level === 2 ? 'success' : 'soft'}>{level === 2 ? 'Premium' : 'Basic'}</Badge></div>
          <p>{!account ? 'All India Demand Supply is open to everyone. Log in for your Home, markets, price forecast and Vidyut AI.' : level === 2 ? 'Every full view is open. Enterprise products are separate: contact sales.' : 'Every market page is open. Premium opens the full data behind them.'}</p>
          <div className="account-actions">
            {account && level === 1 && <Button variant="primary" onClick={() => goFromDialog(`#/unlock/${section.id}`)}>Unlock Premium</Button>}
            {account ? <Button onClick={() => { goFromDialog('#/atlas'); save(null) }}>Log out</Button> : <Button variant="primary" onClick={() => goFromDialog('#/login')}>Login</Button>}
          </div>
        </Dialog>
      )}
      {open === 'more' && (
        <Dialog title="All pages" onClose={() => setOpen(null)}>
          <div className="more"><button type="button" onClick={() => goFromDialog(account ? '#/home' : '#/')}><i aria-hidden><House size={20} /></i><span>Home</span></button>{GROUPS.map((g) => <Fragment key={g.name}><h3 data-group={g.name}>{g.name}</h3>{g.sections.map((s) => <button key={s.id} type="button" aria-current={s === section ? 'page' : undefined} onClick={() => goFromDialog(pathOf(s))}><i aria-hidden><s.icon size={20} /></i><span>{s.label}</span></button>)}</Fragment>)}</div>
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
