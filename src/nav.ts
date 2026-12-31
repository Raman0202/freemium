import { Activity, BatteryCharging, Building2, Calculator, CalendarDays, ChartLine, CloudSun, Droplets, Factory, FileSearch, Flame, Gauge, Gavel, Handshake, House, IndianRupee, Landmark, LayoutDashboard, Link2, Map, MapPinned, Network, ReceiptIndianRupee, ShoppingCart, Store, Sun, Table2, TrendingUp, Upload, Users, Waves, Wind, Zap, type LucideIcon } from 'lucide-react'

export type View = { id: string; label: string; icon: LucideIcon }
export type Section = { id: string; label: string; short: string; /** Heading the section is listed under in every menu; its colour is set in styles.css. */ group: string; icon: LucideIcon; /** Panels on the section's page that a link can open in full. Empty for a single page. */ views: View[]; /** What the full views add with Level 2. */ deeper?: string[]; /** Sold on its own and locked on every level, with the way to sales. What it offers. */ enterprise?: string[] }

export const ENTERPRISE = 'Enterprise Products'

/** What the map of India can show. Each has a full view, except demand. */
export const MAP_LAYERS: View[] = [
  { id: 'demand', label: 'Demand', icon: Gauge },
  { id: 'coal', label: 'Coal Stock', icon: Flame },
  { id: 'solar', label: 'Solar', icon: Sun },
  { id: 'wind', label: 'Wind', icon: Wind },
  { id: 'hydro', label: 'Hydro', icon: Droplets },
  { id: 'bess', label: 'BESS', icon: BatteryCharging },
]

export const SECTIONS: Section[] = [
  { id: 'atlas', label: 'Demand Supply Position', short: 'Demand Supply', group: 'Demand Supply', icon: MapPinned, deeper: ['Demand, coal, solar, wind, hydro and BESS for every state', 'Every reservoir and coal plant'], views: [
    ...MAP_LAYERS.filter((l) => l.id !== 'demand'),
    { id: 'power', label: 'Demand Supply Position', icon: Activity },
    { id: 'regions', label: 'Region wise Position', icon: Map },
    { id: 'generation', label: 'Region Wise Generation', icon: Zap },
    { id: 'sources', label: 'Renewable Generation', icon: CloudSun },
    { id: 'reservoir', label: 'Reservoir Level', icon: Waves },
    { id: 'plants', label: 'Coal Availability', icon: Factory },
  ] },
  { id: 'market', label: 'Market Monitoring', short: 'Market', group: 'Market View', icon: Store, deeper: ['Every open access seller, buyer and route', 'Traders, their clients, prices and margins', 'Every auction, its buyers and seller prices', 'DAM and RTM price forecast for all 96 blocks'], views: [
    { id: 'summary', label: 'Open Access Summary', icon: LayoutDashboard },
    { id: 'sellers', label: 'Open Access Sellers', icon: Upload },
    { id: 'buyers', label: 'Open Access Buyers', icon: ShoppingCart },
    { id: 'flow', label: 'Power Flow', icon: Map },
    { id: 'schedules', label: 'Open Access Schedules', icon: Table2 },
    { id: 'traders', label: 'Traders', icon: Users },
    { id: 'parties', label: 'Trader Buyers and Sellers', icon: Handshake },
    { id: 'trader', label: 'Trader Analytics', icon: ChartLine },
    { id: 'utilities', label: 'Utility Analytics', icon: Building2 },
    { id: 'exchange', label: 'Power Exchange', icon: Zap },
    { id: 'realtime', label: 'Power Exchange Real Time', icon: Activity },
    { id: 'forecast', label: 'Price Forecast', icon: IndianRupee },
    { id: 'dam', label: 'DAM Forecast', icon: ChartLine },
    { id: 'rtm', label: 'RTM Forecast', icon: TrendingUp },
    { id: 'auctions', label: 'Reverse Auctions', icon: Gavel },
    { id: 'deals', label: 'Deals', icon: Link2 },
    { id: 'patterns', label: 'Buyer Patterns', icon: CalendarDays },
    { id: 'prices', label: 'Seller Prices', icon: IndianRupee },
  ] },
  { id: 'vidyut', label: 'Vidyut AI', short: 'Vidyut', group: 'GNA Products', icon: Zap, views: [
    { id: 'market', label: 'Power Market', icon: ChartLine },
    { id: 'banking', label: 'Banking', icon: Landmark },
    { id: 'landed-cost', label: 'Landed Cost Calculator', icon: Calculator },
    { id: 'documents', label: 'Document Intelligence', icon: FileSearch },
  ] },
  { id: 'epm', label: 'EPM', short: 'EPM', group: ENTERPRISE, icon: LayoutDashboard, views: [], enterprise: ['Demand, generation and outages, live', 'Power procurement cost', 'Deviation (DSM) and its charges'] },
  { id: 'billing', label: 'Billing Desk', short: 'Billing', group: ENTERPRISE, icon: ReceiptIndianRupee, views: [], enterprise: ['Every power bill verified before you pay', 'Any excess billed, found'] },
  { id: 'ies', label: 'IES', short: 'IES', group: ENTERPRISE, icon: Network, views: [], enterprise: ['Power market datasets, shared and received', 'Built on the India Energy Stack'] },
  { id: 'bess', label: 'VidyutSanchay', short: 'Sanchay', group: ENTERPRISE, icon: BatteryCharging, views: [], enterprise: ['Optimal BESS size, MW and MWh', 'NPV, IRR, payback period and LCOS', 'Cycles, State of Health (SoH) and round-trip losses'] },
]
/** Where a login leads. Not one of SECTIONS: the landing page and its menus are about the products. */
export const HOME: Section = { id: 'home', label: 'Home', short: 'Home', group: 'Home', icon: House, views: [] }
/** Every page of the app, in menu order. */
export const PAGES_IN_ORDER = [HOME, ...SECTIONS]
/** The sections under their headings, in the order of SECTIONS. */
export const GROUPS = [...new Set(SECTIONS.map((s) => s.group))].map((name) => ({ name, sections: SECTIONS.filter((s) => s.group === name) }))
/** Sections in the desktop tab bar. Vidyut AI is opened by its floating button instead, and the enterprise products are beside the search. */
export const TABS = SECTIONS.filter((s) => s.id !== 'vidyut' && !s.enterprise)
/** Open without a login: Demand Supply Position, and the enterprise pages, which only lead to sales. */
export const isPublic = (s: Section) => s.id === 'atlas' || !!s.enterprise
export const pathOf = (s: Section, v?: View) => (v ? `#/${s.id}/${v.id}` : `#/${s.id}`)
/** Links to list for a section: its panels, or the page itself when it is a single page. */
export const linksOf = (s: Section) => (s.views.length ? s.views.map((v) => ({ ...v, path: pathOf(s, v) })) : [{ id: s.id, label: s.label, icon: s.icon, path: pathOf(s) }])
