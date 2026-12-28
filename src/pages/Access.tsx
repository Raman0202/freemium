import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { ArrowLeft, Check, Eye, EyeOff, Lock, LockOpen } from 'lucide-react'
import { Button, Logo, Segmented } from '../components/index.ts'
import { MAP_VIEWBOX, STATE_PATHS } from '../data/india-map.ts'
import { nameFrom, type Level } from '../lib/account.ts'
import { binOf, quantileEdges } from '../lib/bins.ts'
import { fmt } from '../lib/format.ts'
import { useAccount, useHash } from '../lib/hooks.ts'
import { MAP_LAYERS, SECTIONS } from '../nav.ts'
import { LAYERS, valuesOf, type Layer } from './Atlas.tsx'

/** Each layer of the map: every state's shade (0-4, null without data) and the state with the most. */
const MAPS = MAP_LAYERS.map(({ id, label, icon }) => {
  const layer = id as Layer, values = valuesOf(layer)
  const rows = Object.entries(values).filter((e): e is [string, number] => e[1] != null).sort((a, b) => b[1] - a[1])
  const edges = quantileEdges(rows.map((r) => r[1]), 5)
  const shade = Object.fromEntries(rows.map(([s, v]) => [s, edges.length ? (binOf(v, edges) * 4) / edges.length : 4]))
  return { id: layer, label, icon, shade, ...LAYERS[layer], top: rows[0] }
})
/** North to south, 0 to 1: the order in which states change colour. */
const DEPTH = Object.fromEntries(Object.entries(STATE_PATHS).map(([s, d]) => [s, Number(d.match(/-?[\d.]+ (-?[\d.]+)/)![1]) / 1143]))

/** India in the layers of All India Demand Supply. Demand is open; the others open with Level 2. */
function LevelMap({ level }: { level: Level }) {
  const [id, setId] = useState<Layer>('demand')
  const touched = useRef(false)
  const pick = (l: Layer) => { touched.current = true; setId(l) }
  useEffect(() => {
    // Once, show that there is more behind the first layer. After unlocking, show it open.
    const t = setTimeout(() => (level === 2 || !touched.current) && setId('solar'), level === 2 ? 250 : 1600)
    return () => clearTimeout(t)
  }, [level])
  const map = MAPS.find((m) => m.id === id)!
  const open = level === 2 || id === 'demand'
  return (
    <section className="level-map" data-level={level} aria-label="Data in each level">
      <h2>See India’s power market. <em>Know what moves it.</em></h2>
      <svg viewBox={MAP_VIEWBOX} role="img" aria-label={`Map of India by state: ${map.name}`} data-hue={id === 'demand' ? 'free' : open ? 'open' : 'locked'}>
        {Object.entries(STATE_PATHS).map(([s, d]) => <path key={s} d={d} className={map.shade[s] == null ? 'none' : undefined} style={{ '--shade': map.shade[s] ?? 0, transitionDelay: `${DEPTH[s] * 700}ms` } as CSSProperties} />)}
      </svg>
      <div className="level-side">
        <ul>{MAPS.map((m, i) => {
          const free = m.id === 'demand', State = free ? null : level === 2 ? LockOpen : Lock
          return (
            <li key={m.id} style={{ '--i': i } as CSSProperties}>
              <button type="button" aria-pressed={m.id === id} onClick={() => pick(m.id)}>
                <m.icon size={18} aria-hidden /><span>{m.label}</span>{State && <State key={level} size={15} aria-label={level === 2 ? 'Open' : 'Premium'} />}
              </button>
            </li>
          )
        })}</ul>
        <p aria-live="polite">{open ? <>Highest {map.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}<b>{map.top[0]}, {fmt(map.top[1], map.digits)} {map.unit}</b></> : <>{map.name} of every state<b>Opens with Premium</b></>}</p>
      </div>
    </section>
  )
}

function SignIn({ unlocking }: { unlocking: boolean }) {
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
      <p>{unlocking ? 'Login first, then unlock Premium in one step.' : 'Start free with Basic. Go Premium when you need the full data.'}</p>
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
  const section = SECTIONS.find((s) => s.id === sectionId) ?? SECTIONS[0]
  const page = `#/${section.id}`, next = view && section.views.length ? `${page}/${view}` : page
  const unlocking = mode === 'unlock'
  const step = !account ? 'login' : level === 1 ? 'pay' : 'open'
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)

  useEffect(() => { document.title = `${unlocking ? 'Unlock Premium' : 'Login'} · GNAi` }, [unlocking])
  useEffect(() => { if (account && mode === 'login') location.replace(next) }, [account, mode, next]) // not on the way out, when the address is already the next page's
  useEffect(() => {
    if (first.current) first.current = false
    else main.current?.querySelector('h1')?.focus()
  }, [step])

  return (
    <div className="access">
      <LevelMap level={level} />
      <main ref={main}>
        <header><a href="#/" aria-label="GNAi home"><Logo /></a><a href={sectionId ? page : '#/'}><ArrowLeft size={16} aria-hidden />Back</a></header>
        {step === 'login' ? <SignIn unlocking={unlocking} /> : step === 'pay' ? <Unlock back={page} /> : (
          <div className="access-open">
            <i aria-hidden><LockOpen size={30} /></i>
            <h1 tabIndex={-1}>Premium is open</h1>
            <p>Every full view is yours.</p>
            <ul>{['State, plant and block-wise data', 'Search and sort every row', 'Download any table as CSV'].map((t) => <li key={t}><Check size={16} strokeWidth={2.5} aria-hidden />{t}</li>)}</ul>
            <Button variant="primary" onClick={() => location.replace(next)}>Open {section.label}</Button>
          </div>
        )}
      </main>
    </div>
  )
}
