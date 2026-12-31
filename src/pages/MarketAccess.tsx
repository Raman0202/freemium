import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarDays, ChartColumn, ChartLine } from 'lucide-react'
import { BarList, BlockPicker, Button, C, Chart, Dialog, FilterButton, FilterTicks, IconButton, InBarEnd, InDialogHeader, KpiStrip, PageBody, Panel, Picker, Segmented, TablePanel, type Column, type Kpi, type Pane, type Span } from '../components/index.ts'
import { REGION_NAME, type Region } from '../data/index.ts'
import * as o from '../data/open-access.ts'
import { spanHours, spanOf, allBut, type Mode } from '../lib/blocks.ts'
import { filterRows, type Filter, type Picks } from '../lib/filters.ts'
import { blockTime, fmt, sum } from '../lib/format.ts'
import { useMedia, usePhone } from '../lib/hooks.ts'
import { StatGrid } from '../mobile/kit.tsx'
import { REGION_COLOR } from './Supply.tsx'

type Side = o.Side
const WORD = { seller: { one: 'Seller', many: 'sellers', done: 'Sold', end: 'Bought by' }, buyer: { one: 'Buyer', many: 'buyers', done: 'Bought', end: 'Sold by' } }
const share = (part: number, of: number) => (of ? (part / of) * 100 : 0)
const small = (v: number) => (v < 10 ? 2 : v < 1000 ? 1 : 0)
const day = (iso: string, year = true) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' })
const RegionTag = ({ id }: { id: string }) => <span className="region-tag" title={REGION_NAME[id as Region] ?? id} style={{ '--c': REGION_COLOR[id as Region] ?? C[4] } as CSSProperties}>{id}</span>
const TypeTag = ({ id }: { id: string }) => <span className="venue" title={o.TYPES[id].hours} style={{ '--c': o.TYPES[id].color } as CSSProperties}>{id}</span>

/* ---------- What is picked. One choice for the three pages, like the linked buttons of the workbook. ---------- */
type Choice = { picks: Picks; span: Span | null; mode: Mode }
const START: Choice = { picks: { date: [o.LAST_FULL] }, span: null, mode: 'overlap' }
let kept = START
function useChoice() {
  const [choice, set] = useState(kept)
  return [choice, (c: Partial<Choice>) => set((kept = { ...kept, ...c }))] as const
}
/** The runs of the dates picked. The last ones stay on screen while others load. */
function useRuns(dates: string[]) {
  const key = dates.join()
  const [got, setGot] = useState<{ key: string; days: number; runs: o.Run[] } | null>(null), [failed, setFailed] = useState(''), [again, setAgain] = useState(0)
  useEffect(() => {
    let on = true
    setFailed('')
    const all = key.split(',')
    Promise.all(all.map(o.loadDay)).then((days) => { if (on) setGot({ key, days: all.length, runs: days.flat() }) }, () => { if (on) setFailed(key) })
    return () => { on = false }
  }, [key, again])
  return { got, busy: got?.key !== key && failed !== key, failed: failed === key, retry: () => setAgain((n) => n + 1) }
}

const Ticks = ({ close, clear = 'Clear', ...ticks }: Parameters<typeof FilterTicks>[0] & { close: () => void; clear?: string }) => (
  <div className="filter-list oa-ticks"><FilterTicks {...ticks} /><footer>{ticks.value.length > 0 && <button type="button" onClick={() => ticks.onChange([])}>{clear}</button>}<Button variant="primary" onClick={close}>Done</Button></footer></div>
)
const DATE_OPTIONS = o.DATES.map(([value, count]) => ({ value, count, label: day(value) + (value === o.PROVISIONAL ? ', part day' : '') })).reverse()

