import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, ArrowUp, BatteryFull, Bell, Ellipsis, IndianRupee, Info, Mail, MapPinned, Megaphone, Menu, Network, ReceiptIndianRupee, Signal, Wifi, Zap } from 'lucide-react'
import { Button, DataCard, Dialog, IconButton, IndiaMap, Logo, RegionDemand, type DataCardProps, type DataRow } from '../components/index.ts'
import * as d from '../data/index.ts'
import { avg, blockTime, fmt, sum } from '../lib/format.ts'
import { useAccount, useBlock, useMedia } from '../lib/hooks.ts'
import { pathOf, SECTIONS, TABS } from '../nav.ts'
import { PowerChart } from './AllIndia.tsx'
import { DAY, MAP_REGIONS } from './Atlas.tsx'
import { BessPair } from './Bess.tsx'
import { BillingPair } from './Billing.tsx'
import { EpmPair } from './Epm.tsx'
import { IesPair } from './Ies.tsx'
import { RegionFlows } from './Market.tsx'
import { PriceChart } from './Price.tsx'
import { VidyutPreview } from './Vidyut.tsx'

type Screen = 'price' | 'demand' | 'vidyut'
type Preview = Screen | 'billing' | 'ies'
const PREVIEWS = [['price', 'DAM Price', IndianRupee], ['demand', 'Demand', MapPinned], ['billing', 'Billing', ReceiptIndianRupee], ['ies', 'IES', Network], ['vidyut', 'Vidyut AI', Zap]] as const
const [DAM, RTM] = (['DAM', 'RTM'] as const).map((m) => d.prices[m].map((r) => r.forecast))
/** What the app shows on each screen: its section, main panel and key figures. */
function useScreen(id: Screen) {
  const block = useBlock(), now = DAY[block]
  if (id === 'vidyut') return { section: 'vidyut', title: 'Vidyut AI', view: <VidyutPreview />, kpis: [] }
  return id === 'price'
    ? { section: 'price', title: 'DAM Price Forecast', view: <PriceChart market="DAM" rows={d.prices.DAM} />, kpis: [['Average DAM', fmt(avg(DAM), 2), '₹/kWh'], ['Maximum DAM', fmt(Math.max(...DAM), 2), '₹/kWh'], ['Average RTM', fmt(avg(RTM), 2), '₹/kWh']] }
    : { section: 'atlas', title: 'State-wise Demand', view: <IndiaMap values={now.states} name="Demand" unit="MW" />, kpis: [['Demand', fmt(now.demand), 'MW'], ['Generation', fmt(now.totalGeneration), 'MW'], ['Grid frequency', fmt(d.frequencyCurve[block], 2), 'Hz']] }
}
const Figures = ({ items }: { items: string[][] }) => <dl>{items.map(([label, value, unit]) => <div key={label}><dt>{label}</dt><dd>{value} <small>{unit}</small></dd></div>)}</dl>

function Laptop({ screen }: { screen: Screen }) {
  const { section, title, view, kpis } = useScreen(screen)
  const block = useBlock()
  return (
    <section className="laptop" aria-label="Desktop view">
      <div className="lid">
        <div className="screen">
          <header><Logo /><nav aria-label="Sections">{TABS.map((s) => <a key={s.id} href={pathOf(s)} data-on={s.id === section || undefined}><s.icon aria-hidden />{s.short}</a>)}</nav><span>Block {block + 1}</span></header>
          {kpis.length > 0 && <Figures items={kpis} />}
          <section><h2>{title}</h2>{view}</section>
        </div>
      </div>
      <i className="base" aria-hidden />
    </section>
  )
}

function Phone({ screen }: { screen: Screen }) {
  const { section, title, view, kpis } = useScreen(screen)
  return (
    <section className="phone" aria-label="Mobile view">
      <div className="screen">
        <p className="status" aria-hidden><b>{blockTime(useBlock())}</b><i /><span><Signal /><Wifi /><BatteryFull /></span></p>
        <header><Logo /><Bell aria-hidden /></header>
        {kpis.length > 0 && <Figures items={kpis.slice(0, 2)} />}
        <section><h2>{title}</h2>{view}</section>
        <nav aria-label="Sections, mobile">{SECTIONS.slice(0, 4).map((s) => <a key={s.id} href={pathOf(s)} data-on={s.id === section || undefined}><s.icon aria-hidden />{s.short}</a>)}<span><Ellipsis aria-hidden />More</span></nav>
      </div>
    </section>
  )
}

