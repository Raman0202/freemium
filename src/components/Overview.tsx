import { useState, type CSSProperties, type JSX, type ReactNode } from 'react'
import { Check, ExternalLink, LayoutDashboard, Lock, LockOpen, Mail, X, type LucideIcon } from 'lucide-react'
import { useAccount, useFullPage, useHash, useLinkedView } from '../lib/hooks.ts'
import { SECTIONS, type Section } from '../nav.ts'
import { Button, IconButton, KpiStrip, Segmented, type Kpi } from './controls.tsx'
import { Dialog, DialogTools, InDialogHeader } from './Dialog.tsx'
import { FilterPlace } from './Filters.tsx'
import { Panel } from './layout.tsx'

export type OverviewPanel = {
  id: string; title: string; node: ReactNode
  /** Unit of every figure in the panel, shown after the title. */
  unit?: string
  /** Main finding, shown beside the title. */
  note?: string
  /** At the right end of the header. */
  actions?: ReactNode
  /** Edge-to-edge body, for tables. */
  flush?: boolean
  /** Full view, for Level 2, opened by the expand button or by the link #/section/id. `open` is the id that was asked for. */
  View?: (p: { open: string }) => JSX.Element
  /** Full view uses more of a wide screen. */
  wide?: boolean
  /** Further link ids that open this panel's full view. */
  alias?: string[]
}
type LockProps = { label: string; title: string; text: ReactNode; points: string[]; action: ReactNode }
/** What is locked and how to get it. */
const LockCard = ({ label, title, text, points, action }: LockProps) => (
  <section className="lock-card" aria-label={label}>
    <i aria-hidden><Lock size={20} /></i>
    <h3>{title}</h3>
    <p>{text}</p>
    <ul>{points.map((p) => <li key={p}><Check size={14} strokeWidth={2.5} aria-hidden />{p}</li>)}</ul>
    {action}
  </section>
)
/** Its children blurred and unusable, under the card. */
const Locked = ({ children, ...lock }: LockProps & { children: ReactNode }) => (
  <div className="locked">
    <div inert><DialogTools value={null}>{children}</DialogTools></div>
    <LockCard {...lock} />
  </div>
)
export const SALES = 'info@gna.energy'
/** Opens in place of an enterprise product, on every level, with the way to sales. */
export const EnterpriseDialog = ({ section, onClose }: { section: Section; onClose: () => void }) => (
  <Dialog bare title={section.label} onClose={onClose}><LockCard label="Enterprise product" title={section.label} text="Enterprise product, not part of Basic or Premium." points={section.enterprise!}
    action={<><a className="btn btn-primary" href={`mailto:${SALES}?subject=${encodeURIComponent(`GNAi enterprise enquiry: ${section.label}`)}`}><Mail size={16} aria-hidden />Contact Sales</a><small>{SALES}</small><IconButton label="Close" icon={X} onClick={() => history.back()} /></>} /></Dialog>
)
/**
 * A full view, open on Level 2. On Level 1 it is blurred and unusable, under the way to unlock it.
 * `view` is its link id, to come back to. The numbers are still in the page: with live data, the server must not send them.
 */
export function LevelTwo({ title, view, children }: { title: string; view: string; children: ReactNode }) {
  const { level } = useAccount()
  const [, id] = useHash().split('/')
  if (level === 2) return children
  return (
    <Locked label="Premium" title={title} text="This is Premium data." points={SECTIONS.find((s) => s.id === id)?.deeper ?? []}
      /* Takes the place of the dialog's own history entry, so Back returns to the page. */
      action={<Button variant="primary" icon={LockOpen} onClick={() => location.replace(`#/unlock/${id}/${view}`)}>Unlock Premium</Button>}>{children}</Locked>
  )
}

const OVERVIEW = 'overview'
/** Second row of the top bar on Level 2: the section's own page as Overview, then its full views. `value` is null on Overview, and '' on a view that is not in the menu. */
export const PageMenu = ({ value, onOpen, options }: { value: string | null; onOpen: (id: string | null) => void; options: { value: string; label: string; icon?: LucideIcon }[] }) => (
  <InDialogHeader><Segmented variant="bar" label="Pages of this section" value={value ?? OVERVIEW} onChange={(v) => onOpen(v === OVERVIEW ? null : v)} options={[{ value: OVERVIEW, label: 'Overview', icon: LayoutDashboard }, ...options]} /></InDialogHeader>
)

