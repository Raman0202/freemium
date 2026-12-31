import { useEffect, useLayoutEffect, useRef, useState, type JSX } from 'react'
import { ArrowLeft, ArrowRight, BatteryCharging, ChartLine, Check, Factory, Gavel, Handshake, Link2, LockOpen, Mail, Map, MapPinned, Network, ReceiptIndianRupee, ShieldCheck, Sun, TrendingUp, Users, Waves, X, Zap, type LucideIcon } from 'lucide-react'
import { Button } from '../components/index.ts'
import { SALES } from '../components/Overview.tsx'
import { demandStates, type Region } from '../data/index.ts'
import { STATE_PATHS } from '../data/india-map.ts'
import { useAccount, useAddress } from '../lib/hooks.ts'
import { HOME, MAP_LAYERS, PAGES_IN_ORDER } from '../nav.ts'
import '../premium.css'

const HUE: Record<Region, string> = { NR: '#62c8f2', WR: '#ffa66e', SR: '#66d9a0', ER: '#bba3f7', NER: '#f493b6' }
const REGION_OF: Record<string, Region> = { ...Object.fromEntries(demandStates.map((s) => [s.state, s.region])), Ladakh: 'NR', 'Dadra and Nagar Haveli and Daman and Diu': 'WR', Lakshadweep: 'SR' }

/* ---------- Drawings: made-up shapes, with no figures and nothing of the real pages ---------- */
const India = () => <g transform="translate(166 78) scale(.54)">{Object.entries(STATE_PATHS).map(([s, d]) => <path key={s} d={d} fill={HUE[REGION_OF[s]] ?? '#8fc1c7'} stroke="#143a41" strokeWidth="2.5" />)}</g>
const Flow = ({ d, color }: { d: string; color: string }) => <g fill="none" stroke={color} strokeLinecap="round"><path d={d} strokeWidth="2" opacity=".35" /><path className="flow-line" d={d} strokeWidth="4" /></g>

/** A price curve over the 96 blocks: a morning and an evening peak, low at noon. */
const hump = (b: number, at: number, width: number) => Math.exp(-(((b - at) / width) ** 2))
const priceAt = (b: number, wave: number) => 470 - 150 * hump(b, 30, 9) - 270 * hump(b, 78, 9) + 70 * hump(b, 52, 12) + wave * Math.sin(b / 4)
const BLOCKS = Array.from({ length: 96 }, (_, b) => b), xOf = (b: number) => 90 + b * 7.6
const lineOf = (wave: number) => BLOCKS.map((b) => `${b ? 'L' : 'M'}${xOf(b)} ${priceAt(b, wave).toFixed(1)}`).join('')
const PriceScene = () => (
  <svg viewBox="0 0 900 760">
    {BLOCKS.map((b) => { const h = 50 + 42 * Math.sin(b / 9) ** 2 + 34 * hump(b, 78, 10); return <rect key={b} x={xOf(b) - 2.6} y={660 - h} width="5.2" height={h} rx="2" fill="#8fc1c7" opacity=".5" /> })}
    <path d={`M90 660H${xOf(95)}`} stroke="#8fc1c7" strokeWidth="2" />
    <path className="draw" pathLength="1" d={lineOf(16)} fill="none" stroke={HUE.NR} strokeWidth="5" strokeLinejoin="round" />
    <path className="draw" pathLength="1" d={lineOf(-4)} fill="none" stroke={HUE.WR} strokeWidth="6" strokeLinejoin="round" />
    <circle cx="100" cy="116" r="8" fill={HUE.WR} /><text x="118" y="123">DAM price</text>
    <circle cx="262" cy="116" r="8" fill={HUE.NR} /><text x="280" y="123">RTM price</text>
    <rect x="416" y="108" width="16" height="16" rx="4" fill="#8fc1c7" opacity=".6" /><text x="442" y="123">Volume</text>
    <text x="90" y="694">00:00</text><text x="451" y="694" textAnchor="middle">96 time blocks</text><text x={xOf(95)} y="694" textAnchor="end">24:00</text>
  </svg>
)

