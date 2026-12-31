import { useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useCompact, usePhone } from '../lib/hooks.ts'
import { PhoneBody } from '../mobile/kit.tsx'
import { KpiStrip, Segmented, type Kpi } from './controls.tsx'
import { DialogTools } from './Dialog.tsx'
import { FilterPlace } from './Filters.tsx'

export function Panel({ title, unit, note, actions, children, flush, className = '' }: { title: string; /** Unit of every figure in the panel, after the title. */ unit?: string; /** Main finding, beside the title. */ note?: string; actions?: ReactNode; children: ReactNode; flush?: boolean; className?: string }) {
  const [place, setPlace] = useState<HTMLElement | null>(null) // the charts inside put their filters here
  return (
    <section className={`panel ${className}`} aria-label={title}>
      <header><h2>{title}{unit && <small>({unit})</small>}</h2>{note && <p className="panel-note">{note}</p>}<div ref={setPlace} className="panel-actions">{actions}</div></header>
      <div className={flush ? 'panel-body flush' : 'panel-body'}><FilterPlace value={place}>{children}</FilterPlace></div>
    </section>
  )
}

export type Pane = { id: string; label: string; node: ReactNode }
/**
 * Standard page body: optional filters, KPI strip, then panes side by side.
 * When the screen is too small for that, panes become a toggle, so the page never scrolls.
 * Phones get PhoneBody instead: one scrolling column.
 */
export function PageBody({ filters, filtersInHeader, filtersBelow, kpis, kpiRows, top, panes, columns = '5fr 7fr' }: { filters?: ReactNode; /** Put the filters beside the dialog title where there is room. */ filtersInHeader?: boolean; /** Put the filters under the key figures. */ filtersBelow?: boolean; kpis: Kpi[]; /** 2 puts each figure's note under its value. */ kpiRows?: 1 | 2; /** Under the key figures, over the panes. */ top?: ReactNode; panes: Pane[]; columns?: string }) {
  const compact = useCompact()
  const phone = usePhone()
  const [active, setActive] = useState(panes[0].id)
  const current = panes.find((p) => p.id === active) ?? panes[0]
  const toggle = compact && panes.length > 1
  const tools = useContext(DialogTools)
  const inHeader = filtersInHeader && !compact
  if (phone) return <PhoneBody filters={filters} filtersBelow={filtersBelow} kpis={kpis} panes={panes} />
  const figures = kpis.length > 0 && <KpiStrip items={kpis} twoRows={kpiRows === 2} />
  return (
    <>
      {inHeader && tools && createPortal(filters, tools)}
      {filtersBelow && figures}
      {((filters && !inHeader) || toggle) && (
        <div className="filters">
          {filters}
          {toggle && <Segmented label="Panel" value={current.id} onChange={setActive} options={panes.map((p) => ({ value: p.id, label: p.label }))} />}
        </div>
      )}
      {!filtersBelow && figures}
      {top}
      <div className="panes" style={{ gridTemplateColumns: compact || panes.length === 1 ? 'minmax(0,1fr)' : columns.replace(/(\S+fr)/g, 'minmax(0,$1)') }}>
        {compact ? <div key={current.id} className="pane">{current.node}</div> : panes.map((p) => <div key={p.id} className="pane">{p.node}</div>)}
      </div>
    </>
  )
}
