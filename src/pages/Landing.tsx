import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Activity, ArrowRight, ArrowUp, BatteryFull, Bell, Ellipsis, IndianRupee, Mail, MapPinned, Megaphone, Menu, Network, Pause, Play, ReceiptIndianRupee, Signal, Wifi, Zap, Lock, type LucideIcon } from 'lucide-react'
import { Breakdown, Button, Dialog, Facts, IconButton, IndiaMap, Logo, RegionDemand, type Part } from '../components/index.ts'
import * as d from '../data/index.ts'
import { flow } from '../data/market.ts'
import { avg, blockTime, fmt } from '../lib/format.ts'
import { useAccount, useBlock, useMedia } from '../lib/hooks.ts'
import { ENTERPRISE, GROUPS, isPublic, pathOf, SECTIONS, TABS } from '../nav.ts'
import { PowerDay } from './Supply.tsx'
import { DAY, MAP_REGIONS, SOURCES } from './Atlas.tsx'
import { BillingPair } from './Billing.tsx'
import { IesPair } from './Ies.tsx'
import { crossing, FLOW_FACTS, FlowPanel } from './Market.tsx'
import { MARKET_COLOR, PriceChart } from './Price.tsx'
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
        <nav aria-label="Sections, mobile">{SECTIONS.slice(0, 3).map((s) => <a key={s.id} href={pathOf(s)} data-on={s.id === section || undefined}><s.icon aria-hidden />{s.short}</a>)}<span><Ellipsis aria-hidden />More</span></nav>
      </div>
    </section>
  )
}

