import { BatteryCharging, Calculator, ChartLine, CloudSun, Database, Droplets, Factory, FileKey, FileSearch, Flame, Gauge, Globe, IndianRupee, Inbox, Landmark, Layers, Map, MapPinned, Network, ReceiptIndianRupee, Repeat, Store, Sun, TrendingUp, Users, Warehouse, Waves, Wind, Zap, type LucideIcon } from 'lucide-react'

export type View = { id: string; label: string; icon: LucideIcon }
export type Section = { id: string; label: string; short: string; /** Label shown before the first tab of each group; its colour is set in styles.css. */ group: string; icon: LucideIcon; /** Panels on the section's page that a link can open in full. */ views: View[] }

export const SECTIONS: Section[] = [
  { id: 'atlas', label: 'Power Atlas', short: 'Atlas', group: 'Grid', icon: MapPinned, views: [
    { id: 'demand', label: 'Demand', icon: Gauge },
    { id: 'coal', label: 'Coal Stock', icon: Flame },
    { id: 'solar', label: 'Solar', icon: Sun },
    { id: 'wind', label: 'Wind', icon: Wind },
    { id: 'hydro', label: 'Hydro', icon: Droplets },
    { id: 'bess', label: 'BESS', icon: BatteryCharging },
  ] },
  { id: 'all-india', label: 'All India', short: 'All India', group: 'Grid', icon: Globe, views: [
    { id: 'demand', label: 'Demand Supply Position', icon: Gauge },
    { id: 're', label: 'Renewable Generation', icon: CloudSun },
    { id: 'reservoir', label: 'Reservoir Level', icon: Waves },
    { id: 'coal', label: 'Coal Availability', icon: Flame },
  ] },
  { id: 'price', label: 'Price Forecast', short: 'Price', group: 'Markets', icon: IndianRupee, views: [
    { id: 'dam', label: 'DAM Forecast', icon: ChartLine },
    { id: 'rtm', label: 'RTM Forecast', icon: TrendingUp },
  ] },
  { id: 'market', label: 'Market Monitoring', short: 'Market', group: 'Markets', icon: Store, views: [
    { id: 'products', label: 'All Products and Markets', icon: Layers },
    { id: 'traders', label: 'Traders', icon: Users },
    { id: 'entities', label: 'Entities', icon: Factory },
    { id: 'region', label: 'Region to Region', icon: Map },
  ] },
  { id: 'bess', label: 'BESS', short: 'BESS', group: 'Storage', icon: BatteryCharging, views: [
    { id: 'dispatch', label: 'Dispatch', icon: BatteryCharging },
    { id: 'projects', label: 'Projects', icon: Warehouse },
  ] },
  { id: 'billing', label: 'Billing Desk', short: 'Billing', group: 'Accounts', icon: ReceiptIndianRupee, views: [] },
  { id: 'ies', label: 'IES', short: 'IES', group: 'Data Share', icon: Network, views: [
    { id: 'catalog', label: 'Dataset Catalog', icon: Database },
    { id: 'requests', label: 'Access Requests', icon: Inbox },
    { id: 'grants', label: 'Grants', icon: FileKey },
    { id: 'transactions', label: 'Transactions', icon: Repeat },
  ] },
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