const PLACE: Record<Region, [x: number, y: number]> = { NR: [335, 250], WR: [290, 415], SR: [345, 575], ER: [500, 385], NER: [655, 310] }
const ROUTES: [from: Region, to: Region][] = [['WR', 'NR'], ['ER', 'NR'], ['WR', 'SR'], ['ER', 'SR'], ['NER', 'ER']]
/** Power sold from region to region. */
const FlowScene = () => (
  <svg viewBox="0 0 900 760">
    <g opacity=".5"><India /></g>
    {ROUTES.map(([a, b]) => { const [x, y] = PLACE[a], [u, v] = PLACE[b]; return <Flow key={a + b} color="#fff" d={`M${x} ${y}Q${(x + u) / 2 + (v - y) / 3} ${(y + v) / 2 - (u - x) / 3} ${u} ${v}`} /> })}
    {Object.entries(PLACE).map(([r, [x, y]]) => <g key={r} className="scene-tag"><circle cx={x} cy={y} r="32" fill="#143a41" stroke={HUE[r as Region]} strokeWidth="3" /><text x={x} y={y + 6} textAnchor="middle">{r}</text></g>)}
  </svg>
)

/** Bids of a reverse auction, each lower than the one before it. */
const BIDS = [430, 380, 336, 298, 266, 240, 222]
const AuctionScene = () => (
  <svg viewBox="0 0 900 760">
    <path d="M110 620H790" stroke="#8fc1c7" strokeWidth="2" />
    {BIDS.map((h, i) => { const won = i === BIDS.length - 1; return <rect key={h} className="rise" style={{ animationDelay: `${i * 90}ms` }} x={122 + i * 96} y={620 - h} width="76" height={h} rx="12" fill={won ? HUE.WR : '#4f7d85'} /> })}
    <path d={BIDS.map((h, i) => `${i ? 'L' : 'M'}${160 + i * 96} ${596 - h}`).join('')} fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
    <circle cx="736" cy="312" r="42" fill="#143a41" stroke={HUE.WR} strokeWidth="3" /><Gavel x={716} y={292} width={40} height={40} color={HUE.WR} strokeWidth={1.7} />
    <text x="122" y="656">First bid</text><text x="774" y="656" textAnchor="end">Lowest price</text>
  </svg>
)

const AROUND: { at: [x: number, y: number]; color: string }[] = [{ at: [130, 170], color: HUE.WR }, { at: [92, 380], color: '#c9d3da' }, { at: [150, 590], color: '#f2d38b' }, { at: [750, 590], color: HUE.SR }, { at: [808, 380], color: HUE.NR }, { at: [770, 170], color: HUE.ER }]
/** India by region, with every layer of its map around it. */
const StateScene = () => (
  <svg viewBox="0 0 900 760">
    {AROUND.map(({ at: [x, y], color }) => <Flow key={color} color={color} d={`M${x} ${y}Q${(x + 430) / 2} ${y} 430 390`} />)}
    <India />
    {AROUND.map(({ at: [x, y], color }, i) => { const { icon: Icon, label } = MAP_LAYERS[i]; return <g key={label} className="scene-tag"><circle cx={x} cy={y} r="54" fill={color} opacity=".14" /><circle cx={x} cy={y} r="42" fill="#143a41" stroke={color} strokeWidth="2.5" /><Icon x={x - 20} y={y - 20} width={40} height={40} color={color} strokeWidth={1.7} /><text x={x} y={y + 78} textAnchor="middle">{label}</text></g> })}
  </svg>
)

const Tanks = ({ y, title, mark, levels, color }: { y: number; title: string; /** What the dashed line stands for. */ mark: string; levels: number[]; color: string }) => (
  <g>
    <text x="112" y={y - 22} className="scene-title">{title}</text>
    <text x="788" y={y - 22} textAnchor="end">- -  {mark}</text>
    {levels.map((l, i) => { const x = 120 + i * 172; return <g key={x}><rect x={x} y={y} width="144" height="210" rx="18" fill="#fff" opacity=".1" /><rect className="rise" style={{ animationDelay: `${i * 90}ms` }} x={x} y={y + 210 * (1 - l)} width="144" height={210 * l} rx="18" fill={color} opacity=".85" /><path d={`M${x - 8} ${y + 74}h160`} stroke="#fff" strokeWidth="3" strokeDasharray="7 6" /></g> })}
  </g>
)
const StockScene = () => (
  <svg viewBox="0 0 900 760">
    <Tanks y={130} title="Reservoir Level" mark="10-year normal" levels={[0.82, 0.55, 0.7, 0.4]} color="#46b9e4" />
    <Tanks y={450} title="Coal Stock" mark="Normative stock" levels={[0.45, 0.74, 0.3, 0.6]} color="#c9d3da" />
  </svg>
)