/** Everything a page needs: its filter bar, and the runs of each side that pass. */
function useAccess(own: Filter<o.Run>[]) {
  const phone = usePhone()
  const [{ picks, span, mode }, set] = useChoice()
  const dates = picks.date?.length ? picks.date : o.DATES.map(([d]) => d), { got, busy, failed, retry } = useRuns(dates)
  const picked = useMemo(() => (span ? spanOf(span.from, span.to) : null), [span]), blocks = useMemo(() => (picked && mode === 'exclude' ? allBut(picked) : picked), [picked, mode])
  const runs = useMemo(() => (got ? (picked ? o.matching(got.runs, picked, mode) : got.runs) : []), [got, picked, mode])
  const lists = useMemo(() => {
    const of = (side: Side) => { const rows = o.sideOf(runs, side), filters = [...o.COMMON, ...own.filter((f) => f.id.startsWith(side))]; return { rows, filters, runs: filterRows(rows, filters, picks) } }
    return { seller: of('seller'), buyer: of('buyer') }
  }, [runs, picks, own])
  const pick = (id: string, v: string[]) => set({ picks: { ...kept.picks, [id]: v } })
  const dateText = dates.length === o.DATES.length ? 'All dates' : dates.length === 1 ? day(dates[0]) : `${dates.length} dates`
  const date = <Picker label="Date" icon={CalendarDays} on text={dateText}>{(close) => <Ticks label="Date" options={DATE_OPTIONS} value={picks.date ?? []} onChange={(v) => pick('date', v)} close={close} clear="All dates" />}</Picker>
  const time = <BlockPicker span={span} mode={mode} start={START.mode} onChange={(s, m) => set({ span: s, mode: m })} />
  const filters = [...o.COMMON, ...own], only = (['seller', 'buyer'] as const).filter((s) => own.some((f) => f.side === s)), rows = only.length === 1 ? lists[only[0]].rows : runs
  const change = (v: Picks) => set({ picks: { ...v, date: kept.picks.date } }) // "Clear all" is for the filters, not for the date
  const buttons = <><FilterButton title="this page" rows={rows} filters={filters} picks={picks} onChange={change} />{date}{time}</>
  const bar = phone ? <div className="oa-pick">{buttons}</div> : <InBarEnd><div className="pages-when">{buttons}</div></InBarEnd>
  const wait = failed ? <p className="empty" role="alert">The schedules could not be loaded. <Button onClick={retry}>Try again</Button></p> : !got ? <p className="empty">Loading…</p> : null
  const notes = [picks.date?.includes(o.PROVISIONAL) || !picks.date?.length ? `${day(o.PROVISIONAL)} is a part day, so its figures will still change.` : '', (got?.days ?? 1) > 1 ? 'MW figures are for the average day of the dates picked.' : ''].filter(Boolean).join(' ')
  return { bar, wait, busy: busy && !!got, blocks, days: got?.days ?? 1, dateText, notes, runs: { seller: lists.seller.runs, buyer: lists.buyer.runs } }
}
type Access = ReturnType<typeof useAccess>

/** The totals of one side. MW is that of the average day picked. */
function totalsOf(runs: o.Run[], side: Side, days: number) {
  const load = o.loadOf(runs), energy = o.energyOf(load), names = o.groupBy(runs, (r) => r[side]), exchange = sum(o.groupBy(runs.filter((r) => r.segment === 'Power Exchange'), (r) => r.segment).map((g) => g.energy))
  const mw = load.map((v) => v / days), peak = Math.max(...mw)
  return { load, mw, energy, names, exchange, peak, peakAt: mw.indexOf(peak), top5: sum(names.slice(0, 5).map((g) => g.energy)) }
}
type Totals = ReturnType<typeof totalsOf>
const split = (t: Totals) => `${fmt(t.exchange, 1)} exchange, ${fmt(t.energy - t.exchange, 1)} bilateral`
const inBlocks = (t: { load: number[] }, blocks: number[] | null) => blocks && `${fmt(o.energyOf(t.load, blocks), 1)} MU in the blocks`
const peakKpi = (t: Totals, side: Side): Kpi => ({ label: `Peak ${WORD[side].done.toLowerCase()} block`, value: t.energy ? fmt(t.peak) : '—', unit: 'MW', sub: t.energy ? `${blockTime(t.peakAt)}–${t.peakAt === 95 ? '24:00' : blockTime(t.peakAt + 1)}` : undefined })
const maxOf = (load: number[], days: number) => Math.max(...load) / days

