/**
 * The site search. Rules only, no AI: the same words always give the same results, and nothing leaves the browser.
 * `parse` reads what was typed into a plan, `search` ranks the records that fit it.
 */
export type NumKey = 'mw' | 'mu' | 'price' | 'days' | 'pct' | 'margin' | 'share' | 'change' | 'dam' | 'rtm'
export type Doc = {
  kind: string; title: string; /** Second line. */ note?: string; /** Other names of the title, as good as the title. */ alias?: string; /** Other words to find it by. */ words?: string
  /** For key:value, and found by plain words too. */ facets?: Record<string, string | null>
  /** Figures to filter and sort by. The first is what "largest" means, the first two are shown. */ nums?: Partial<Record<NumKey, number | null>>
  path: string; /** The one record to open on that page. */ target?: { kind: string; id: string }; /** Needs Level 2. */ locked?: boolean
}
export type Kind = { id: string; label: string }

/** Figures: how they read, and the words and units that mean them. */
export const NUMS: Record<NumKey, { label: string; unit: string; digits: number; words: string[] }> = {
  mw: { label: 'MW', unit: 'MW', digits: 0, words: ['mw', 'gw', 'capacity'] }, mu: { label: 'Energy', unit: 'MU', digits: 1, words: ['mu', 'volume', 'energy'] },
  price: { label: 'Price', unit: '₹/kWh', digits: 2, words: ['price', 'rate', 'tariff', 'cost', 'rs', 'rupees'] }, days: { label: 'Stock', unit: 'days', digits: 1, words: ['days', 'day'] },
  pct: { label: 'Level', unit: '%', digits: 0, words: ['pct', 'percent', '%', 'level', 'fill'] }, margin: { label: 'Margin', unit: '₹/kWh margin', digits: 3, words: ['margin'] },
  share: { label: 'Share', unit: '% share', digits: 1, words: ['share'] }, change: { label: 'Change', unit: '% change', digits: 1, words: ['change', 'growth'] },
  dam: { label: 'DAM', unit: 'DAM', digits: 2, words: ['dam'] }, rtm: { label: 'RTM', unit: 'RTM', digits: 2, words: ['rtm'] },
}
const keyOf = (word?: string) => (word ? (Object.keys(NUMS) as NumKey[]).find((k) => NUMS[k].words.includes(word)) : undefined)

type Range = { /** Without a key, the first figure of each record. */ key?: NumKey; min: number; max: number; /** The ends themselves do not count. */ open?: boolean }
export type Plan = { words: string[]; phrases: string[]; not: string[]; facets: { key: string; values: string[]; not: boolean }[]; ranges: Range[]; sort?: { key?: NumKey; dir: 1 | -1 }; top?: number }

/** Lower case, no accents, and J&K as one word. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/(?<=\b\w)&(?=\w\b)/g, '')
const tokens = (s: string) => plain(s).match(/\d+[:.]\d+|[\p{L}\p{N}]+/gu) ?? []
/** Singular, so that "plants" finds "plant". */
const stem = (w: string) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)

const FACETS = new Map(Object.entries({ type: 'kind', kind: 'kind', state: 'state', region: 'region', status: 'status', is: 'status', platform: 'platform', product: 'product', buyer: 'buyer', seller: 'seller', trader: 'trader' }))
const NOISE = new Set('a an the in of for with and or to at on from by is are was that which what who where show me my list find get give see all any every has have having latest newest recent please'.split(' '))
const NUM = '(?:₹|rs\\.?)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*(mw|gw|mu|days?|%|percent|rs|rupees)(?![a-z]))?'
const HIGH = 'top|largest|biggest|highest|most|max|maximum|costliest', LOW = 'lowest|smallest|least|min|minimum|cheapest'
const FIELD = Object.values(NUMS).flatMap((n) => n.words).filter((w) => w !== '%').join('|')

