import { useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChartColumn } from 'lucide-react'
import { IconButton } from './controls.tsx'
import { Dialog, DialogTools } from './Dialog.tsx'
import { FilterPlace } from './Filters.tsx'

/** The chart's Filters button goes to the header of the popup. */
const Body = ({ children }: { children: ReactNode }) => <FilterPlace value={useContext(DialogTools)}><div className="oa-charts">{children}</div></FilterPlace>
/** Button for a panel's header that opens a chart in a popup. */
export function ChartPopup({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton label={`Chart: ${title}`} icon={ChartColumn} aria-haspopup="dialog" onClick={() => setOpen(true)} />
      {open && createPortal(<Dialog large title={title} onClose={() => setOpen(false)}><Body>{children}</Body></Dialog>, document.body)}
    </>
  )
}
