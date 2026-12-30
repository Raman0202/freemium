import { useRef } from 'react'
import { ChevronRight, Crown, LockOpen, LogOut, Mail, UserRound } from 'lucide-react'
import { initialsOf } from '../lib/account.ts'
import { useAccount } from '../lib/hooks.ts'
import { Button } from './controls.tsx'
import { SALES } from './Overview.tsx'

type Go = { /** Opens another page. */ onGo: (path: string) => void; /** Section to come back to after Premium is unlocked. */ section: string }

/** Who is signed in, their plan, and the way out. In the dropdown on desktop, and in a sheet on phones, where a guest can open it too. */
export function AccountPanel({ onGo, section }: Go) {
  const { account, level, save } = useAccount()
  if (!account) return (
    <div className="account">
      <p>All India Demand Supply is open to everyone. Log in for your Home, markets, price forecast and Vidyut AI.</p>
      <Button variant="primary" onClick={() => onGo('#/login')}>Login</Button>
    </div>
  )
  const premium = level === 2
  return (
    <div className="account">
      <header><i className="avatar" aria-hidden>{initialsOf(account.name)}</i><div><b title={account.name}>{account.name}</b><span title={account.email}>{account.email}</span></div></header>
      <section className={premium ? 'plan premium' : 'plan'} aria-label="Plan">
        <i aria-hidden>{premium ? <Crown size={17} /> : <UserRound size={17} />}</i>
        <div><b>{premium ? 'Premium' : 'Basic'}</b><span>{premium ? 'Every full view is open' : 'Every market page is open'}</span></div>
        {!premium && <Button variant="primary" icon={LockOpen} onClick={() => onGo(`#/unlock/${section}`)}>Unlock Premium</Button>}
      </section>
      <a href={`mailto:${SALES}`}><Mail size={16} aria-hidden /><span>Contact sales<small>For enterprise products</small></span><ChevronRight size={15} aria-hidden /></a>
      <button type="button" className="out" onClick={() => { onGo('#/atlas'); save(null) }}><LogOut size={16} aria-hidden />Log out</button>
    </div>
  )
}

/** The initials in the top bar, with the panel as a dropdown under them. */
export function AccountMenu({ section }: Pick<Go, 'section'>) {
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const { account } = useAccount()
  const place = () => {
    const r = btn.current!.getBoundingClientRect(), s = pop.current!.style
    s.top = `${r.bottom + 10}px`
    s.right = `${document.documentElement.clientWidth - r.right}px`
  }
  if (!account) return null
  return (
    <>
      <button ref={btn} type="button" className="avatar" aria-label="Account" title="Account" popoverTarget="account-menu" aria-haspopup="dialog">{initialsOf(account.name)}</button>
      <div ref={pop} id="account-menu" popover="auto" className="account-pop" role="dialog" aria-label="Account" onBeforeToggle={place}><AccountPanel section={section} onGo={(path) => { location.hash = path }} /></div>
    </>
  )
}