const PRODUCTS: { icon: LucideIcon; name: string; full: string; text: string; points: string[] }[] = [
  { icon: ChartLine, name: 'EPM', full: 'Energy Portfolio Management', text: 'Your power portfolio on one screen, live.', points: ['Demand Supply Position', 'Power procurement cost', 'Deviation (DSM) and its charges'] },
  { icon: ReceiptIndianRupee, name: 'Billing Desk', full: 'Power Bill Verification', text: 'Each power bill checked before you pay.', points: ['Generator and DSM bills', 'DISCOM and SLDC bills', 'Checked against REA, PPA and tariff orders'] },
  { icon: Network, name: 'IES', full: 'India Energy Stack', text: 'Power market datasets, shared and received.', points: ['Built on the India Energy Stack', 'Signed messages, encrypted at rest', 'Weekly schema updates'] },
  { icon: BatteryCharging, name: 'VidyutSanchay', full: 'BESS Platform', text: 'BESS sizes simulated for each time block.', points: ['Optimal size in MW and MWh', 'NPV, IRR, payback period and LCOS', 'Cycles and State of Health (SoH)'] },
]
const mail = `mailto:${SALES}?subject=GNAi%20enterprise%20enquiry`

/* ---------- Slides ---------- */
type Slide = { part: string; title: string; lead: string; gets: [icon: LucideIcon, name: string, text: string][]; Scene: () => JSX.Element }
const MARKET = 'Market Monitoring', INDIA = 'All India Demand Supply'
/** What Premium gives: Market Monitoring first, then All India Demand Supply. */
const GIVES: Slide[] = [
  { part: MARKET, title: 'Power Exchange and Price Forecast', lead: 'Exchange prices, volumes and bids, with the DAM and RTM forecast.', Scene: PriceScene, gets: [
    [Zap, 'Power Exchange', 'Price, buy bids, sell bids and cleared volume in each time block'],
    [ChartLine, 'Real Time', 'Market prices up to the block running now'],
    [TrendingUp, 'DAM and RTM Forecast', 'Forecast price and its range for all 96 blocks, block-wise or hourly'],
  ] },
  { part: MARKET, title: 'Open Access and Traders', lead: 'Sellers, buyers and trading licensees, with the power flow between them.', Scene: FlowScene, gets: [
    [Users, 'Sellers and Buyers', 'Energy, peak MW and share of each open access seller and buyer'],
    [Map, 'Power Flow and Schedules', 'Routes between states and regions, and the schedules on them'],
    [Handshake, 'Trader and Utility Analytics', 'Volume, sale price, margin and clients of each trader, and the price paid by each utility'],
  ] },
  { part: MARKET, title: 'Reverse Auctions and Deals', lead: 'Auctions from notice to result, with their buyers and sellers.', Scene: AuctionScene, gets: [
    [Gavel, 'Reverse Auctions', 'Upcoming notices and results: required MW, allocated MW and lowest price'],
    [Link2, 'Deals', 'Buyer, seller and trader of each deal, matched with WBES schedules'],
    [ReceiptIndianRupee, 'Buyer Patterns and Seller Prices', 'Months in which each buyer purchases, and the prices of each seller'],
  ] },
  { part: INDIA, title: 'State and Region Data', lead: 'Demand, generation and shortage across India.', Scene: StateScene, gets: [
    [MapPinned, 'State wise Data', 'Demand, coal, solar, wind, hydro and BESS for every state'],
    [Map, 'Region wise Position', 'Demand, energy met, peak shortage and load factor of each region'],
    [Zap, 'Demand Supply Position', 'Demand, its forecast and generation in each time block'],
  ] },
  { part: INDIA, title: 'Generation, Reservoir and Coal Stock', lead: 'Generation by source, reservoir levels and coal at power plants.', Scene: StockScene, gets: [
    [Sun, 'Source wise Generation', 'Conventional and renewable generation in each block, by region'],
    [Waves, 'Reservoir Level', 'Level and live storage of each reservoir against the 10-year normal'],
    [Factory, 'Coal Availability', 'Stock, days of stock and critical status of each plant'],
  ] },
]
const ENTERPRISE_TITLE = 'Enterprise products, customised for you'
const STEPS = [...GIVES.map((g) => `${g.part}: ${g.title}`), ENTERPRISE_TITLE], LAST = STEPS.length - 1