/** Reads what was typed. Whatever is not a rule stays a word to look for. */
export function parse(q: string): Plan {
  const plan: Plan = { words: [], phrases: [], not: [], facets: [], ranges: [] }
  const used = new Set<NumKey>()
  const amount = (n: string, unit?: string) => +n.replaceAll(',', '') * (unit === 'gw' ? 1000 : 1)
  const range = (field: string | undefined, unit: string | undefined, min: number, max: number, open = false) => {
    const key = keyOf(field) ?? keyOf(unit)
    if (key) used.add(key)
    plan.ranges.push({ key, min, max, open })
  }
  const compare = (field: string | undefined, op: string, n: string, unit?: string) => {
    const v = amount(n, unit), up = /^(>|above|over|more|greater|at least)/.test(op), strict = !/=|at /.test(op)
    if (op === '=') range(field, unit, v, v)
    else range(field, unit, up ? v : -Infinity, up ? Infinity : v, strict)
  }
  let s = ` ${plain(q)} `
  /** Reads a rule and takes it out of the text, unless `read` says that it is none. */
  const take = (re: RegExp, read: (...m: (string | undefined)[]) => boolean | void) => { s = s.replace(re, (all, ...m) => (read(...m) === false ? all : ' ')) }

  take(/(?<=\s)(-?)([a-z]+):("[^"]*"?|\S+)/g, (minus, key, value) => {
    const text = value!.replaceAll('"', ''), num = keyOf(key), ends = text.match(/^(\d*\.?\d*)\.\.(\d*\.?\d*)$/) ?? text.match(/^(\d+\.?\d*)-(\d+\.?\d*)$/)
    if (key === 'sort') { const k = keyOf(text.replace(/^-/, '')); if (!k) return false; plan.sort = { key: k, dir: text.startsWith('-') ? 1 : -1 }; return }
    if (num && ends) return range(key, undefined, ends[1] ? +ends[1] : -Infinity, ends[2] ? +ends[2] : Infinity)
    const facet = FACETS.get(key!), values = text.split(',').filter((v) => tokens(v).length)
    if (!facet || !values.length) return false
    plan.facets.push({ key: facet, values, not: !!minus })
  })
  take(/(?<=\s)(-|(?:not|except|without|excluding)\s+)?"([^"]*)"/g, (minus, text) => { const t = text!.trim(); if (t) (minus ? plan.not : plan.phrases).push(t) })
  // A time of day is the 15-minute block that holds it.
  const time = (h: number, m: number) => { if (h > 23 || m > 59) return false; plan.facets.push({ key: 'time', values: [`${String(h).padStart(2, '0')}:${String(m - (m % 15)).padStart(2, '0')}`], not: false }) }
  take(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/g, (h, m, half) => (+h! < 1 || +h! > 12 ? false : time((+h! % 12) + (half === 'pm' ? 12 : 0), +(m ?? 0))))
  take(/\b(\d{1,2}):(\d{2})\b/g, (h, m) => time(+h!, +m!))
  take(new RegExp(`(?:\\b(${FIELD})\\s+)?\\bbetween\\s+${NUM}\\s*(?:and|to|-)\\s*${NUM}`, 'g'), (field, a, ua, b, ub) => { const x = amount(a!, ua ?? ub), y = amount(b!, ub ?? ua); range(field, ub ?? ua, Math.min(x, y), Math.max(x, y)) })
  take(new RegExp(`(?:\\b(${FIELD})\\s*)?(>=|<=|>|<|=)\\s*${NUM}`, 'g'), (field, op, n, unit) => compare(field, op!, n!, unit))
  take(new RegExp(`(?:\\b(${FIELD})\\s+)?(?:is\\s+)?\\b(above|over|more than|greater than|at least|below|under|less than|at most)\\s+${NUM}`, 'g'), (field, op, n, unit) => compare(field, op!, n!, unit))
  take(new RegExp(`\\b(?:(${HIGH})|(${LOW}))\\b(?:\\s+(\\d{1,3})\\b(?![:.]))?(?:\\s+(${FIELD})\\b)?`, 'g'), (high, low, n, field) => {
    const key = keyOf(field) ?? (high === 'costliest' || low === 'cheapest' ? 'price' : undefined)
    if (key) used.add(key)
    plan.sort = { key, dir: high ? -1 : 1 }
    if (n && +n) plan.top = +n
  })
  take(new RegExp(`\\bby\\s+(${FIELD})\\b`, 'g'), (field) => { const key = keyOf(field)!; used.add(key); plan.sort = { key, dir: plan.sort?.dir ?? -1 } })
  take(/(?<=\s)(?:-|(?:not|except|without|excluding)\s+)([\p{L}\p{N}]+)/gu, (w) => { plan.not.push(w!) })

  const rest = tokens(s).filter((w) => !(keyOf(w) && used.has(keyOf(w)!)))
  plan.words = rest.filter((w) => !NOISE.has(w))
  // Nothing but small words: someone is still typing, or means them.
  if (!plan.words.length && !hasRules(plan)) plan.words = rest
  return plan
}
export const hasRules = (p: Plan) => !!(p.phrases.length || p.not.length || p.facets.length || p.ranges.length || p.sort)

