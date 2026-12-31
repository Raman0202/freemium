import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUp, ArrowUpLeft, CalendarClock, Moon, PanelLeft, Plus, Search, SquarePen, Sun, Sunrise, X, Zap } from 'lucide-react'
import { IconButton } from '../components/index.ts'
import { useLinkedView, useNow, usePhone } from '../lib/hooks.ts'
import { FILE_RULE, FILE_TYPES, fileAllowed, MAX, plain } from '../lib/security.ts'
import { RingMark } from '../mobile/ring.tsx'
import { SECTIONS } from '../nav.ts'

export const TOPICS = SECTIONS.find((s) => s.id === 'vidyut')!.views
const HINT: Record<string, string> = {
  market: 'Ask about DAM and RTM prices, volumes or bids…', banking: 'Ask about banking rules and charges by state…',
  'landed-cost': 'Ask for landed cost by state, voltage and source…', documents: 'Attach a document, or ask about a regulation…',
}
const EXAMPLES: Record<string, string[]> = {
  market: ['What was the average DAM price last week?', 'Which block had the highest MCP yesterday?', 'Compare DAM and RTM prices for the evening peak'],
  banking: ['What are the banking charges in Karnataka?', 'Which states allow monthly banking for solar?', 'How is banked energy settled at year end?'],
  'landed-cost': ['Landed cost of solar in Gujarat at 66 kV', 'Compare open access charges in Maharashtra and Tamil Nadu', 'How much does cross-subsidy surcharge add in Haryana?'],
  documents: ['Summarise the attached tariff order', 'List the open access charges in this regulation', 'What changed from the previous order?'],
}
type Chat = { id: number; when: string; questions: string[] }
// Sample data only: load from the chat service once it exists.
const CHATS: Chat[] = [
  { id: 1, when: 'Previous 7 days', questions: ['Average DAM price last week'] },
  { id: 2, when: 'Previous 7 days', questions: ['Highest MCP yesterday'] },
  { id: 3, when: 'Previous 30 days', questions: ['Landed cost of solar in Gujarat'] },
  { id: 4, when: 'Previous 30 days', questions: ['Banking charges in Karnataka'] },
  { id: 5, when: 'Older', questions: ['Compare DAM and RTM evening prices'] },
]
const REPLY = 'This is a design preview. Vidyut AI is not connected yet, so there is no answer to show.'

const PROMPTS = Object.values(EXAMPLES).map(([first]) => first)
/** Question typed in the bar on another page. The chat page opens with it. */
let asked = ''

export function Greeting({ name, mark }: { name: string; /** Show the time of day as an icon. */ mark?: boolean }) {
  const hour = Number(new Date(useNow()).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }))
  const [part, Icon] = hour < 12 ? ['Morning', Sunrise] as const : hour < 17 ? ['Afternoon', Sun] as const : ['Evening', Moon] as const
  return <h2>{mark && <i aria-hidden><Icon size={24} /></i>}Good {part}, <span>{name}</span></h2>
}