/* ---------- Charts: only in popups ---------- */
/** MW in each block, one line for each `load`. */
const BlockChart = ({ label, lines, blocks }: { label: string; lines: { name: string; mw: number[] }[]; blocks: number[] | null }) => (
  <Chart label={label} unit="MW" x="block" marks={blocks} data={Array.from({ length: 96 }, (_, b) => ({ block: b + 1, title: `Block ${b + 1}, ${spanHours(b, b)}`, ...Object.fromEntries(lines.map((l, i) => [`l${i}`, l.mw[b]])) }))}
    series={lines.map((l, i) => ({ key: `l${i}`, name: l.name, color: C[i], type: lines.length > 1 ? 'line' as const : 'soft' as const }))} />
)
type ChartId = 'seller' | 'buyer' | 'regions' | 'india'
function Charts({ start, a, totals, onClose }: { start: ChartId; a: Access; totals: Record<Side, Totals>; onClose: () => void }) {
  const [at, setAt] = useState(start)
  const side = at === 'buyer' ? 'buyer' : 'seller', top = totals[side].names.slice(0, 5)
  return (
    <Dialog large title="Charts" kind={a.dateText} onClose={onClose}>
      <InDialogHeader><Segmented label="Chart" value={at} onChange={setAt} options={[{ value: 'seller', label: 'Top sellers' }, { value: 'buyer', label: 'Top buyers' }, { value: 'regions', label: 'Regions' }, { value: 'india', label: 'All India' }]} /></InDialogHeader>
      <div className="oa-charts" key={at}>
        {at === 'india' ? <Panel title="All India volume sold, by block"><BlockChart label="All India volume sold in each block" lines={[{ name: 'Sold', mw: totals.seller.mw }]} blocks={a.blocks} /></Panel>
          : at === 'regions' ? <Panel title="Volume by region"><Chart label="Volume sold and bought in each region" unit="MU" digits={1} x="region" data={regionsOf(a)} series={[{ key: 'sold', name: 'Sold', color: C[0], type: 'bar' }, { key: 'bought', name: 'Bought', color: C[1], type: 'bar' }]} /></Panel>
          : <Panel title={`Top 5 ${WORD[side].many}, by block`}><BlockChart label={`Top 5 ${WORD[side].many} in each block`} lines={top.map((g) => ({ name: g.key, mw: g.load.map((v) => v / a.days) }))} blocks={a.blocks} /></Panel>}
      </div>
    </Dialog>
  )
}
/** One seller or buyer, within the filters. */
function Party({ side, name, a, total, onClose }: { side: Side; name: string; a: Access; total: number; onClose: () => void }) {
  const phone = usePhone(), runs = a.runs[side].filter((r) => r[side] === name)
  const t = totalsOf(runs, side, a.days), first = runs[0], other = side === 'seller' ? 'buyer' : 'seller'
  const bars = (title: string, of: (r: o.Run) => string, color?: (k: string) => string) => <Panel title={title}><BarList unit="MU" digits={small} total={t.energy} items={o.groupBy(runs, of).slice(0, 6).map((g) => ({ label: g.key, value: g.energy, color: color?.(g.key) }))} /></Panel>
  const dates = o.groupBy(runs, (r) => r.date).sort((x, y) => x.key.localeCompare(y.key))
  const kpis: Kpi[] = [
    { label: `${WORD[side].done}, ${a.dateText}`, value: fmt(t.energy, small(t.energy)), unit: 'MU', sub: `${fmt(share(t.energy, total), 1)}% of all ${WORD[side].many}` }, ...(a.blocks ? [{ label: 'In the blocks picked', value: fmt(o.energyOf(t.load, a.blocks), 2), unit: 'MU' }] : []),
    peakKpi(t, side), { label: 'Through exchanges', value: fmt(share(t.exchange, t.energy), 1), unit: '%', sub: `${fmt(t.exchange, small(t.exchange))} MU` }, { label: 'State', value: first?.[`${side}State`] ?? '—', sub: first && (REGION_NAME[first[`${side}Region`] as Region] ?? first[`${side}Region`]) },
  ]
  const cards = (
    <>
      <Panel className="wide" title={a.days > 1 ? 'MW in each block, average day' : 'MW in each block'}><BlockChart label={`${name}, MW in each block`} lines={[{ name: WORD[side].done, mw: t.mw }]} blocks={a.blocks} /></Panel>
      {dates.length > 1 && <Panel className="wide" title="Energy each day"><Chart label="Energy each day" unit="MU" digits={2} x="day" data={dates.map((g) => ({ day: day(g.key, false), energy: g.energy }))} series={[{ key: 'energy', name: WORD[side].done, color: C[1], type: 'bar' }]} /></Panel>}
      {bars('Trader / Exchange', (r) => r.trader)}{bars(WORD[side].end, (r) => r[other])}{bars('Power type', (r) => r.type, (k) => o.TYPES[k].color)}{bars('Market', (r) => r.market)}
    </>
  )
  return (
    <Dialog side title={name} kind={WORD[side].one} onClose={onClose}>
      {phone ? <div className="m-stack"><StatGrid items={kpis} />{cards}</div> : <><KpiStrip items={kpis} twoRows /><div className="detail"><div className="detail-cards">{cards}</div></div></>}
    </Dialog>
  )
}

