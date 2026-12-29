import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import { SECTIONS } from '../nav.ts'
import { Button } from './controls.tsx'
import { Logo } from './Logo.tsx'
import { EnterpriseDialog } from './Overview.tsx'

/** One view on a laptop and one on a phone. */
export const DevicePair = ({ laptop, phone }: { laptop: ReactNode; phone: ReactNode }) => (
  <div className="devices platform">
    <div className="laptop"><div className="lid"><div className="screen">{laptop}</div></div><i className="base" aria-hidden /></div>
    <div className="phone"><div className="screen">{phone}</div></div>
  </div>
)

/** A section that is one page, on desktop and phone: text beside a device pair. It fits the screen, and its one link goes to the product, or for an enterprise product opens the way to sales. A point is a line of text, or a name with a line of text. */
export function SinglePage({ product, url = 'https://insights.gna.energy/', brand, wordmark, title, text, heading, points, pair }: { product: string; /** Where the product runs. GNAi until it has its own address. */ url?: string; /** Shown after the GNA logo. */ brand?: ReactNode; /** The product's own name, in place of the logo and brand. */ wordmark?: ReactNode; title: ReactNode; text: ReactNode; heading: string; points: (string | [name: string, text: string])[]; pair: ReactNode }) {
  const [asking, setAsking] = useState(false)
  const enterprise = SECTIONS.find((s) => s.enterprise && s.label === product)
  const go = <>Go to {product}<ArrowUpRight size={18} aria-hidden /></>
  const named = points.some((p) => typeof p !== 'string')
  return (
    <div className="ies">
      <div className="ies-text">
        {wordmark ?? <p className="ies-brand"><Logo company /><span>{brand}</span></p>}
        <h2>{title}</h2>
        <p>{text}</p>
        {enterprise ? <Button variant="primary" className="ies-go" aria-haspopup="dialog" onClick={() => setAsking(true)}>{go}</Button> : <a className="btn btn-primary ies-go" href={url} target="_blank" rel="noreferrer">{go}</a>}
        {enterprise && asking && <EnterpriseDialog section={enterprise} onClose={() => setAsking(false)} />}
        <section className={`ies-safe${named ? ' named-points' : ''}`} aria-labelledby="points"><h3 id="points">{heading}</h3><ul>{points.map((p) => (
          <li key={String(p)}><i aria-hidden><Check size={12} strokeWidth={3} /></i>{typeof p === 'string' ? p : <span><b>{p[0]}</b><span>{p[1]}</span></span>}</li>
        ))}</ul></section>
      </div>
      <div className="ies-pair">{pair}</div>
    </div>
  )
}
