import { createContext, useContext, useState, type ReactNode } from 'react'
import { CalendarDays, Clock3 } from 'lucide-react'
import { blockTime } from '../lib/format.ts'
import { useBlock, usePhone } from '../lib/hooks.ts'
import { Select, type Option } from './controls.tsx'
import { InDialogHeader } from './Dialog.tsx'

/** The day and the 15-minute block (0-95) that a page is narrowed to. No date, or a null block, is all of them. */
export type When = { date: string; block: number | null }
const WhenContext = createContext<When>({ date: '', block: null })
export const useWhen = () => useContext(WhenContext)
/** The block picked, or else the running one. */
export const useShownBlock = () => { const running = useBlock(); return useWhen().block ?? running }

/** "17:00–17:15" */
export const blockHours = (b: number) => `${blockTime(b)}–${b === 95 ? '24:00' : blockTime(b + 1)}`

/** `period` is what the date selector reads while no date is picked. Without `dates` or `blocks` that selector is disabled, and its tooltip is the reason in `noDates` or `noBlocks`. */
export type Choices = { period: string; what?: string; dates?: Option<string>[]; noDates?: string; /** How many blocks there are to pick from, from the first. */ blocks?: number; allBlocks?: string; noBlocks?: string }
/** A page with its date and time block selectors, at the end of the line of tabs. Phones only get a selector that has something to pick. */
export function Narrow({ period, what = 'Date', dates, noDates, blocks, allBlocks = 'All time blocks', noBlocks, children }: Choices & { children: ReactNode }) {
  const phone = usePhone()
  const [{ date, block }, set] = useState<When>({ date: '', block: null })
  const pickers = <>
    {(dates || !phone) && <Select label={what} icon={CalendarDays} disabled={dates ? undefined : noDates} value={date} onChange={(v) => set({ date: v, block })} options={[{ value: '', label: period }, ...(dates ?? [])]} />}
    {(blocks || !phone) && <Select label="Time block" icon={Clock3} disabled={blocks ? undefined : noBlocks} value={block === null ? '' : String(block)} onChange={(v) => set({ date, block: v === '' ? null : +v })}
      options={[{ value: '', label: allBlocks }, ...Array.from({ length: blocks ?? 0 }, (_, b) => ({ value: String(b), label: `${b + 1}: ${blockHours(b)}` }))]} />}
  </>
  return (
    <WhenContext value={{ date, block }}>
      {phone ? (dates || blocks) && <div className="filters">{pickers}</div> : <InDialogHeader><div className="pages-when">{pickers}</div></InDialogHeader>}
      {children}
    </WhenContext>
  )
}
