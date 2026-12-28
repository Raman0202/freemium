import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { usePhone, useSize } from '../lib/hooks.ts'
import { fmt, fmtSigned } from '../lib/format.ts'
import { sortRows, type Cell, type Sort } from '../lib/sort.ts'
import { RecordList } from '../mobile/kit.tsx'
import { Badge, IconButton, Meter, SearchField } from './controls.tsx'
import { Panel } from './layout.tsx'

export type Column<R> = { key: keyof R & string; label: string; unit?: string; kind?: 'text' | 'num' | 'signed' | 'badge' | 'mono'; digits?: number; /** Dot before the heading, in the colour of its series. */ color?: string; /** Its own look on wider screens. Sorting, search and CSV still use the value. */ render?: (r: R) => ReactNode; /** Bar beside the number, full at `max`. */ bar?: { max: number; color?: (r: R) => string; /** Line on the bar, on the same scale. */ mark?: (r: R) => number; /** Draw from one value to another, not from 0 to the number. */ span?: (r: R) => [number, number] } }
type Row = Record<string, Cell>

const HEAD = 42, ROW = 46, ROOMY = 52 // px, must match styles.css

const isNumber = (c: Column<never>) => c.kind === 'num' || c.kind === 'signed'
const text = (c: Column<never>, v: Cell) => (v == null || v === '' ? '—' : c.kind === 'signed' ? fmtSigned(v as number, c.digits ?? 1) : c.kind === 'num' ? fmt(v as number, c.digits ?? 0) : String(v))

function CellValue({ c, v }: { c: Column<never>; v: Cell }): ReactNode {
  if (v == null || v === '') return <span className="missing">—</span>
  if (c.kind === 'badge') return <Badge>{String(v)}</Badge>
  if (c.kind === 'signed') return <span className={(v as number) > 0 ? 'good' : (v as number) < 0 ? 'bad' : ''}>{text(c, v)}</span>
  return text(c, v)
}

type TableProps<R> = { /** For few columns: taller rows, width shared by all columns, and no pager when every row fits. */ roomy?: boolean; rows: R[]; columns: Column<R>[]; initialSort?: Sort; onOpen?: (r: R) => void; openLabel?: string; /** On phones, a row opens at once and not from a sheet of its values. */ direct?: boolean }
/** Sortable table that fits its rows to the space it is given. On phones it is a list. */
export function DataTable<R extends object>(props: TableProps<R>) {
  return usePhone() ? <RecordList {...props} columns={props.columns as unknown as Column<never>[]} /> : <FittedTable {...props} />
}