/* ---------- Terms ---------- */
/** A draft, to be checked by a lawyer. Keep the security and payment parts true to what the app does once sign-in and payment are connected. */
const TERMS: [title: string, text: string][] = [
  ['Data is for viewing only', 'All data, charts, forecasts and AI answers are for viewing and general information. They are not trading, investment, financial, legal or technical advice, or an offer to buy or sell power.'],
  ['Your decisions are your own', 'Any bid, trade, schedule, contract or other action you take is your own decision, at your own risk. Check the figures with the original source before you act on them.'],
  ['Accuracy of data', 'Data comes from public and third-party sources and can be late, incomplete, revised or wrong. Some figures in this preview are sample data. Forecasts are estimates, and actual values can differ.'],
  ['Use of data', 'For your own and internal business use only. Do not resell, republish, share or bulk copy the data without written permission. GNAi and its content belong to GNA Energy or its licensors.'],
  ['Account and security', `Keep your login private: you are responsible for what is done from your account. Report misuse to ${SALES}. Do not try to break or bypass security. No online service is fully secure.`],
  ['Privacy', 'In this preview, your name, email and plan are kept in this browser only. Passwords are not checked, sent or saved.'],
  ['Plan and payment', 'Enterprise products are not included. This preview opens without a charge. Price, taxes, billing period and refund terms will be shown before any payment is taken.'],
  ['Availability', 'GNAi is provided as it is. Pages, data and features can change, stop or be unavailable at any time. Access can be suspended if these terms are broken.'],
  ['Liability and law', 'As far as the law allows, GNA Energy is not liable for any loss, penalty, deviation charge or missed profit from the use of GNAi or its data. The laws of India apply.'],
]
/** The terms, to be accepted before Premium opens. */
function Terms({ onBack, onAgree, onClose }: { onBack: () => void; onAgree: () => void; onClose: () => void }) {
  const [agreed, setAgreed] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  return (
    <form className="premium-page premium-terms" onSubmit={(e) => { e.preventDefault(); if (agreed) onAgree() }}>
      <header><i aria-hidden><ShieldCheck size={24} strokeWidth={1.9} /></i><div><h1 ref={title} tabIndex={-1}>Terms and Conditions</h1><p>Read and accept these terms to unlock Premium.</p></div></header>
      <button type="button" className="premium-close" aria-label="Close" onClick={onClose}><X size={20} aria-hidden /></button>
      <div className="terms-list" role="region" aria-label="Terms" tabIndex={0}>
        <ol>{TERMS.map(([name, text]) => <li key={name}><h2>{name}</h2><p>{text}</p></li>)}</ol>
      </div>
      <footer>
        <label><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>I have read and agree to the Terms and Conditions. I understand that the data is for viewing only and that my decisions are my own.</span></label>
        <div className="premium-go">
          <button type="button" className="premium-prev" aria-label="Previous" onClick={onBack}><ArrowLeft size={18} aria-hidden /></button>
          <Button type="submit" variant="primary" disabled={!agreed}><LockOpen size={18} aria-hidden />Agree and unlock Premium</Button>
        </div>
      </footer>
    </form>
  )
}