export function Vidyut({ account }: { account: { initials: string; name: string } }) {
  const phone = usePhone()
  const [topic, setTopic] = useLinkedView()
  const [side, setSide] = useState(!phone)
  const [dark, setDark] = useState(false)
  const [chats, setChats] = useState(() => (asked ? [{ id: CHATS.length + 1, when: 'Today', questions: [asked] }, ...CHATS] : CHATS))
  const [at, setAt] = useState<number | 'scheduled' | null>(() => (asked ? CHATS.length + 1 : null))
  const [find, setFind] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [file, setFile] = useState(''), [refused, setRefused] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const about = topic && EXAMPLES[topic] ? topic : 'market'
  const chat = chats.find((c) => c.id === at)
  const shown = chats.filter((c) => c.questions[0].toLowerCase().includes((find ?? '').trim().toLowerCase()))

  useEffect(() => { asked = '' }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [chat])

  const attach = (f?: File) => { if (!f) return; const ok = fileAllowed(f); setRefused(!ok); setFile(ok ? plain(f.name) : ''); if (!ok) picker.current!.value = '' }
  const clearFile = () => { setFile(''); setRefused(false); if (picker.current) picker.current.value = '' }
  const show = (to: number | 'scheduled' | null) => { setAt(to); setText(''); clearFile(); if (phone) setSide(false) }
  const send = (e?: FormEvent) => {
    e?.preventDefault()
    const q = [text.trim(), file && `[${file}]`].filter(Boolean).join(' ')
    if (!q) return
    if (chat) setChats(chats.map((c) => (c === chat ? { ...c, questions: [...c.questions, q] } : c)))
    else {
      const id = Math.max(...chats.map((c) => c.id)) + 1
      setChats([{ id, when: 'Today', questions: [q] }, ...chats])
      setAt(id)
    }
    setText('')
    clearFile()
  }

  const composer = (
    <form className="v-ask" onSubmit={send}>
      <textarea ref={input} maxLength={MAX.chat} rows={chat ? 1 : 2} value={text} aria-label="Ask Vidyut AI" placeholder={chat ? 'Ask a follow-up…' : topic ? HINT[about] : 'Ask Vidyut about prices, banking, landed cost…'}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
      <div>
        <input ref={picker} type="file" accept={FILE_TYPES.join()} hidden onChange={(e) => attach(e.target.files?.[0])} />
        <IconButton label="Attach a file" icon={Plus} onClick={() => picker.current!.click()} />
        {file && <span className="v-file"><span>{file}</span><button type="button" aria-label={`Remove ${file}`} onClick={clearFile}><X size={14} aria-hidden /></button></span>}
        {refused && <small role="alert">{FILE_RULE}</small>}
        <button type="submit" className="v-send" aria-label="Send" disabled={!text.trim() && !file}><ArrowUp size={18} aria-hidden /></button>
      </div>
    </form>
  )

  return (
    <div className="vidyut" data-dark={dark || undefined}>
      {side && (
        <aside className="v-side" aria-label="Chats">
          <header><i aria-hidden><Zap size={18} /></i><p><b>Vidyut <span>AI</span></b><small>by GNA Energy</small></p><IconButton label="Hide sidebar" icon={PanelLeft} onClick={() => setSide(false)} /></header>
          <button type="button" className="v-item v-new" onClick={() => { show(null); setTopic(null) }}><SquarePen size={17} aria-hidden />New chat</button>
          {find === null
            ? <button type="button" className="v-item" onClick={() => setFind('')}><Search size={17} aria-hidden />Search chats</button>
            : <div className="v-item v-find"><Search size={17} aria-hidden /><input autoFocus maxLength={MAX.search} value={find} placeholder="Search chats" aria-label="Search chats" onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setFind(null)} /><button type="button" aria-label="Close search" onClick={() => setFind(null)}><X size={15} aria-hidden /></button></div>}
          <button type="button" className="v-item" aria-current={at === 'scheduled' || undefined} onClick={() => show('scheduled')}><CalendarClock size={17} aria-hidden />Scheduled</button>
          <nav aria-label="Chat history">
            {[...new Set(shown.map((c) => c.when))].map((when) => (
              <section key={when}><h3>{when}</h3>{shown.filter((c) => c.when === when).map((c) => <button key={c.id} type="button" className="v-item" title={c.questions[0]} aria-current={c === chat || undefined} onClick={() => show(c.id)}><span>{c.questions[0]}</span></button>)}</section>
            ))}
            {!shown.length && <p>No chats found.</p>}
          </nav>
          <footer><i className="avatar" aria-hidden>{account.initials}</i><b>{account.name}</b></footer>
        </aside>
      )}
      <section className="v-main" aria-label="Vidyut AI chat">
        <div className="v-tools">
          {!side && <IconButton label="Show sidebar" icon={PanelLeft} onClick={() => setSide(true)} />}
          <IconButton className="v-theme" label={dark ? 'Light theme' : 'Dark theme'} icon={dark ? Sun : Moon} onClick={() => setDark(!dark)} />
        </div>
        {at === 'scheduled' ? (
          <div className="v-home"><h2>Scheduled</h2><p>No scheduled questions yet.</p></div>
        ) : chat ? (
          <>
            <div className="v-log" role="log" aria-label="Messages">
              {chat.questions.map((q, i) => <div key={i}><p className="v-q">{q}</p><p className="v-a"><i aria-hidden><Zap size={15} /></i>{REPLY}</p></div>)}
              <span ref={end} />
            </div>
            {composer}
          </>
        ) : (
          <div className="v-home">
            {phone && <RingMark><Zap size={30} /></RingMark>}
            <Greeting name={account.name} />
            <p>Ask about power markets, banking, landed cost or regulations.</p>
            {composer}
            <div className="v-topics" role="group" aria-label="Topic">{TOPICS.map((t) => <button key={t.id} type="button" aria-pressed={t.id === about} onClick={() => { setTopic(t.id); if (!phone) input.current?.focus() }}><t.icon size={15} aria-hidden />{t.label}</button>)}</div>
            <ul key={about} className="v-examples" aria-label="Example questions">{EXAMPLES[about].map((q) => <li key={q}><button type="button" onClick={() => { setText(q); input.current?.focus() }}><span>{q}</span><ArrowUpLeft size={16} aria-hidden /></button></li>)}</ul>
          </div>
        )}
      </section>
    </div>
  )
}

/** An example question from each topic, one after the other. It holds still under the pointer or the cursor, and for reduced motion. */
function Prompts() {
  const [at, setAt] = useState(0), box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => { if (!box.current?.closest('form')?.matches(':hover, :focus-within')) setAt((i) => (i + 1) % PROMPTS.length) }, 4000)
    return () => clearInterval(timer)
  }, [])
  return <span ref={box} className="v-prompt" aria-hidden><span key={at}>{PROMPTS[at]}</span></span>
}
/** Round button in the bottom right corner that opens Vidyut AI from any page. As a `bar` it widens to take a question; `docked`, that bar is part of a row and not over the page. */
export function VidyutButton({ bar, docked }: { bar: boolean; docked?: boolean }) {
  const [text, setText] = useState('')
  const ask = (e: FormEvent) => {
    e.preventDefault()
    asked = bar ? text.trim() : ''
    location.hash = '#/vidyut'
  }
  const label = bar && text.trim() ? 'Ask VidyutAI' : 'Open Vidyut AI'
  return (
    <form className={docked ? 'v-fab bar docked' : bar ? 'v-fab bar' : 'v-fab'} onSubmit={ask}>
      {docked && <b className="v-name" aria-hidden><i><Zap size={12} /></i><span>Vidyut AI</span></b>}
      {docked && !text && <Prompts />}
      <input value={text} maxLength={MAX.ask} inert={!bar} placeholder={docked ? undefined : 'Ask VidyutAI'} aria-label="Ask VidyutAI" autoComplete="off" onChange={(e) => setText(e.target.value)} />
      <button type="submit" aria-label={label} title={label}>{docked ? 'Ask' : <Zap size={20} aria-hidden />}</button>
    </form>
  )
}

/** Vidyut AI on the landing page: its topics as links. */
export const VidyutPreview = () => (
  <div className="v-preview">
    <i aria-hidden><Zap size={28} /></i>
    <p>What would you like to ask about?</p>
    <div className="v-topics">{TOPICS.map((t) => <a key={t.id} href={`#/vidyut/${t.id}`}><t.icon size={15} aria-hidden />{t.label}</a>)}</div>
  </div>
)
