import { fmt } from '../lib/format.ts'

export type DataRow = [label: string, value: number]
export type DataCardProps = { name: string; value: string; unit?: string; note: string; rows: DataRow[]; digits?: number; /** Value of a full bar. The largest row by default. */ full?: number }

/** One headline figure, with the figures behind it as bars. */
export function DataCard({ name, value, unit, note, rows, digits = 0, full = Math.max(...rows.map((r) => r[1])) }: DataCardProps) {
  return (
    <section className="data-card" aria-label={name}>
      <h3>{name}</h3>
      <p><strong>{value}</strong> {unit}</p>
      <p>{note}</p>
      <ul>{rows.map(([label, v]) => <li key={label}><span>{label}</span><i aria-hidden><i style={{ width: `${(v / full) * 100}%` }} /></i><b>{fmt(v, digits)}</b></li>)}</ul>
    </section>
  )
}
