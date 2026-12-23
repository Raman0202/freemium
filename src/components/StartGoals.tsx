import type { ReactNode } from 'react'
import { CircleCheck, type LucideIcon } from 'lucide-react'
import { Badge } from './controls.tsx'

export type StartGoal = { id: string; icon: LucideIcon; title: string; text: string; get: string[]; views: string[]; figures: { name: string; icon: LucideIcon; text: string }[] }

/** Left half of a section's start screen: pick a goal, read what it gives, then go on with a button in `children`. */
export function StartGoals({ title, text, goals, goal, onPick, children }: { title: string; text: string; goals: StartGoal[]; goal: StartGoal; onPick: (id: string) => void; children: ReactNode }) {
  return (
    <section className="start-goals" aria-labelledby="start-title">
      <div><Badge tone="soft">Get started</Badge><h2 id="start-title">{title}</h2><p>{text}</p></div>
      <div className="goals" role="group" aria-labelledby="start-title">
        {goals.map((g) => <button key={g.id} type="button" aria-pressed={g === goal} onClick={() => onPick(g.id)}><i aria-hidden><g.icon size={18} /></i><span><b>{g.title}</b>{g.text}</span></button>)}
      </div>
      <div className="brief" aria-live="polite">
        <div><h3>Outputs</h3><ul className="gets">{goal.get.map((t) => <li key={t}><CircleCheck size={16} aria-hidden />{t}</li>)}</ul></div>
        <div><h3>Result views</h3><ul className="chips">{goal.views.map((v) => <li key={v}>{v}</li>)}</ul></div>
        <div className="figures"><h3>Key parameters</h3><dl>{goal.figures.map(({ name, icon: Icon, text }) => <div key={name}><dt><i aria-hidden><Icon size={16} /></i>{name}</dt><dd>{text}</dd></div>)}</dl></div>
      </div>
      <footer>{children}</footer>
    </section>
  )
}