/** Headline beside the app on a laptop and a phone. The toggle picks what they show; price and demand appear side by side. */
function Hero({ onStart }: { onStart: () => void }) {
  const [screen, setScreen] = useState<Preview>('price')
  const alone = useMedia('(max-width: 767px)') // the laptop is hidden, so the phone follows the toggle
  return (
    <div className="hero-main">
      <div className="hero-text">
        <h1>Indian Power <span>Market Intelligence Suite</span></h1>
        <p>Demand supply position, price forecast, market volumes and BESS, with bill verification, IES data sharing and Vidyut AI, all in one suite.</p>
        <div className="hero-actions">
          <Button variant="primary" onClick={onStart}>Let’s explore<ArrowRight size={18} aria-hidden /></Button>
          <a className="btn btn-outline" href="#/atlas">Open GNAi</a>
        </div>
        <div className="hero-preview">
          <span id="hero-preview">Preview</span>
          <div className="hero-switch" role="group" aria-labelledby="hero-preview">
            {PREVIEWS.map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={id === screen} onClick={() => setScreen(id)}><Icon size={16} aria-hidden />{label}</button>)}
          </div>
        </div>
      </div>
      {screen === 'billing' ? <BillingPair /> : screen === 'ies' ? <IesPair /> : (
        <div className="devices">
          <Laptop screen={screen} />
          <Phone screen={alone || screen === 'vidyut' ? screen : screen === 'price' ? 'demand' : 'price'} />
        </div>
      )}
    </div>
  )
}

/** One panel per section, in the order of SECTIONS: what it shows, and its headline figures beside the view. */
type Step = { title: string; text: string; view: ReactNode; data?: DataCardProps }
const rounded = (v: number) => Math.round(v * 100) / 100
const SOLD = d.REGIONS.map((r): DataRow => [d.REGION_NAME[r], sum(d.regionFlows.filter((f) => f.from === r).map((f) => f.value))]).sort((a, b) => b[1] - a[1])
const VIA_EXCHANGE = sum(d.regionFlows.filter((f) => f.to === 'Exchange').map((f) => f.value))
const EXCESS = (['Generator', 'DISCOM', 'DSM', 'SLDC'] as const).map((t): DataRow => [`${t} bills`, rounded(sum(d.bills.filter((b) => b.type === t).map((b) => b.excess ?? 0)))])
const MISMATCHED = d.bills.filter((b) => b.status === 'Mismatch').length
const SOURCES = [['Coal and lignite', 'thermal'], ['Solar', 'solar'], ['Hydro', 'hydro'], ['Wind', 'wind'], ['Nuclear', 'nuclear'], ['Gas', 'gas']] as const

