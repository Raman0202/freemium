import { useState } from 'react'
import { Info } from 'lucide-react'
import { Dialog } from './Dialog.tsx'

/** Change these with the data: they say where src/data comes from. */
const SOURCES = [
  ['Open Access Summary, Sellers and Buyers', 'Schedules from the open access workbook, 1 to 30 Dec 2026. A fixed copy, not live.'],
  ['Other market figures', 'GNAi Power Markets overview, 1 to 10 Dec 2026. A fixed copy, not live.'],
  ['All other figures', 'Sample data for this preview, not live.'],
  ['Map outlines', 'india-maps-data on GitHub.'],
]

/** The strip at the bottom of every page. */
export function SourceStrip() {
  const [open, setOpen] = useState(false)
  return (
    <footer className="strip">
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}><Info size={14} aria-hidden />Source</button>
      <p>Powered by <a href="https://gna.energy" target="_blank" rel="noreferrer">GNA Energy</a></p>
      {open && <Dialog title="Source" onClose={() => setOpen(false)}><dl className="strip-list">{SOURCES.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl></Dialog>}
    </footer>
  )
}