/** What Premium gives, one topic to a slide, then what it does not include, with the payment. The same from every lock. */
function Premium({ onClose }: { onClose: () => void }) {
  const { account, save } = useAccount()
  const [at, setAt] = useState(0)
  const [terms, setTerms] = useState(false)
  useEffect(() => {
    if (terms) return
    const key = (e: KeyboardEvent) => {
      const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (by && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) setAt((i) => Math.min(LAST, Math.max(0, i + by)))
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [terms])
  // Paying is a stand-in until there is a payment service: this must become a confirmed payment, checked on the server, which also keeps the date and version of the terms accepted.
  if (terms) return <Terms onBack={() => setTerms(false)} onAgree={() => save({ ...account!, level: 2 })} onClose={onClose} />
  const last = at === LAST, slide = GIVES[at]
  return (
    <div className="premium-page" data-last={last || undefined}>
      <button type="button" className="premium-close" aria-label="Close" onClick={onClose}><X size={20} aria-hidden /></button>
      <main>
        <section className="premium-text" aria-live="polite">
          {last ? <>
            <p className="premium-part">Enterprise Products</p>
            <h1 tabIndex={-1}>{ENTERPRISE_TITLE}</h1>
            <p className="premium-lead">EPM, Billing Desk, IES and VidyutSanchay are <b>not included in Premium</b>. Each one is set up separately for your organisation.</p>
            <a className="btn btn-outline premium-sales" href={mail}><Mail size={17} aria-hidden />Contact Sales</a>
            <p className="premium-note"><b>Premium</b> opens every full view of {MARKET} and {INDIA}. Preview: payment is not connected yet, so it opens without a charge.</p>
          </> : <>
            <p className="premium-part">{slide.part}</p>
            <h1 tabIndex={-1}>{slide.title}</h1>
            <p className="premium-lead">{slide.lead}</p>
            <ul className="premium-gets">{slide.gets.map(([Icon, name, text]) => <li key={name}><i aria-hidden><Icon size={22} strokeWidth={1.9} /></i><span><b>{name}</b>{text}</span></li>)}</ul>
          </>}
        </section>
        <div className="premium-stage" aria-hidden={!last}>
          {last ? <ul className="premium-products">{PRODUCTS.map(({ icon: Icon, name, full, text, points }) => (
            <li key={name}><header><i aria-hidden><Icon size={22} strokeWidth={1.8} /></i><h2>{name}<small>{full}</small></h2></header><p>{text}</p><ul>{points.map((p) => <li key={p}><Check size={14} strokeWidth={2.6} aria-hidden />{p}</li>)}</ul></li>
          ))}</ul> : <slide.Scene key={at} />}
        </div>
      </main>
      <footer>
        {last ? <button type="button" className="premium-skip" onClick={onClose}>Stay on Basic</button> : <button type="button" className="premium-skip" onClick={() => setAt(LAST)}>Skip</button>}
        <nav aria-label="Slides">{STEPS.map((s, i) => <button key={s} type="button" aria-label={`${i + 1} of ${STEPS.length}: ${s}`} aria-current={i === at ? 'step' : undefined} onClick={() => setAt(i)} />)}</nav>
        <div className="premium-go">
          {at > 0 && <button type="button" className="premium-prev" aria-label="Previous" onClick={() => setAt(at - 1)}><ArrowLeft size={18} aria-hidden /></button>}
          {last ? <Button key="pay" variant="primary" onClick={() => setTerms(true)}><LockOpen size={18} aria-hidden />Pay and unlock Premium</Button>
            : <Button key="next" variant="primary" onClick={() => setAt(at + 1)}>Next<ArrowRight size={17} aria-hidden /></Button>}
        </div>
      </footer>
    </div>
  )
}

/** The lock opens, then the view that was asked for takes its place. Keep the time in step with premium.css. */
function Opening({ next }: { next: string }) {
  useEffect(() => {
    const t = setTimeout(() => location.replace(next), 1900)
    return () => clearTimeout(t)
  }, [next])
  return (
    <div className="opening">
      <svg viewBox="0 0 120 120" aria-hidden><circle className="ring" cx="60" cy="66" r="44" /><circle className="ring" cx="60" cy="66" r="44" /><path className="shackle" d="M42 64V40a18 18 0 0 1 36 0v24" /><rect className="case" x="32" y="54" width="56" height="44" rx="11" /><path className="hole" d="M60 71v10" /></svg>
      <h1 tabIndex={-1}>Premium unlocked</h1>
    </div>
  )
}

/** Back to the page under the popup, without leaving that page in the history twice. */
const closeTo = (path: string) => {
  const nav = window.navigation, before = nav?.entries()[(nav.currentEntry?.index ?? 0) - 1]?.url
  if (before && new URL(before).hash === path) history.back()
  else location.replace(path)
}
/** The slides, then the terms and the opening lock, in a popup over the page they were asked from, at #/unlock/section/view. */
export function Unlock() {
  const [, , id, view] = useAddress().split('/')
  const paid = useAccount().level === 2
  const section = PAGES_IN_ORDER.find((s) => s.id === id) ?? HOME
  const page = `#/${section.id}`, next = view && section.views.length ? `${page}/${view}` : page
  const ref = useRef<HTMLDialogElement>(null)
  const close = () => (paid ? location.replace(next) : closeTo(page))
  useLayoutEffect(() => { const el = ref.current!; el.showModal(); return () => el.close() }, [])
  useEffect(() => ref.current?.querySelector('h1')?.focus(), [paid])
  return (
    <dialog ref={ref} className="dialog unlock" aria-label="Unlock Premium" onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === ref.current) close() }}>
      {paid ? <Opening next={next} /> : <Premium onClose={close} />}
    </dialog>
  )
}
