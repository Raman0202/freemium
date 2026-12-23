import { type CSSProperties, type JSX, type ReactNode } from 'react'
import { Check, Lock, Maximize2 } from 'lucide-react'
import { useLinkedView, usePlan } from '../lib/hooks.ts'
import { Button, IconButton, KpiStrip, type Kpi } from './controls.tsx'
import { Dialog, DialogTools } from './Dialog.tsx'
import { Panel } from './layout.tsx'

export type OverviewPanel = {
  id: string; title: string; node: ReactNode
  /** Unit of every figure in the panel, shown after the title. */
  unit?: string
  /** Main finding, shown beside the title. */
  note?: string
  /** Edge-to-edge body, for tables. */
  flush?: boolean
  /** Full view, opened by the expand button or by the link #/section/id. `open` is the id that was asked for. */
  View?: (p: { open: string }) => JSX.Element
  /** Full view needs the paid plan. */
  paid?: boolean
  /** Full view uses more of a wide screen. */
  wide?: boolean
  /** Further link ids that open this panel's full view. */
  alias?: string[]
}
/**
 * Blurred, unusable view under a prompt to subscribe.
 * The numbers are still in the page: with live data, the server must not send them to a free account.
 */
export function Locked({ title, points, children, onSubscribe }: { title: string; /** What subscribing adds. */ points?: string[]; children: ReactNode; onSubscribe?: () => void }) {
  const [, setPlan] = usePlan()
  return (
    <div className="locked">
      <div inert><DialogTools value={null}>{children}</DialogTools></div>
      <section aria-label="Subscription">
        <i aria-hidden><Lock size={20} /></i>
        <h3>{title}</h3>
        <p>Available in the paid plan.</p>
        {points && <ul>{points.map((p) => <li key={p}><Check size={14} strokeWidth={2.5} aria-hidden />{p}</li>)}</ul>}
        {/* Stand-in until there is a payment page: switches the test plan. */}
        <Button variant="primary" onClick={() => { setPlan('paid'); onSubscribe?.() }}>Subscribe</Button>
      </section>
    </div>
  )
}

/** Shows its children on the paid plan, and blurs them under a prompt to subscribe on the free one. */
export function PaidOnly({ title, points, children }: { title: string; points?: string[]; children: ReactNode }) {
  const [plan] = usePlan()
  return plan === 'free' ? <Locked title={title} points={points}>{children}</Locked> : children
}

/**
 * One page per section: key figures, then every panel at once in a grid that fills the screen.
 * `areas` names panels by id. Too small for the grid, it becomes a swipe deck.
 */
export function Overview({ filters, kpis, panels, columns, areas }: { filters?: ReactNode; kpis: Kpi[]; panels: OverviewPanel[]; columns: string; areas: string[] }) {
  const [open, setOpen] = useLinkedView()
  const detail = panels.find((p) => open && (p.id === open || p.alias?.includes(open)))
  const grid = { '--cols': columns.replace(/(\S+fr)/g, 'minmax(0,$1)'), '--rows': `repeat(${areas.length}, minmax(0, 1fr))`, '--areas': areas.map((a) => `"${a}"`).join(' ') } as CSSProperties
  return (
    <>
      {filters && <div className="filters">{filters}</div>}
      <KpiStrip items={kpis} />
      <div className="overview" style={grid}>
        {panels.map((p) => (
          <div key={p.id} className="cell" style={{ gridArea: p.id }}>
            <Panel title={p.title} unit={p.unit} note={p.note} flush={p.flush} actions={p.View && <IconButton label={`View details: ${p.title}`} icon={Maximize2} onClick={() => setOpen(p.id)} />}>{p.node}</Panel>
          </div>
        ))}
      </div>
      {open && detail?.View && <Dialog key={open} large wide={detail.wide} title={detail.title} onClose={() => setOpen(null)}>{detail.paid ? <PaidOnly title={detail.title}><detail.View open={open} /></PaidOnly> : <detail.View open={open} />}</Dialog>}
    </>
  )
}
