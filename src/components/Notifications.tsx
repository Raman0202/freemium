import { useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { NOTE_GROUPS, type NoteGroup } from '../data/notifications.ts'
import { Badge, Button, Segmented, type Tone } from './controls.tsx'
import { InDialogHeader } from './Dialog.tsx'

const TONE: Record<NonNullable<NoteGroup['status']>, Tone> = { Critical: 'destructive', 'Below norm': 'warning', High: 'warning' }
const IDS = NOTE_GROUPS.flatMap((g) => g.notes.map((n) => n.id))
/** Rows of a category before it is opened. */
const FEW = 3

/** Which notifications have been read, kept in the browser. */
export function useRead() {
  const [read, setRead] = useState<string[]>(() => {
    try { const v: unknown = JSON.parse(localStorage.getItem('read') ?? '[]'); return Array.isArray(v) ? IDS.filter((id) => v.includes(id)) : [] } catch { return [] }
  })
  const add = (ids: string[]) => { const all = [...new Set([...read, ...ids])]; setRead(all); localStorage.setItem('read', JSON.stringify(all)) }
  return { read, add, unread: IDS.length - read.length }
}

/** All notifications by category: alerts, then auctions. Opening one marks it as read and goes to the page behind it. */
export function Notifications({ read, unread, add, onGo }: ReturnType<typeof useRead> & { onGo: (path: string) => void }) {
  const [kind, setKind] = useState<'all' | NoteGroup['kind']>('all')
  const [open, setOpen] = useState<string[]>([])
  const count = (k: NoteGroup['kind']) => NOTE_GROUPS.reduce((n, g) => n + (g.kind === k ? g.notes.length : 0), 0)
  return (
    <div className="notes">
      <InDialogHeader><Button variant="ghost" icon={CheckCheck} disabled={!unread} onClick={() => add(IDS)}>Mark all as read</Button></InDialogHeader>
      <Segmented label="Notifications" value={kind} onChange={setKind} options={[{ value: 'all', label: `All ${IDS.length}` }, { value: 'alert', label: `Alerts ${count('alert')}` }, { value: 'auction', label: `Auctions ${count('auction')}` }]} />
      {NOTE_GROUPS.filter((g) => kind === 'all' || g.kind === kind).map((g) => {
        const all = open.includes(g.id)
        return (
          <section key={g.id} data-status={g.status} aria-label={g.label}>
            <header><h3>{g.label}</h3>{g.rule && <small>{g.rule}</small>}{g.status && <Badge tone={TONE[g.status]}>{g.status}</Badge>}</header>
            <ul>{(all ? g.notes : g.notes.slice(0, FEW)).map((n) => (
              <li key={n.id}><button type="button" data-unread={!read.includes(n.id) || undefined} onClick={() => { add([n.id]); onGo(g.path) }}>
                <b>{n.name}</b><strong>{n.value}</strong><small>{n.text}</small>{!read.includes(n.id) && <span className="sr">Unread</span>}
              </button></li>
            ))}</ul>
            {g.notes.length > FEW && <button type="button" className="notes-more" aria-expanded={all} onClick={() => setOpen(all ? open.filter((id) => id !== g.id) : [...open, g.id])}>{all ? 'Show less' : `Show all ${g.notes.length}`}</button>}
          </section>
        )
      })}
    </div>
  )
}