function FittedTable<R extends object>({ rows, columns, initialSort, onOpen, openLabel, roomy }: TableProps<R>) {
  const cols = columns as unknown as Column<never>[]
  const [ref, , height] = useSize<HTMLDivElement>()
  const [sort, setSort] = useState(initialSort)
  const [page, setPage] = useState(0)
  const sorted = useMemo(() => sortRows(rows, sort) as Row[], [rows, sort])

  const rowH = roomy ? ROOMY : ROW
  const fit = Math.max(1, Math.floor((height - HEAD) / rowH))
  const pages = Math.max(1, Math.ceil(sorted.length / fit))
  const at = Math.min(page, pages - 1)
  const shown = sorted.slice(at * fit, at * fit + fit)
  const first = cols[0]
  const textWidth = `${(roomy ? 24 : 100) / cols.filter((c) => !c.kind || c.kind === 'text').length}%`
  const open = onOpen as ((r: Row) => void) | undefined

  return (
    <div className="table-wrap">
      <div ref={ref} className="table-area">
        {!rows.length ? <p className="empty">No results found.</p> : !height ? null : (
          <table className={roomy ? 'roomy' : undefined}>
            <thead><tr>
              {cols.map((c) => {
                const on = sort?.key === c.key
                return (
                  <th key={c.key} className={c.kind ?? 'text'} style={!c.kind || c.kind === 'text' ? { width: textWidth } : undefined} aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className={on ? 'on' : ''} onClick={() => { setPage(0); setSort({ key: c.key, dir: on ? (-sort.dir as 1 | -1) : isNumber(c) ? -1 : 1 }) }}>
                      <span>{c.color && <i className="th-dot" style={{ background: c.color }} aria-hidden />}{c.label}{on && (sort.dir === 1 ? <ArrowUp size={11} aria-hidden /> : <ArrowDown size={11} aria-hidden />)}</span>
                      {c.unit && <small>{c.unit}</small>}
                    </button>
                  </th>
                )
              })}
              {open && <th aria-label={openLabel} />}
            </tr></thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={at * fit + i} className={open && 'clickable'} onClick={open && (() => open(r))}>
                  {cols.map((c) => <td key={c.key} className={c.kind ?? 'text'} title={c.kind === undefined ? text(c, r[c.key]) : undefined}>{c.bar && r[c.key] != null ? <Meter from={c.bar.span && (c.bar.span(r as never)[0] / c.bar.max) * 100} pct={((c.bar.span?.(r as never)[1] ?? (r[c.key] as number)) / c.bar.max) * 100} color={c.bar.color?.(r as never)} mark={c.bar.mark && (c.bar.mark(r as never) / c.bar.max) * 100}>{text(c, r[c.key])}</Meter> : c.render?.(r as never) ?? <CellValue c={c} v={r[c.key]} />}</td>)}
                  {open && <td className="open"><button type="button" aria-label={`${openLabel}: ${r[first.key]}`} onClick={(e) => { e.stopPropagation(); open(r) }}><ChevronRight size={14} aria-hidden /></button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {/* Not before the space is measured, or the pager would take the room of the last row. */}
      {height > 0 && !(roomy && pages === 1) && <Pager at={at} fit={fit} total={sorted.length} onPage={setPage} />}
    </div>
  )
}

/** Which rows are shown, and arrows to the pages before and after. */
export function Pager({ at, fit, total, onPage, label = 'Table pages' }: { at: number; fit: number; total: number; onPage: (page: number) => void; label?: string }) {
  return (
    <nav className="pager" aria-label={label}>
      <span>{total ? `${at * fit + 1}–${Math.min(total, (at + 1) * fit)} of ${total}` : '0 of 0'}</span>
      <IconButton label="Previous page" icon={ChevronLeft} disabled={at === 0} onClick={() => onPage(at - 1)} />
      <IconButton label="Next page" icon={ChevronRight} disabled={(at + 1) * fit >= total} onClick={() => onPage(at + 1)} />
    </nav>
  )
}

const csvCell = (v: Cell) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v))
function downloadCsv(name: string, cols: Column<never>[], rows: Row[], source?: string) {
  const head = cols.map((c) => csvCell(c.unit ? `${c.label} (${c.unit})` : c.label))
  // The first line travels with the file, so sample numbers are never mistaken for reported ones.
  const lines = [[csvCell(source ?? 'Sample data - not measured values')], head, ...rows.map((r) => cols.map((c) => csvCell(typeof r[c.key] === 'number' ? +(r[c.key] as number).toFixed(3) : r[c.key])))]
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map((l) => l.join(',')).join('\r\n')], { type: 'text/csv' }))
  a.download = `${name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}${source ? '' : '-sample'}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Panel + search + CSV + table: the standard way to show a record list. */
export function TablePanel<R extends object>({ title, actions, search = true, source, ...table }: Parameters<typeof DataTable<R>>[0] & { title: string; actions?: ReactNode; search?: boolean; /** Where the figures come from, for the CSV. Without it they are sample data. */ source?: string }) {
  const [q, setQ] = useState('')
  const { rows, columns } = table
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return needle ? rows.filter((r) => columns.some((c) => String((r as Row)[c.key] ?? '').toLowerCase().includes(needle))) : rows
  }, [q, rows, columns])
  return (
    <Panel flush className="table-panel" title={title} actions={<>
      {actions}
      {search && <SearchField value={q} onChange={setQ} label={`Search ${title}`} />}
      <IconButton label="Download CSV" icon={Download} onClick={() => downloadCsv(title, columns as unknown as Column<never>[], shown as Row[], source)} />
    </>}>
      <DataTable {...table} rows={shown} />
    </Panel>
  )
}