/** Headline beside the app on a laptop and a phone. The toggle picks what they show; price and demand appear side by side. */
function Hero({ onStart }: { onStart: () => void }) {
  const { account } = useAccount()
  const [screen, setScreen] = useState<Preview>('price')
  const alone = useMedia('(max-width: 767px)') // the laptop is hidden, so the phone follows the toggle
  return (
    <div className="hero-main">
      <div className="hero-text">
        <h1>Indian Power <span>Market Intelligence Suite</span></h1>
        <p className="hero-lead">Powered by <span>Vidyut AI</span> and Advanced BI Analytics</p>
        <p>Track demand and supply, forecast DAM and RTM prices, monitor market volumes, size BESS projects and verify power bills, all in one suite.</p>
        <div className="hero-actions">
          <Button variant="primary" onClick={onStart}>Explore analytics<ArrowRight size={18} aria-hidden /></Button>
          <a className="btn btn-outline" href={account ? '#/home' : '#/atlas'}>Open GNAi</a>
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

/** Groups with a place of their own on this page. The enterprise products are in the chain, with the last group. */
const PLACES = GROUPS.filter((g) => g.name !== ENTERPRISE)
/** The last group's products are introduced by small cards in a moving chain. Price Forecast is the exception: it has a panel, beside the market's. */
const PAIRS = PLACES.slice(0, -1).map((g) => (g.name === 'Market View' ? { ...g, sections: [SECTIONS.find((s) => s.id === 'price')!, ...g.sections] } : g)), LAST = PLACES[PLACES.length - 1]
const OTHERS: [id: string, text: string][] = [
  ['epm', 'Your power portfolio on one screen'], ['bess', 'BESS sizing with NPV, IRR and payback'], ['billing', 'Power bills checked for any excess billed'], ['ies', 'Data sharing on the India Energy Stack'],
  ['vidyut', 'Answers on power markets and regulations'],
]

/** The panels of each section, by its id: the headline figure, the view, and what the figure is made of. */
type Step = { title: string; text: string; figure: [value: string, unit: string, note: string]; view: ReactNode; parts?: ReactNode; /** Its own icon, colour and button, where a section has more than one panel. */ own?: { icon: LucideIcon; color: string; cta: string; href: string } }

/** Lowest to highest price of each market, on a scale from zero to the price cap. The line in each bar is the average. */
function PriceRanges() {
  const at = (v: number) => `${(v / d.PRICE_CAP) * 100}%`
  return (
    <section className="ranges" aria-label="Price range">
      <p><b>Price range</b>Lowest to highest, on a scale up to the ₹{d.PRICE_CAP} cap</p>
      <ul>{([['DAM', DAM], ['RTM', RTM]] as const).map(([market, prices]) => {
        const low = Math.min(...prices), high = Math.max(...prices), mean = avg(prices)
        return (
          <li key={market}>
            <b>{market}</b>
            <div><span style={{ left: at(low), width: at(high - low), background: MARKET_COLOR[market] }}><span className="sr">Lowest </span>{fmt(low, 2)}<span className="sr">, highest </span><span>{fmt(high, 2)}</span></span><i aria-hidden style={{ left: at(mean) }} /></div>
            <em>₹{fmt(mean, 2)} average</em>
          </li>
        )
      })}</ul>
    </section>
  )
}

function useSteps(): Record<string, Step[]> {
  const block = useBlock(), now = DAY[block], { level } = useAccount()
  return {
    atlas: [{ own: { icon: MapPinned, color: '#34656d', cta: 'View State Map', href: '#/atlas' }, title: 'State-wise Demand', text: 'Demand of every state in the current time block, with the total for each region.', figure: [fmt(now.demand), 'MW', `All India demand, block ${block + 1}`],
      view: <RegionDemand values={now.states} total={now.demand} regions={MAP_REGIONS} /> },
    // The full view is for Level 2. The map page shows the same figures on a card to everyone.
    { own: { icon: Activity, color: '#dd6a34', cta: 'View Supply Position', href: level === 2 ? '#/atlas/power' : '#/atlas' }, title: 'Demand Supply Position', text: 'Demand, generation and grid frequency for 96 time blocks, with the CERC band of 49.90–50.05 Hz.', figure: [fmt(now.totalGeneration), 'MW', `All India generation, block ${block + 1}`],
      view: <PowerDay />, parts: <Breakdown name="Generation by source" note={`Block ${block + 1}`} unit="MW" parts={SOURCES.map(([key, label, , color]): Part => [label, now.generation[key], color]).sort((a, b) => b[1] - a[1])} /> }],
    price: [{ title: 'DAM Price Forecast', text: 'Day-ahead market price for 96 time blocks, with the forecast range and previous day MCP.', figure: [`₹${fmt(avg(DAM), 2)}`, '/kWh', 'Average DAM price'],
      view: <PriceChart market="DAM" rows={d.prices.DAM} />, parts: <PriceRanges /> }],
    market: [{ title: 'Power Flow', text: 'Where scheduled power is sold and bought between grid regions, with the largest routes.', figure: [fmt(flow.bilateral), 'MU', `Bilateral flow, ${crossing} crosses regions`],
      view: <FlowPanel top={8} />, parts: <Facts items={FLOW_FACTS} /> }],
  }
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

/** The GNA products as linked cards that go round without end. A copy follows the list, so that the loop has no gap. */
function Chain() {
  const [paused, setPaused] = useState(false)
  const cards = OTHERS.map(([id, text]) => {
    const s = SECTIONS.find((x) => x.id === id)!
    return <li key={id}><a href={pathOf(s)}><i aria-hidden><s.icon size={20} /></i><b>{s.label}{s.enterprise && <Lock className="chain-lock" size={12} aria-label="Enterprise product" />}</b><span>{text}</span></a></li>
  })
  return (
    <section id={`go-${LAST.name}`} className="group" aria-labelledby="group-last" data-group={LAST.name}>
      <header><h2 id="group-last">{LAST.name}</h2><IconButton className="chain-pause" label={paused ? 'Play' : 'Pause'} icon={paused ? Play : Pause} onClick={() => setPaused(!paused)} /></header>
      <div className="chain" data-paused={paused || undefined}><ul>{cards}</ul><ul aria-hidden inert>{cards}</ul></div>
    </section>
  )
}

export function Landing() {
  const steps = useSteps()
  const { account } = useAccount()
  const [menu, setMenu] = useState(false)
  const picked = useRef<string | null>(null) // scrolls once the menu has closed
  useEffect(() => { document.title = 'GNAi: Indian Power Market Intelligence Suite' }, [])
  /** Scrolls to a group, by its name, or to a section's own panel, by its id. */
  const go = (to: string) => document.getElementById(`go-${to}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <div className="land">
      <header className="land-top">
        <Logo /><span className="sr">GNAi</span>
        <nav aria-label="Main"><a href="#/" aria-current="page">Home</a>{PLACES.map((g) => <button key={g.name} type="button" onClick={() => go(g.name)}>{g.name}</button>)}</nav>
        {account ? <a className="btn btn-primary" href="#/home">Open GNAi</a> : <a className="btn btn-primary" href="#/login">Login</a>}
        <IconButton className="land-menu" label="Menu" icon={Menu} aria-haspopup="dialog" onClick={() => setMenu(true)} />
      </header>
      <div className="land-hero"><Hero onStart={() => go(GROUPS[0].name)} /></div>
      {menu && (
        <Dialog title="Menu" onClose={() => { setMenu(false); if (picked.current !== null) go(picked.current); picked.current = null }}>
          <div className="more">{GROUPS.map((g) => <Fragment key={g.name}><h3 data-group={g.name}>{g.name}</h3>{g.sections.map((s) => <button key={s.id} type="button" onClick={() => { picked.current = steps[s.id] ? s.id : LAST.name; history.back() }}><i aria-hidden><s.icon size={20} /></i><span>{s.label}</span></button>)}</Fragment>)}</div>
        </Dialog>
      )}

      <main className="journey">
        {PAIRS.map((g) => (
          <section key={g.name} id={`go-${g.name}`} className="group" aria-labelledby={`group-${g.sections[0].id}`} data-group={g.name}>
            <header><h2 id={`group-${g.sections[0].id}`}>{g.name}</h2></header>
            <div className="pair">{g.sections.flatMap((s) => steps[s.id].map((step, i) => {
              const id = i ? `${s.id}-${i}` : s.id, Icon = step.own?.icon ?? s.icon, locked = !account && !isPublic(s)
              return (
                <section key={id} id={`go-${id}`} className="step" style={step.own && { '--tone': step.own.color } as CSSProperties} aria-labelledby={`step-${id}`}>
                  <header>
                    <h3 id={`step-${id}`}><i aria-hidden><Icon size={20} /></i>{step.title}</h3>
                    <a className="btn btn-primary" href={locked ? `#/login/${s.id}` : step.own?.href ?? pathOf(s)} title={locked ? 'Login needed' : undefined}>{step.own?.cta ?? `Open ${s.label}`}{locked ? <Lock size={15} aria-label="Login needed" /> : <ArrowRight size={16} aria-hidden />}</a>
                    <p>{step.text}</p>
                    <p className="step-figure"><strong>{step.figure[0]}</strong> {step.figure[1]}<span>{step.figure[2]}</span></p>
                  </header>
                  <div className="step-body"><div className="step-view">{step.view}</div>{step.parts}</div>
                </section>
              )
            }))}</div>
          </section>
        ))}
        <Chain />
      </main>

      <CompanyFooter />
    </div>
  )
}