/* ---------- Summary: the Dashboard sheet ---------- */
const REGIONS = ['NR', 'WR', 'SR', 'ER', 'NER', 'Unknown']
const energies = (runs: o.Run[], of: (r: o.Run) => string) => new Map(o.groupBy(runs, of).map((g) => [g.key, g.energy]))
/** Sold and bought for each value, in the order given. A value with neither is left out where it is not one of the usual ones. */
function sidesOf(a: Access, keys: string[], sold: (r: o.Run) => string, bought = sold) {
  const s = energies(a.runs.seller, sold), b = energies(a.runs.buyer, bought)
  return keys.map((key) => ({ key, sold: s.get(key) ?? 0, bought: b.get(key) ?? 0 })).filter((r) => r.key !== 'Unknown' || r.sold || r.bought)
}
const regionsOf = (a: Access) => sidesOf(a, REGIONS, (r) => r.sellerRegion, (r) => r.buyerRegion).map((r) => ({ ...r, region: REGION_NAME[r.key as Region] ?? r.key }))
const TwoSides = ({ head, rows, tag }: { head: string; rows: { key: string; sold: number; bought: number }[]; tag?: (key: string) => ReactNode }) => (
  <div className="chart"><table className="market-table oa-table">
    <thead><tr><th>{head}</th><th>Sold, MU</th><th>Bought, MU</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.key}><th scope="row">{tag?.(r.key) ?? r.key}</th><td><b>{fmt(r.sold, 1)}</b></td><td><b>{fmt(r.bought, 1)}</b></td></tr>)}</tbody>
    <tfoot><tr><th scope="row">Total</th><td>{fmt(sum(rows.map((r) => r.sold)), 1)}</td><td>{fmt(sum(rows.map((r) => r.bought)), 1)}</td></tr></tfoot>
  </table></div>
)
function TopFive({ side, t, days, onOpen }: { side: Side; t: Totals; days: number; onOpen: (name: string) => void }) {
  if (!t.names.length) return <p className="empty">No results found.</p>
  return (
    <div className="chart"><table className="market-table oa-table">
      <thead><tr><th>{WORD[side].one}</th><th>Region</th><th>MU</th><th>Share</th><th>Peak MW</th></tr></thead>
      <tbody>{t.names.slice(0, 5).map((g) => <tr key={g.key}><th scope="row"><button type="button" onClick={() => onOpen(g.key)}>{g.key}</button></th><td><RegionTag id={g.runs[0][`${side}Region`]} /></td><td><b>{fmt(g.energy, 1)}</b></td><td>{fmt(share(g.energy, t.energy), 1)}%</td><td>{fmt(maxOf(g.load, days))}</td></tr>)}</tbody>
      <tfoot><tr><th scope="row">Top 5</th><td /><td>{fmt(t.top5, 1)}</td><td>{fmt(share(t.top5, t.energy), 1)}%</td><td /></tr><tr><th scope="row">All {WORD[side].many}</th><td /><td>{fmt(t.energy, 1)}</td><td>{t.energy ? '100%' : '—'}</td><td>{fmt(t.peak)}</td></tr></tfoot>
    </table></div>
  )
}
const SUMMARY_FILTERS = [...o.OWN.seller, ...o.OWN.buyer]
export function AccessSummary() {
  const a = useAccess(SUMMARY_FILTERS), phone = usePhone()
  const [chart, setChart] = useState<ChartId | null>(null), [one, setOne] = useState<{ side: Side; name: string } | null>(null)
  const totals = useMemo(() => ({ seller: totalsOf(a.runs.seller, 'seller', a.days), buyer: totalsOf(a.runs.buyer, 'buyer', a.days) }), [a.runs.seller, a.runs.buyer, a.days])
  if (a.wait) return <>{phone ? <div className="filters">{a.bar}</div> : a.bar}{a.wait}</>
  const { seller: s, buyer: b } = totals
  const more = (id: ChartId, label: string) => <IconButton label={`Chart: ${label}`} icon={id === 'regions' ? ChartColumn : ChartLine} onClick={() => setChart(id)} />
  const five = (side: Side): Pane => ({ id: side, label: `Top ${WORD[side].many}`, node: <Panel title={`Top 5 ${WORD[side].many}`} actions={more(side, `top 5 ${WORD[side].many}`)}><TopFive side={side} t={totals[side]} days={a.days} onOpen={(name) => setOne({ side, name })} /></Panel> })
  const panes: Pane[] = [
    five('seller'), five('buyer'),
    { id: 'regions', label: 'Regions', node: <Panel title="Region-wise volume" actions={more('regions', 'volume by region')}><TwoSides head="Region" rows={regionsOf(a)} tag={(k) => <span className="oa-region"><RegionTag id={k} />{REGION_NAME[k as Region]}</span>} /></Panel> },
    { id: 'type', label: 'Power type', node: <Panel title="Power type"><TwoSides head="Type" rows={sidesOf(a, Object.keys(o.TYPES), (r) => r.type)} tag={(k) => <TypeTag id={k} />} /></Panel> },
    { id: 'segment', label: 'Segment', node: <Panel title="Segment split"><TwoSides head="Segment" rows={sidesOf(a, ['Power Exchange', 'Bilateral'], (r) => r.segment)} /></Panel> },
  ]
  return (
    <>
      {!phone && a.bar}
      <div className="oa" aria-busy={a.busy}>
        <PageBody filters={phone && a.bar} kpis={[
          { label: 'Total sold', value: fmt(s.energy, 1), unit: 'MU', sub: inBlocks(s, a.blocks) ?? split(s) }, { label: 'Total bought', value: fmt(b.energy, 1), unit: 'MU', sub: inBlocks(b, a.blocks) ?? split(b) },
          { label: 'Active sellers', value: fmt(s.names.length), sub: `of ${fmt(o.COUNT.seller)}` }, { label: 'Active buyers', value: fmt(b.names.length), sub: `of ${fmt(o.COUNT.buyer)}` }, peakKpi(s, 'seller'),
          { label: 'Top 5 seller share', value: fmt(share(s.top5, s.energy), 1), unit: '%' }, { label: 'Exchange share', value: fmt(share(s.exchange, s.energy), 1), unit: '%' },
        ]} kpiRows={2} panes={phone ? panes : [{ id: 'all', label: 'Summary', node: <div className="oa-grid">{panes.map((p) => <div key={p.id} className="oa-cell">{p.node}</div>)}</div> }]} />
        {a.notes && <p className="oa-note">{a.notes}</p>}
      </div>
      {chart && <Charts start={chart} a={a} totals={totals} onClose={() => setChart(null)} />}
      {one && <Party {...one} a={a} total={totals[one.side].energy} onClose={() => setOne(null)} />}
    </>
  )
}

