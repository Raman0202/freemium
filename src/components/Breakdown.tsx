import { fmt, sum } from '../lib/format.ts'
import { RAMP } from './IndiaMap.tsx'

export type Part = [label: string, value: number, color?: string]

/** The parts of a total as one strip, each with its value and share. Without colours of their own, the parts go from dark to light. */
export function Breakdown({ name, note, unit, parts }: { name: string; note?: string; unit: string; parts: Part[] }) {
  const total = sum(parts.map((p) => p[1]))
  const color = (p: Part, i: number) => p[2] ?? RAMP[Math.max(0, RAMP.length - 1 - i)]
  return (
    <section className="mix" aria-label={name}>
      <p><b>{name}</b>{note}</p>
      <div aria-hidden>{parts.map((p, i) => <i key={p[0]} title={p[0]} style={{ flexGrow: p[1], background: color(p, i) }} />)}</div>
      <ul>{parts.map((p, i) => <li key={p[0]}><i aria-hidden style={{ background: color(p, i) }} /><span>{p[0]}</span><b>{fmt(p[1])} <small>{unit}</small></b><em>{fmt((p[1] / total) * 100, 1)}%</em></li>)}</ul>
    </section>
  )
}