function useSteps(): Step[] {
  const block = useBlock(), now = DAY[block]
  return [
    { title: 'State-wise Demand', text: 'State-wise demand in MW for the current time block, with the total for each region.', view: <RegionDemand values={now.states} total={now.demand} regions={MAP_REGIONS} /> },
    { title: 'Demand Supply Position', text: 'All India demand, generation and grid frequency for 96 time blocks, with the CERC frequency band of 49.90–50.05 Hz.', view: <PowerChart />,
      data: { name: 'All India generation', value: fmt(now.totalGeneration), unit: 'MW', note: `Block ${block + 1}, demand ${fmt(now.demand)} MW`, rows: SOURCES.map(([label, key]): DataRow => [label, now.generation[key]]).sort((a, b) => b[1] - a[1]) } },
    { title: 'DAM Price Forecast', text: `Block-wise day-ahead market price forecast in ₹/kWh, with forecast range, previous day MCP and the price cap of ₹${d.PRICE_CAP}/kWh.`, view: <PriceChart market="DAM" rows={d.prices.DAM} />,
      data: { name: 'Average DAM price', value: `₹${fmt(avg(DAM), 2)}`, unit: '/kWh', note: `Bars run up to the price cap of ₹${d.PRICE_CAP}`, digits: 2, full: d.PRICE_CAP, rows: [['DAM highest', Math.max(...DAM)], ['DAM lowest', Math.min(...DAM)], ['RTM average', avg(RTM)], ['RTM highest', Math.max(...RTM)], ['RTM lowest', Math.min(...RTM)]] } },
    { title: 'Region to Region', text: 'Energy sold in MU by seller region and buyer region, including power exchange volume.', view: <RegionFlows />,
      data: { name: 'Energy sold', value: fmt(sum(SOLD.map((r) => r[1]))), unit: 'MU', note: `${fmt(VIA_EXCHANGE, 1)} MU through power exchanges`, rows: SOLD } },
    // The BESS, IES and EPM figures are the ones in their screenshots.
    { title: 'BESS Sizing and Returns', text: 'Battery size with the highest NPV, with IRR, payback, LCOS and yearly operations for each project.', view: <BessPair />,
      data: { name: 'Highest project NPV', value: '₹38.51', unit: 'Cr', note: '240 MWh, 60 MW with 11.9% IRR', digits: 2, rows: [['Arbitrage, 240 MWh', 38.51], ['Arbitrage, 80 MWh', 12.84], ['Capacity, 40 MWh', 10.34], ['Solar, 40 MWh', 0.44]] } },
    { title: 'Bill Verification', text: 'Generator, DSM, DISCOM and SLDC bills checked against energy accounts, meter data and tariff orders to find any excess billed.', view: <BillingPair />,
      data: { name: 'Excess billed', value: `₹${fmt(sum(EXCESS.map((r) => r[1])), 1)}`, unit: 'lakh', note: `Found in ${MISMATCHED} of ${d.bills.length} bills`, digits: 1, rows: EXCESS } },
    { title: 'IES Data Access', text: 'Power market datasets shared between data providers and data consumers on the India Energy Stack.', view: <IesPair />,
      data: { name: 'Data products', value: '25', note: '3 public and 22 private', rows: [['Approved grants', 21], ['Access requests', 12], ['Live on network', 3]] } },
    { title: 'Portfolio on One Screen', text: 'Demand supply position, generation, outages, procurement cost and DSM for the current time block.', view: <EpmPair />,
      data: { name: 'Demand now', value: '4,098', unit: 'MW', note: '5.4% above previous day', rows: [['Declared capacity', 6194], ['Peak demand', 5146], ['Scheduled', 4769], ['Average demand', 4189], ['Minimum demand', 3601]] } },
    { title: 'Ask Vidyut AI', text: 'Ask questions on power markets, banking, landed cost and regulations in plain language.', view: <VidyutPreview /> },
  ]
}

const SITE = 'https://gna.energy'
/** Same links as the footer of gna.energy. */
const COMPANY_LINKS: [label: ReactNode, href: string][] = [
  ['GNA Energy OTC Platform', 'https://otc.gna.energy/'], [<>GN<em>Ai</em></>, 'https://insights.gna.energy/'], ['Why GNA Energy', `${SITE}/`], ['Careers', `${SITE}/careers`], ['Insights', `${SITE}/insights`],
  ['Use Case', `${SITE}/cases`], ['Contact Us', `${SITE}/contact`], ['Knowledge Hub', `${SITE}/knowledge_hub`], ['GNA Business Rule', 'https://gna-general-files.s3.ap-south-1.amazonaws.com/Website+Assets+PDF/GNA-business-rules.pdf'], ['Virtual Power Purchase Agreement (VPPA)', `${SITE}/cases/virtual_power_purchase_agreement_vppa_in_india`],
]
const away = { target: '_blank', rel: 'noreferrer' }

