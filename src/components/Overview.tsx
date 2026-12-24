import { type CSSProperties, type JSX, type ReactNode } from 'react'
import { Check, Lock, Maximize2 } from 'lucide-react'
import { useAccount, useHash, useLinkedView } from '../lib/hooks.ts'
import { SECTIONS } from '../nav.ts'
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
  /** Full view, for Level 2, opened by the expand button or by the link #/section/id. `open` is the id that was asked for. */
  View?: (p: { open: string }) => JSX.Element
  /** Full view uses more of a wide screen. */
  wide?: boolean
  /** Further link ids that open this panel's full view. */
  alias?: string[]
}
/**
 * A full view, open on Level 2. On Level 1 it is blurred and unusable, under the way to unlock it.
 * `view` is its link id, to come back to. The numbers are still in the page: with live data, the server must not send them.
 */
export function LevelTwo({ title, view, children }: { title: string; view: string; children: ReactNode }) {
  const { level } = useAccount()
  const [, id] = useHash().split('/')
  if (level === 2) return children
  return (
    <div className="locked">
      <div inert><DialogTools value={null}>{children}</DialogTools></div>
      <section aria-label="Level 2">
        <i aria-hidden><Lock size={20} /></i>
        <h3>{title}</h3>
        <p>This is Level 2 data.</p>
        <ul>{[...(SECTIONS.find((s) => s.id === id)?.deeper ?? []), 'Download as CSV'].map((p) => <li key={p}><Check size={14} strokeWidth={2.5} aria-hidden />{p}</li>)}</ul>
        {/* Takes the place of the dialog's own history entry, so Back returns to the page. */}
        <Button variant="primary" onClick={() => location.replace(`#/unlock/${id}/${view}`)}>Unlock Level 2</Button>
      </section>
    </div>
  )
}

/**
 * One page per section: key figures, then every panel at once in a grid that fills the screen.
 * `areas` names panels by id. Too small for the grid, it becomes a swipe deck.
 */
export function Overview({ filters, kpis, panels, columns, areas }: { filters?: ReactNode; kpis: Kpi[]; panels: OverviewPanel[]; columns: string; areas: string[] }) {
  const [open, setOpen] = useLinkedView()
  const { level } = useAccount()
  const detail = panels.find((p) => open && (p.id === open || p.alias?.includes(open)))
  const grid = { '--cols': columns.replace(/(\S+fr)/g, 'minmax(0,$1)'), '--rows': `repeat(${areas.length}, minmax(0, 1fr))`, '--areas': areas.map((a) => `"${a}"`).join(' ') } as CSSProperties
  return (
    <>
      {filters && <div className="filters">{filters}</div>}
      <KpiStrip items={kpis} />
      <div className="overview" style={grid}>
        {panels.map((p) => (
          <div key={p.id} className="cell" style={{ gridArea: p.id }}>
            <Panel title={p.title} unit={p.unit} note={p.note} flush={p.flush} actions={p.View && <IconButton label={`View details${level === 1 ? ' (Level 2)' : ''}: ${p.title}`} icon={level === 1 ? Lock : Maximize2} onClick={() => setOpen(p.id)} />}>{p.node}</Panel>
          </div>
        ))}
      </div>
      {open && detail?.View && <Dialog key={open} large wide={detail.wide} title={detail.title} onClose={() => setOpen(null)}><LevelTwo title={detail.title} view={open}><detail.View open={open} /></LevelTwo></Dialog>}
    </>
  )
}