/* ---------- Sellers and Buyers: the Seller_Analysis and Buyer_Analysis sheets ---------- */
type Row = { name: string; region: string; state: string; trader: string; type: string; energy: number; share: number; inside: number; peak: number } & Record<`b${number}`, number | null>
const PARTY_FILTERS = { seller: [o.NAME.seller, ...o.OWN.seller], buyer: [o.NAME.buyer, ...o.OWN.buyer] }
/** A row for each party, trader and power type: the largest party first, then its largest trader, as in the workbook. */
function rowsOf(t: Totals, side: Side, days: number, blocks: number[] | null, wide: boolean): Row[] {
  return t.names.flatMap((p) => o.groupBy(p.runs, (r) => r.trader).flatMap((trader) => o.groupBy(trader.runs, (r) => r.type).map((g) => ({
    name: p.key, region: g.runs[0][`${side}Region`], state: g.runs[0][`${side}State`], trader: trader.key, type: g.key, energy: g.energy, share: share(g.energy, t.energy), inside: blocks ? o.energyOf(g.load, blocks) : g.energy, peak: maxOf(g.load, days),
    ...(wide && Object.fromEntries(g.load.map((v, b) => [`b${b}`, v ? v / days : null]))),
  }))))
}
export function AccessParties({ side }: { side: Side }) {
  const a = useAccess(PARTY_FILTERS[side]), phone = usePhone(), roomy = useMedia('(min-width: 1200px)')
  const [show, setShow] = useState<'volume' | 'blocks'>('volume'), [one, setOne] = useState<string | null>(null)
  const runs = a.runs[side], wide = show === 'blocks' && !phone, t = useMemo(() => totalsOf(runs, side, a.days), [runs, side, a.days])
  const rows = useMemo(() => rowsOf(t, side, a.days, a.blocks, wide), [t, side, a.days, a.blocks, wide])
  const { one: word, many, done } = WORD[side]
  if (a.wait) return <>{phone ? <div className="filters">{a.bar}</div> : a.bar}{a.wait}</>
  const type: Column<Row> = { key: 'type', label: 'Power type', kind: 'mono', render: (r) => <TypeTag id={r.type} /> }, volume: Column<Row> = { key: 'energy', label: 'Volume', unit: 'MU', kind: 'num', digits: 2 }
  const region: Column<Row> = { key: 'region', label: 'Region', kind: 'mono', render: (r) => <RegionTag id={r.region} /> }, state: Column<Row> = { key: 'state', label: 'State' }, trader: Column<Row> = { key: 'trader', label: 'Trader / Exchange' }
  const columns: Column<Row>[] = wide ? [
    { key: 'name', label: word }, { key: 'trader', label: 'Trader / Exchange' }, type, volume,
    ...Array.from({ length: 96 }, (_, b): Column<Row> => ({ key: `b${b}`, label: blockTime(b), unit: 'MW', kind: 'num' })).filter((_, b) => !a.blocks || a.blocks.includes(b)),
  ] : [
    // A phone prints the first two under the name: what tells the rows of one party apart.
    { key: 'name', label: word }, ...(phone ? [trader, type, region, state] : [region, ...(roomy ? [state] : []), trader, type]),
    { ...volume, bar: { max: Math.max(...rows.map((r) => r.energy)), color: (r) => o.TYPES[r.type].color } }, ...(a.blocks ? [{ key: 'inside' as const, label: 'In the blocks', unit: 'MU', kind: 'num' as const, digits: 2 }] : []),
    { key: 'share', label: 'Share', unit: '%', kind: 'num', digits: 1 }, { key: 'peak', label: 'Peak', unit: 'MW', kind: 'num' },
  ]
  return (
    <>
      {!phone && a.bar}
      <div className={wide ? 'oa oa-wide' : 'oa'} aria-busy={a.busy}>
        <PageBody filters={phone && a.bar} kpiRows={2} kpis={[
          { label: `Active ${many}`, value: fmt(t.names.length), sub: `of ${fmt(o.COUNT[side])}` }, { label: `Total ${done.toLowerCase()}`, value: fmt(t.energy, 1), unit: 'MU', sub: inBlocks(t, a.blocks) ?? split(t) }, peakKpi(t, side),
          { label: 'Top 5 share', value: fmt(share(t.top5, t.energy), 1), unit: '%' }, { label: 'Exchange share', value: fmt(share(t.exchange, t.energy), 1), unit: '%' },
        ]} panes={[{ id: 'table', label: `${word}s`, node: (
          <TablePanel key={show} title={`All ${many}`} search={false} rows={rows} columns={columns} initialSort={phone ? { key: 'energy', dir: -1 } : undefined} onOpen={(r) => setOne(r.name)} direct openLabel={`Open ${word.toLowerCase()}`}
            actions={!phone && <Segmented label="Columns" value={show} onChange={setShow} options={[{ value: 'volume', label: 'Volume' }, { value: 'blocks', label: '96 blocks' }]} />} />
        ) }]} />
        {a.notes && <p className="oa-note">{a.notes}</p>}
      </div>
      {one !== null && <Party side={side} name={one} a={a} total={t.energy} onClose={() => setOne(null)} />}
    </>
  )
}
