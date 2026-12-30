import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { ArrowLeft, Check, Eye, EyeOff, LockOpen } from 'lucide-react'
import { Button, Logo, Segmented, SourceStrip } from '../components/index.ts'
import { MAP_VIEWBOX, STATE_PATHS } from '../data/india-map.ts'
import { nameFrom, type Level } from '../lib/account.ts'
import { binOf, quantileEdges } from '../lib/bins.ts'
import { useAccount, useHash } from '../lib/hooks.ts'
import { HOME, isPublic, PAGES_IN_ORDER, SECTIONS } from '../nav.ts'
import { valuesOf } from './Atlas.tsx'
import { loadHome } from './HomeLoader.tsx'

/** Solar generation: every state's shade, 0 to 4. States without data have none. */
const SHADE = (() => {
  const rows = Object.entries(valuesOf('solar')).filter((e): e is [string, number] => e[1] != null)
  const edges = quantileEdges(rows.map((r) => r[1]), 5)
  return Object.fromEntries(rows.map(([s, v]) => [s, edges.length ? (binOf(v, edges) * 4) / edges.length : 4]))
})()
/** North to south, 0 to 1: the order in which states change colour. */
const DEPTH = Object.fromEntries(Object.entries(STATE_PATHS).map(([s, d]) => [s, Number(d.match(/-?[\d.]+ (-?[\d.]+)/)![1]) / 1143]))

/** The headline and India by solar generation, on either side of the form. The map brightens when Level 2 opens. */
const LevelMap = ({ level }: { level: Level }) => (
  <section className="level-map" data-level={level} aria-label="About GNAi">
    <div>
      <h2>See India’s power market. <em>Know what moves it.</em></h2>
      <p>Demand, supply and exchange prices across India, in one place.</p>
    </div>
    <svg viewBox={MAP_VIEWBOX} role="img" aria-label="Map of India by state: solar generation">
      {Object.entries(STATE_PATHS).map(([s, d]) => <path key={s} d={d} className={SHADE[s] == null ? 'none' : undefined} style={{ '--shade': SHADE[s] ?? 0, transitionDelay: `${DEPTH[s] * 700}ms` } as CSSProperties} />)}
    </svg>
  </section>
)

function SignIn({ unlocking, wanted }: { unlocking: boolean; wanted?: string }) {
  const { save } = useAccount()
  const [mode, setMode] = useState<'login' | 'create'>('login')
  const [shown, setShown] = useState(false)
  const create = mode === 'create'
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    // Stand-in until there is a sign-in service: the password is not read, sent or saved.
    const form = new FormData(e.currentTarget), email = String(form.get('email')).trim()
    save({ name: String(form.get('name') ?? '').trim() || nameFrom(email), email, level: 1 })
  }
  return (
    <form onSubmit={submit}>
      <h1 tabIndex={-1}>{create ? 'Create your account' : unlocking ? 'Login to unlock Premium' : 'Login to GNAi'}</h1>
      <p>{unlocking ? 'Login first, then unlock Premium in one step.' : wanted ? `${wanted} opens right after you log in. Basic is free.` : 'Start free with Basic. Go Premium when you need the full data.'}</p>
      <Segmented label="Login or create account" value={mode} onChange={setMode} options={[{ value: 'login', label: 'Login' }, { value: 'create', label: 'Create account' }]} />
      {create && <label>Full name<input name="name" autoComplete="name" required maxLength={80} pattern=".*\S.*" /></label>}
      <label>Work email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <div className="field">
        <label htmlFor="password">Password</label>{!create && <a href="mailto:info@gna.energy?subject=Reset%20my%20GNAi%20password">Forgot password?</a>}
        <input id="password" type={shown ? 'text' : 'password'} autoComplete={create ? 'new-password' : 'current-password'} required minLength={8} aria-describedby={create ? 'password-rule' : undefined} />
        <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button>
        {create && <small id="password-rule">At least 8 characters</small>}
      </div>
      <Button type="submit" variant="primary">{create ? 'Create account' : 'Login'}</Button>
      <p className="access-note">Preview: sign-in is not connected yet. Passwords are not checked, sent or saved, so do not enter a real one.</p>
    </form>
  )
}

/** What Level 2 adds in each section, then the payment. */
function Unlock({ back }: { back: string }) {
  const { account, save } = useAccount()
  return (
    <div>
      <h1 tabIndex={-1}>Unlock Premium</h1>
      <p>You have the power market at a glance. Premium opens the full data behind it.</p>
      <ul className="access-adds">{SECTIONS.filter((s) => s.deeper).map((s) => <li key={s.id}><i aria-hidden><s.icon size={18} /></i><span><b>{s.label}</b>{s.deeper!.join('. ')}</span></li>)}</ul>
      <p><b>EPM, Billing Desk and IES</b> are not included in Premium. For these, <a href="mailto:info@gna.energy?subject=GNAi%20enterprise%20enquiry">contact Sales</a>.</p>
      {/* Stand-in until there is a payment service: this must become a confirmed payment, checked on the server. */}
      <Button variant="primary" icon={LockOpen} onClick={() => save({ ...account!, level: 2 })}>Pay and unlock Premium</Button>
      <a className="access-later" href={back}>Stay on Basic</a>
      <p className="access-note">Preview: payment is not connected yet. Premium opens without a charge.</p>
    </div>
  )
}

/** Login at #/login and the step up to Level 2 at #/unlock. What follows is where to go next, such as #/unlock/price/dam. */
export function Access() {
  const [, mode, sectionId, view] = useHash().split('/')
  const { account, level } = useAccount()
  const section = PAGES_IN_ORDER.find((s) => s.id === sectionId) ?? HOME
  const page = `#/${section.id}`, next = view && section.views.length ? `${page}/${view}` : page
  const unlocking = mode === 'unlock'
  /** The page that asked for this login, to say so. */
  const wanted = !unlocking && sectionId && section !== HOME ? section.label : undefined
  const step = !account ? 'login' : level === 1 ? 'pay' : 'open'
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)

  useEffect(() => { void loadHome() }, [])
  useEffect(() => { document.title = `${unlocking ? 'Unlock Premium' : 'Login'} · GNAi` }, [unlocking])
  useEffect(() => { if (account && mode === 'login') location.replace(next) }, [account, mode, next]) // not on the way out, when the address is already the next page's
  useEffect(() => {
    if (first.current) first.current = false
    else main.current?.querySelector('h1')?.focus()
  }, [step])

  return (
    <div className="access">
      <header><a href="#/" aria-label="GNAi home"><Logo /></a><a href={!sectionId ? '#/' : account || isPublic(section) ? page : '#/atlas'}><ArrowLeft size={16} aria-hidden />Back</a></header>
      <main ref={main}>
        {step === 'login' ? <SignIn unlocking={unlocking} wanted={wanted} /> : step === 'pay' ? <Unlock back={page} /> : (
          <div className="access-open">
            <i aria-hidden><LockOpen size={30} /></i>
            <h1 tabIndex={-1}>Premium is open</h1>
            <p>Every full view is yours.</p>
            <ul>{['State, plant and block-wise data', 'Search and sort every row'].map((t) => <li key={t}><Check size={16} strokeWidth={2.5} aria-hidden />{t}</li>)}</ul>
            <Button variant="primary" onClick={() => location.replace(next)}>Open {section.label}</Button>
          </div>
        )}
      </main>
      <LevelMap level={level} />
      <SourceStrip />
    </div>
  )
}