/** Each rule of a plan in words, to show how the search was understood. */
export function explain(p: Plan): string[] {
  const n = (v: number, key?: NumKey) => `${v.toLocaleString('en-IN')}${key && key !== 'mw' ? ` ${NUMS[key].unit}` : ''}`
  const label = (key?: NumKey) => (key ? NUMS[key].label : 'Main figure')
  return [
    ...p.facets.map((f) => `${f.not ? 'not ' : ''}${f.key === 'kind' ? 'type' : f.key}: ${f.values.join(' or ')}`.replace(/^./, (c) => c.toUpperCase())),
    ...p.ranges.map((r) => {
      if (r.min === r.max) return `${label(r.key)} is ${n(r.min, r.key)}`
      if (r.max === Infinity) return `${label(r.key)} ${r.open ? 'over' : 'at least'} ${n(r.min, r.key)}`
      if (r.min === -Infinity) return `${label(r.key)} ${r.open ? 'under' : 'at most'} ${n(r.max, r.key)}`
      return `${label(r.key)} ${n(r.min)} to ${n(r.max, r.key)}`
    }),
    ...p.phrases.map((t) => `Exactly “${t}”`), ...p.not.map((t) => `Without “${t}”`),
    ...(p.sort ? [`${p.sort.dir === -1 ? 'Highest' : 'Lowest'}${p.sort.key ? ` ${NUMS[p.sort.key].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : ''} first${p.top ? `, top ${p.top}` : ''}`] : []),
  ]
}

type Entry = { doc: Doc; title: string[]; other: string[]; text: string; facets: Record<string, string[]> }
export type Index = { entries: Entry[]; /** Every word, with the number of records that have it. */ words: Map<string, number>; stems: Set<string>; kinds: Kind[] }
export function buildIndex(docs: Doc[], kinds: Kind[]): Index {
  const words = new Map<string, number>()
  const entries = docs.map((doc): Entry => {
    const kind = kinds.find((k) => k.id === doc.kind)!.label
    const title = tokens(`${doc.title} ${doc.alias ?? ''}`)
    const other = tokens([doc.note, doc.words, kind, ...Object.values(doc.facets ?? {})].filter(Boolean).join(' '))
    for (const w of new Set([...title, ...other])) words.set(w, (words.get(w) ?? 0) + 1)
    return {
      doc, title: title.map(stem), other: [...new Set(other.map(stem))], text: plain(`${doc.title} ${doc.alias ?? ''} | ${doc.note ?? ''}`),
      facets: Object.fromEntries(Object.entries({ ...doc.facets, kind: `${kind} ${doc.kind}` }).map(([k, v]) => [k, tokens(v ?? '').map(stem)])),
    }
  })
  return { entries, words, stems: new Set([...words.keys()].map(stem)), kinds }
}

/** Letters to change, add, drop or swap to turn one word into the other. */
export function distance(a: string, b: string) {
  let before: number[] = [], row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    before = row
    row = next
  }
  return row[b.length]
}
/** The word itself when any record has it, or else the nearest word that one has. */
function correct(index: Index, word: string) {
  const w = stem(word)
  if (w.length < 4 || /\d/.test(w)) return word
  for (const s of index.stems) if (s.includes(w)) return word
  const reach = w.length >= 8 ? 2 : 1
  let best = word, far = reach + 1, seen = 0
  for (const [other, n] of index.words) {
    if (Math.abs(other.length - word.length) > reach || /\d/.test(other)) continue
    const d = distance(word, other)
    if (d < far || (d === far && n > seen)) [best, far, seen] = [other, d, n]
  }
  return far <= reach ? best : word
}

const points = (e: Entry, w: string) => {
  let top = 0
  for (const t of e.title) top = Math.max(top, t === w ? 10 : t.startsWith(w) ? 7 : w.length > 2 && t.includes(w) ? 4 : 0)
  for (const t of e.other) top = Math.max(top, t === w ? 3 : t.startsWith(w) ? 2 : w.length > 2 && t.includes(w) ? 1 : 0)
  return top
}
const numOf = (d: Doc, key?: NumKey) => (key ? d.nums?.[key] : Object.values(d.nums ?? {})[0]) ?? null

export type Results = { plan: Plan; groups: { kind: Kind; docs: Doc[] }[]; total: number; fixes: [from: string, to: string][]; /** No record has every word, so these have most of them. */ loose: boolean }
export function search(index: Index, q: string): Results {
  const plan = parse(q), fixes: [string, string][] = []
  plan.words = plan.words.map((w) => { const to = correct(index, w); if (to !== w) fixes.push([w, to]); return to })
  const words = plan.words.map(stem), typed = plain(q).trim(), whole = words.length > 0 && !hasRules(plan)
  const facets = plan.facets.map((f) => ({ ...f, values: f.values.map((v) => tokens(v).map(stem)) }))
  let rows = index.entries.filter((e) =>
    facets.every((f) => f.not !== f.values.some((v) => v.every((w) => e.facets[f.key]?.some((t) => t.startsWith(w)))))
    && plan.ranges.every((r) => { const v = numOf(e.doc, r.key); return v !== null && (r.open ? v > r.min && v < r.max : v >= r.min && v <= r.max) })
    && plan.phrases.every((p) => e.text.includes(p))
    && !plan.not.some((w) => tokens(w).every((t) => points(e, stem(t)) > 1))
    && (!plan.sort || numOf(e.doc, plan.sort.key) !== null),
  ).map((e) => {
    const each = words.map((w) => points(e, w))
    return { doc: e.doc, found: each.filter(Boolean).length, score: each.reduce((a, b) => a + b, !whole ? 0 : plain(e.doc.title) === typed || plain(e.doc.alias ?? '').split(' ').includes(typed) ? 40 : e.text.startsWith(`${typed} `) ? 20 : e.text.startsWith(typed) ? 10 : 0) }
  })
  const most = rows.reduce((a, r) => Math.max(a, r.found), 0), loose = most < words.length
  rows = loose && most * 2 < words.length ? [] : rows.filter((r) => r.found === most && (most || !words.length))
  const { sort } = plan
  // Sorting is stable: equal records keep the order of their list, which is largest or latest first.
  rows.sort((a, b) => (sort ? (numOf(a.doc, sort.key)! - numOf(b.doc, sort.key)!) * sort.dir : b.score - a.score))
  const best = new Map<string, number>()
  for (const r of rows) best.set(r.doc.kind, Math.max(best.get(r.doc.kind) ?? 0, r.score))
  const groups = index.kinds.filter((k) => best.has(k.id)).sort((a, b) => best.get(b.id)! - best.get(a.id)!)
    .map((kind) => ({ kind, docs: rows.filter((r) => r.doc.kind === kind.id).map((r) => r.doc).slice(0, plan.top) }))
  return { plan, groups, total: groups.reduce((n, g) => n + g.docs.length, 0), fixes, loose: loose && rows.length > 0 }
}

/** The rest of the word being typed, from the most common word that starts with it. */
export function completion(index: Index, q: string) {
  const start = plain(q).match(/(?:^|[\s:"-])(\p{L}{2,})$/u)?.[1]
  if (!start || NOISE.has(start) || index.words.has(start)) return ''
  let best = '', seen = 0
  for (const [w, n] of index.words) if (n > seen && w.startsWith(start) && !/\d/.test(w)) [best, seen] = [w, n]
  return best.slice(start.length)
}

/** A text in parts, those that match the search marked. */
export function marks(text: string, plan: Plan): [part: string, on: boolean][] {
  const terms = [...plan.phrases, ...plan.words.map(stem)].filter(Boolean).sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!terms.length) return [[text, false]]
  return text.split(new RegExp(`((?<![\\p{L}\\p{N}])(?:${terms.join('|')}))`, 'giu')).map((part, i): [string, boolean] => [part, i % 2 === 1]).filter(([part]) => part)
}