/** A full view: on Level 2 a page in place of its section, under the PageMenu; otherwise a dialog. */
export function FullView({ title, view, wide, titled, locks, onClose, children }: { title: string; /** Its link id. */ view: string; wide?: boolean; /** Show the title on the page too, for a view that is not in the menu. */ titled?: boolean; /** It locks its own pages on Level 1. */ locks?: boolean; onClose: () => void; children: ReactNode }) {
  const [row, setRow] = useState<HTMLElement | null>(null)
  const page = useFullPage()
  if (page) return <div className="full large"><div ref={setRow} className="filters full-row">{titled && <h2 className="full-title">{title}</h2>}</div><DialogTools value={row}>{children}</DialogTools></div>
  return <Dialog large wide={wide} title={title} onClose={onClose}>{locks ? children : <LevelTwo title={title} view={view}>{children}</LevelTwo>}</Dialog>
}

/**
 * One page per section: key figures, then every panel at once in a grid that fills the screen.
 * `areas` names panels by id. Too small for the grid, it becomes a swipe deck.
 */
export function Overview({ filters, kpis, panels, columns, areas, menu, full: shared }: { filters?: ReactNode; /** Key figures, or a strip of the page's own. */ kpis?: Kpi[] | JSX.Element; panels: OverviewPanel[]; columns: string; areas: string[]; /** The PageMenu, for Level 2. `open` is the id of the full view on screen. */ menu?: (open: string | null, setOpen: (id: string | null) => void) => ReactNode; /** One full view for every panel. `titleOf` names a page by its link id. */ full?: { titleOf: (id: string) => string | undefined; View: (p: { open: string }) => JSX.Element; locks?: boolean; /** Panels whose full view has something for Level 1. */ free?: string[] } }) {
  const page = useFullPage()
  const [open, setOpen] = useLinkedView(page)
  const { level } = useAccount()
  const shut = (id: string) => level === 1 && !shared?.free?.includes(id)
  const detail = panels.find((p) => open && (p.id === open || p.alias?.includes(open)))
  const sharedTitle = open && shared?.titleOf(open)
  const full = open && shared && sharedTitle ? <FullView key={page ? 'page' : open} title={sharedTitle} view={open} locks={shared.locks} onClose={() => setOpen(null)}><shared.View open={open} /></FullView>
    : open && detail?.View && <FullView key={open} wide={detail.wide} title={detail.title} view={open} onClose={() => setOpen(null)}><detail.View open={open} /></FullView>
  const top = page && menu?.(full ? open : null, setOpen)
  if (page && full) return <>{top}{full}</>
  const grid = { '--cols': columns.replace(/(\S+fr)/g, 'minmax(0,$1)'), '--rows': `repeat(${areas.length}, minmax(0, 1fr))`, '--areas': areas.map((a) => `"${a}"`).join(' ') } as CSSProperties
  return (
    <>
      {top}
      {filters && <div className="filters">{filters}</div>}
      {Array.isArray(kpis) ? <KpiStrip items={kpis} /> : kpis}
      <div className="overview" style={grid}>
        {panels.map((p) => (
          <div key={p.id} className="cell" style={{ gridArea: p.id }}>
            <Panel title={p.title} unit={p.unit} note={p.note} flush={p.flush} actions={(p.actions || (!page && (p.View || shared))) && <>{p.actions}{!page && (p.View || shared) && (shut(p.id) ? <Button variant="soft" icon={Lock} title="Premium" aria-label={`Full View (Premium): ${p.title}`} aria-haspopup="dialog" onClick={() => setOpen(p.id)}>Full View</Button> : <IconButton label={`View details: ${p.title}`} icon={ExternalLink} onClick={() => setOpen(p.id)} />)}</>}><FilterPlace value={null}>{p.node}</FilterPlace></Panel>
          </div>
        ))}
      </div>
      {full}
    </>
  )
}