function CompanyFooter() {
  const top = () => document.querySelector('.land')?.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <footer className="land-end">
      <div className="end-main">
        <div className="end-about">
          <div className="end-brand"><a href={SITE} {...away} aria-label="GNA Energy"><Logo company /></a><p>Regulated by the <span>Central Electricity Regulatory Commission (CERC)</span></p></div>
          <p>GNA Energy is a digital OTC Platform that brings together potential buyers and sellers of electricity. The Central Electricity Regulatory Commission (CERC) has granted us registration to establish and operate an OTC Platform for the Indian Power Market.</p>
          <a className="end-hiring" href={`${SITE}/careers`} {...away}><Megaphone size={28} strokeWidth={1.5} aria-hidden /><span><small>Want to join us?</small>We are hiring</span></a>
        </div>
        <nav aria-label="GNA Energy"><ul>{COMPANY_LINKS.map(([label, href]) => <li key={href}><a href={href} {...away}>{label}</a></li>)}</ul></nav>
      </div>
      <div className="end-base">
        <p>© {new Date().getFullYear()} GNA Energy Private Limited. All Rights Reserved.<small>Figures on this page are sample data.</small></p>
        <a href="https://www.linkedin.com/company/gna-energy/" {...away} aria-label="GNA Energy on LinkedIn"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M3 9h4v12H3zM5 3a2.2 2.2 0 1 1 0 4.4A2.2 2.2 0 0 1 5 3zM9.5 9h3.8v1.7c.6-1 1.9-2 3.9-2 3.7 0 4.8 2.3 4.8 5.7V21h-4v-5.900c0-1.600-.3-3-2.100-3s-2.400 1.400-2.400 3V21h-4z" /></svg></a>
        <a href="mailto:info@gna.energy" aria-label="Email GNA Energy"><Mail size={18} aria-hidden /></a>
        <button type="button" aria-label="Back to top" onClick={top}><ArrowUp size={20} aria-hidden /></button>
      </div>
    </footer>
  )
}

export function Landing() {
  const steps = useSteps()
  const { account } = useAccount()
  const refs = useRef<(HTMLElement | null)[]>([])
  const [active, setActive] = useState(0)
  const [menu, setMenu] = useState(false)
  const picked = useRef<number | null>(null) // scrolls once the menu has closed
  useEffect(() => { document.title = 'GNAi: Indian Power Market Intelligence Suite' }, [])
  useEffect(() => {
    // The step crossing the middle of the screen is the active one.
    const seen = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(refs.current.indexOf(e.target as HTMLElement))), { rootMargin: '-50% 0px -50% 0px' })
    refs.current.forEach((el) => el && seen.observe(el))
    return () => seen.disconnect()
  }, [])
  const go = (i: number) => refs.current[i]?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <div className="land">
      <header className="land-top">
        <Logo /><span className="sr">GNAi</span>
        <nav aria-label="Main"><a href="#/" aria-current="page">Home</a>{SECTIONS.map((s, i) => <button key={s.id} type="button" onClick={() => go(i)}>{s.label}</button>)}</nav>
        {account ? <a className="btn btn-primary" href="#/atlas">Open GNAi</a> : <a className="btn btn-primary" href="#/login">Login</a>}
        <IconButton className="land-menu" label="Menu" icon={Menu} aria-haspopup="dialog" onClick={() => setMenu(true)} />
      </header>
      <div className="land-hero"><Hero onStart={() => go(0)} /></div>
      {menu && (
        <Dialog title="Menu" onClose={() => { setMenu(false); if (picked.current !== null) go(picked.current); picked.current = null }}>
          <div className="more">{SECTIONS.map((s, i) => <button key={s.id} type="button" onClick={() => { picked.current = i; history.back() }}><i aria-hidden><s.icon size={20} /></i><span>{s.label}</span></button>)}</div>
        </Dialog>
      )}

      <main className="journey">
        <nav aria-label="Journey">
          <ol style={{ '--at': active } as CSSProperties}>{SECTIONS.map((s, i) => <li key={s.id} data-done={i < active || undefined}><button type="button" aria-current={i === active ? 'step' : undefined} onClick={() => go(i)}><i aria-hidden><s.icon size={18} /></i><span>{s.label}<small>{steps[i].title}</small></span></button></li>)}</ol>
        </nav>
        <div>
          {steps.map((step, i) => {
            const s = SECTIONS[i]
            return (
              <section key={s.id} ref={(el) => { refs.current[i] = el }} className="step" aria-labelledby={`step-${s.id}`}>
                <header>
                  <p className="step-name"><i aria-hidden><s.icon size={16} /></i>{s.label}</p>
                  <h2 id={`step-${s.id}`}>{step.title}</h2>
                  <p>{step.text}</p>
                </header>
                <div className="step-body">
                  {step.data && <DataCard {...step.data} />}
                  <div className="step-view">{step.view}</div>
                </div>
                <footer>
                  {s.id !== 'vidyut' && <p><Info size={16} aria-hidden />Preview with sample data</p>}
                  <a className="btn btn-primary" href={pathOf(s)}>Open {s.label}<ArrowRight size={18} aria-hidden /></a>
                </footer>
              </section>
            )
          })}
        </div>
      </main>

      <CompanyFooter />
    </div>
  )
}
