import { Dialog, InDialogHeader, Select } from '../components/index.ts'
import { fmt, fmtSigned } from '../lib/format.ts'

type Value = number | string | null
export type CompareGroup = { title: string; rows: { label: string; unit?: string; digits?: number; values: [Value, Value] }[] }

/** Two traders side by side, over the page: one table, with what differs in the last column. Looks like the one of the utilities. */
export function ComparePop({ title, names, groups, options, value, onChange, onClose }: { title: string; names: [string, string]; groups: CompareGroup[]; /** Who else can be compared. */ options: { value: string; label: string }[]; value: string; onChange: (v: string) => void; onClose: () => void }) {
  const text = (v: Value, digits: number) => (v === null ? '—' : typeof v === 'number' ? fmt(v, digits) : v)
  return (
    <Dialog large title={title} onClose={onClose}>
      <InDialogHeader><Select label="Compare with" value={value} onChange={onChange} options={options} /></InDialogHeader>
      <div className="uj-compare" tabIndex={0} role="region" aria-label={title}>
        <table>
          <thead><tr><th scope="col">Figure</th><th scope="col"><i />{names[0]}</th><th scope="col"><i data-other />{names[1]}</th><th scope="col">Difference</th></tr></thead>
          {groups.map((g) => (
            <tbody key={g.title}>
              <tr><th colSpan={4} scope="rowgroup">{g.title}</th></tr>
              {g.rows.map(({ label, unit, digits = 0, values: [a, b] }) => {
                const gap = typeof a === 'number' && typeof b === 'number' ? +(+a.toFixed(digits) - +b.toFixed(digits)).toFixed(digits) : null // of the values as shown
                return <tr key={label}><th scope="row">{label}{unit && <small> {unit}</small>}</th><td>{text(a, digits)}</td><td>{text(b, digits)}</td><td>{gap === null ? '—' : gap ? fmtSigned(gap, digits) : fmt(0, digits)}</td></tr>
              })}
            </tbody>
          ))}
        </table>
      </div>
    </Dialog>
  )
}
