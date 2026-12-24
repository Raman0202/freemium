import { BatteryCharging, Calculator, ChartLine, CloudSun, Droplets, Factory, FileSearch, Flame, Gauge, Globe, IndianRupee, Landmark, Layers, LayoutDashboard, Map, MapPinned, Network, ReceiptIndianRupee, Store, Sun, TrendingUp, Users, Waves, Wind, Zap, type LucideIcon } from 'lucide-react'

export type View = { id: string; label: string; icon: LucideIcon }
export type Section = { id: string; label: string; short: string; /** Label shown before the first tab of each group; its colour is set in styles.css. */ group: string; icon: LucideIcon; /** Panels on the section's page that a link can open in full. Empty for a single page. */ views: View[]; /** What the full views add with Level 2. */ deeper?: string[] }

export const SECTIONS: Section[] = [
  { id: 'atlas', label: 'Power Atlas', short: 'Atlas', group: 'Grid', icon: MapPinned, deeper: ['Coal, solar, wind, hydro and BESS for every state'], views: [
    { id: 'demand', label: 'Demand', icon: Gauge },
    { id: 'coal', label: 'Coal Stock', icon: Flame },
    { id: 'solar', label: 'Solar', icon: Sun },
    { id: 'wind', label: 'Wind', icon: Wind },
    { id: 'hydro', label: 'Hydro', icon: Droplets },
    { id: 'bess', label: 'BESS', icon: BatteryCharging },
  ] },
  { id: 'all-india', label: 'All India', short: 'All India', group: 'Grid', icon: Globe, deeper: ['State-wise demand and renewables', 'Every reservoir and coal plant'], views: [
    { id: 'demand', label: 'Demand Supply Position', icon: Gauge },
    { id: 're', label: 'Renewable Generation', icon: CloudSun },
    { id: 'reservoir', label: 'Reservoir Level', icon: Waves },
    { id: 'coal', label: 'Coal Availability', icon: Flame },
  ] },
  { id: 'price', label: 'Price Forecast', short: 'Price', group: 'Markets', icon: IndianRupee, deeper: ['DAM and RTM forecast for all 96 blocks', 'Low to high range of each block'], views: [
    { id: 'dam', label: 'DAM Forecast', icon: ChartLine },
    { id: 'rtm', label: 'RTM Forecast', icon: TrendingUp },
  ] },
  { id: 'market', label: 'Market Monitoring', short: 'Market', group: 'Markets', icon: Store, deeper: ['Every product, trader, entity and bid area', 'Prices, volumes and margins'], views: [
    { id: 'products', label: 'All Products and Markets', icon: Layers },
    { id: 'traders', label: 'Traders', icon: Users },
    { id: 'entities', label: 'Entities', icon: Factory },
    { id: 'region', label: 'Region to Region', icon: Map },
  ] },
  { id: 'bess', label: 'VidyutSanchay', short: 'Sanchay', group: 'Other Products', icon: BatteryCharging, views: [] },
  { id: 'billing', label: 'Billing Desk', short: 'Billing', group: 'Other Products', icon: ReceiptIndianRupee, views: [] },
  { id: 'ies', label: 'IES', short: 'IES', group: 'Other Products', icon: Network, views: [] },
  { id: 'epm', label: 'EPM', short: 'EPM', group: 'Other Products', icon: LayoutDashboard, views: [] },
  { id: 'vidyut', label: 'Vidyut AI', short: 'Vidyut', group: 'Assistant', icon: Zap, views: [
    { id: 'market', label: 'Power Market', icon: ChartLine },
    { id: 'banking', label: 'Banking', icon: Landmark },
    { id: 'landed-cost', label: 'Landed Cost Calculator', icon: Calculator },
    { id: 'documents', label: 'Document Intelligence', icon: FileSearch },
  ] },
]
/** Sections in the desktop tab bar. Vidyut AI is opened by its floating button instead. */
export const TABS = SECTIONS.filter((s) => s.id !== 'vidyut')
export const pathOf = (s: Section, v?: View) => (v ? `#/${s.id}/${v.id}` : `#/${s.id}`)
/** Links to list for a section: its panels, or the page itself when it is a single page. */
export const linksOf = (s: Section) => (s.views.length ? s.views.map((v) => ({ ...v, path: pathOf(s, v) })) : [{ id: s.id, label: s.label, icon: s.icon, path: pathOf(s) }])
