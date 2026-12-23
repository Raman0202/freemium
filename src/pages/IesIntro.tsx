import { useState, type ReactNode } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import desktopShot from '../assets/ies-desktop.webp'
import phoneShot from '../assets/ies-phone.webp'
import { Button, Dialog, Logo } from '../components/index.ts'

const SECURITY = ['Ed25519 message signing', 'Encryption at rest', 'Rate limiting', 'Duplicate request protection', 'Deny-by-default policy checks', 'Weekly IES schema updates']

const SHOTS = {
  laptop: { title: 'Publisher Platform on desktop', node: <img src={desktopShot} width={1918} height={938} alt="Dashboard of the GNA BPP Publisher Platform: data products, top requested data products, requests by status, access by user type and data freshness" /> },
  phone: { title: 'Consumer Platform on mobile', node: <img src={phoneShot} width={395} height={855} alt="Menu of the GNA BAP Consumer Platform on a phone, with core, operations and compliance pages" /> },
}
type Views = Record<'laptop' | 'phone', { title: string; node: ReactNode }>
/** One view on a laptop and one on a phone. Each opens in full size. */
export function DevicePair({ views }: { views: Views }) {
  const [open, setOpen] = useState<keyof Views | null>(null)
  return (
    <div className="devices platform">
      <button type="button" className="laptop" aria-label={`Enlarge: ${views.laptop.title}`} onClick={() => setOpen('laptop')}><span className="lid"><span className="screen">{views.laptop.node}</span></span><i className="base" aria-hidden /></button>
      <button type="button" className="phone" aria-label={`Enlarge: ${views.phone.title}`} onClick={() => setOpen('phone')}><span className="screen">{views.phone.node}</span></button>
      {open && <Dialog large wide title={views[open].title} onClose={() => setOpen(null)}><div className="shot">{views[open].node}</div></Dialog>}
    </div>
  )
}

export const IesPair = () => <DevicePair views={SHOTS} />

/** First page of the IES section, on desktop and phone. It fits the screen, so it never scrolls. */
export function IesIntro({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="ies">
      <div className="ies-text">
        <p className="ies-brand"><Logo company /><span><b>India Energy Stack</b> participant</span></p>
        <h2>One Platform for <em>Sharing</em> Power Market <em>Datasets</em>.</h2>
        <p>Built on the <b>India Energy Stack</b> (IES), India’s digital infrastructure for the Power Market.</p>
        <div className="ies-actions"><Button variant="primary" icon={ArrowRight} onClick={onOpen}>Go to IES platform</Button><Button onClick={() => { location.hash = '#/ies/catalog' }}>Open Dataset Catalog</Button></div>
        <section className="ies-safe" aria-labelledby="ies-safe"><h3 id="ies-safe">Security and compliance</h3><ul>{SECURITY.map((t) => <li key={t}><i aria-hidden><Check size={12} strokeWidth={3} /></i>{t}</li>)}</ul></section>
      </div>
      <div className="ies-pair"><IesPair /></div>
    </div>
  )
}
