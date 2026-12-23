import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BatteryCharging, CalendarClock, Coins, FileSearch, FlaskConical, Gauge, IndianRupee, Play, Repeat, Scale, Target, TrendingUp, type LucideIcon } from 'lucide-react'
import { BarList, Button, C, Chart, DataTable, NumberField, Overview, PageBody, Panel, Select, StartGoals, TablePanel } from '../components/index.ts'
import * as d from '../data/index.ts'
import { optimiseDispatch } from '../lib/bess.ts'
import { fmt, sum } from '../lib/format.ts'
import { useHash } from '../lib/hooks.ts'

export const FIGURES = {
  NPV: { icon: IndianRupee, text: 'Net present value at the project WACC' },
  IRR: { icon: TrendingUp, text: 'Internal rate of return, compared with the WACC' },
  LCOS: { icon: Coins, text: 'Levelized cost of storage per MWh discharged' },
  Payback: { icon: CalendarClock, text: 'Years to positive cumulative cash flow' },
  'Optimal size': { icon: Target, text: 'MWh × MW with the highest NPV' },
  'Highest-NPV chemistry': { icon: FlaskConical, text: 'Highest NPV at the same power and duration' },
  'Arbitrage margin': { icon: IndianRupee, text: 'Discharge revenue less charging cost, per day' },
  'Margin per MW': { icon: Gauge, text: 'Arbitrage margin per MW per day' },
  'Energy charged': { icon: BatteryCharging, text: 'Charging energy per day, MWh' },
  Cycles: { icon: Repeat, text: 'Equivalent full cycles per day' },
}
type Goal = { id: string; icon: LucideIcon; title: string; text: string; get: string[]; views: string[]; figures: (keyof typeof FIGURES)[] }
export const GOALS: Goal[] = [
  { id: 'sizing', icon: Target, title: 'Pre-feasibility sizing', text: 'MWh × MW with the highest NPV.', get: ['NPV and IRR for every size', 'Dispatch schedule at the optimal size'], views: ['Sizing', 'Financials', 'Dispatch'], figures: ['Optimal size', 'NPV', 'IRR', 'LCOS'] },
  { id: 'chemistry', icon: Scale, title: 'Chemistry comparison', text: 'LFP, NMC, flow, sodium-ion and iron-air.', get: ['Five chemistries at the same size', 'Cost and round-trip efficiency'], views: ['Chemistry', 'Financials', 'Dispatch'], figures: ['Highest-NPV chemistry', 'NPV', 'IRR', 'LCOS'] },
  { id: 'memo', icon: FileSearch, title: 'Investment memo / due diligence', text: 'Financials, degradation and LCOS.', get: ['NPV, IRR, LCOS and payback', 'Degradation and augmentation in the cash flow'], views: ['Financials', 'Sizing', 'Dispatch'], figures: ['NPV', 'IRR', 'LCOS', 'Payback'] },
  { id: 'bid', icon: Gauge, title: 'Day-ahead bid planning', text: 'Hourly charge and discharge schedule.', get: ['Charge and discharge schedule', 'State of charge against the price forecast'], views: ['Dispatch', 'State of charge', 'Price forecast'], figures: ['Arbitrage margin', 'Margin per MW', 'Energy charged', 'Cycles'] },
]
const START_GOALS = GOALS.map((g) => ({ ...g, figures: g.figures.map((name) => ({ name, ...FIGURES[name] })) }))

export function Bess() {
  const [started, setStarted] = useState(false)
  // A link such as #/bess/projects skips the start screen.
  const linked = useHash().split('/')[2]
  useEffect(() => { if (linked) setStarted(true) }, [linked])
  // UI only: the chosen goal does not change the workspace yet. Pass it on here when goal results exist.
  return started || linked ? <Workspace onBack={() => setStarted(false)} /> : <Start onOpen={() => setStarted(true)} />
}

function Start({ onOpen }: { onOpen: () => void }) {
  const [id, setId] = useState<Goal['id']>('memo')
  const goal = START_GOALS.find((g) => g.id === id)!
  const sample = d.bessSample
  return (
    <div className="start">
      <StartGoals title="What are you looking to achieve?" text="Select an objective to view its outputs and key parameters." goals={START_GOALS} goal={goal} onPick={setId}>
        <Button variant="primary" icon={Play} onClick={onOpen}>Run project</Button><Button onClick={onOpen}>Configure from scratch</Button>
      </StartGoals>
      <section className="start-sample" aria-labelledby="sample-title">
        <header><h2 id="sample-title">Sample · LFP 100 MW</h2><p>Day-Ahead 2024 · 15-year horizon</p></header>
        <dl className="sample-kpis">
          <div><dt>Optimal size<Target size={15} aria-hidden /></dt><dd>{fmt(sample.mwh)} <small>MWh</small></dd></div>
          <div><dt>NPV<IndianRupee size={15} aria-hidden /></dt><dd>₹{fmt(sample.npv, 1)} Cr</dd></div>
          <div><dt>IRR<TrendingUp size={15} aria-hidden /></dt><dd>{fmt(sample.irr, 1)}%</dd></div>
          <div><dt>LCOS<Coins size={15} aria-hidden /></dt><dd>₹{fmt(sample.lcos)} <small>/MWh</small></dd></div>
        </dl>
        <section className="sample-card sample-chart"><h3>Dispatch timeline</h3><Chart label="Average charge and discharge by hour" data={sample.hours} x="time" unit="MW" domain={[-100, 100]} ticks={[-100, -50, 0, 50, 100]} refY={{ y: 0, label: '' }} series={[{ key: 'charge', name: 'Avg charge', color: C[0], type: 'bar', stack: true, round: true }, { key: 'discharge', name: 'Avg discharge', color: C[1], type: 'bar', stack: true, round: true }]} /></section>
        <section className="sample-card"><h3>NPV sizing matrix</h3><SizeMatrix /></section>
      </section>
    </div>
  )
}

/** NPV of each size: energy down, power across. The dot marks the best one. */
export function SizeMatrix() {
  const { mws, sizes } = d.bessSample
  const top = Math.max(...sizes.flatMap((s) => s.cells.map((c) => c.npv)))
  const shade = (v: number) => (v < -top / 2 ? 'n2' : v < 0 ? 'n1' : v === 0 ? 'zero' : v <= top / 2 ? 'p1' : 'p2')
  return (
    <div className="matrix">
      <p aria-hidden>Negative {['n2', 'n1', 'zero', 'p1', 'p2'].map((s) => <i key={s} className={s} />)} Positive</p>
      <div role="table" aria-label="NPV by energy and power">
        <div role="row"><span role="columnheader">MWh \ MW</span>{mws.map((mw) => <span key={mw} role="columnheader">{mw} MW</span>)}</div>
        {sizes.map(({ mwh, cells }) => (
          <div key={mwh} role="row">
            <span role="rowheader">{mwh} MWh</span>
            {cells.map((c, i) => <div key={mws[i]} role="cell" className={`${shade(c.npv)}${c.npv === top ? ' best' : ''}`}><b>{c.npv < 0 && '−'}₹{fmt(Math.abs(c.npv), 2)} Cr</b><small>{fmt(c.irr, 1)}% IRR · {fmt(mwh / mws[i], 1)} h</small>{c.npv === top && <em><span className="sr">Highest NPV</span></em>}</div>)}
          </div>
        ))}
      </div>
    </div>
  )
}

function Workspace({ onBack }: { onBack: () => void }) {
  const [market, setMarket] = useState<d.Market>('DAM')
  const [mw, setMw] = useState(100)
  const [hours, setHours] = useState(2)
  const [rte, setRte] = useState(85)
  const plan = useMemo(() => optimiseDispatch(d.prices[market].map((p) => p.forecast), mw, hours, rte / 100), [market, mw, hours, rte])
  const rows = d.prices[market].map((p, i) => ({ time: p.time, price: p.forecast, ...plan.steps[i] }))
  return (
    <Overview
      filters={<>
        <Button icon={ArrowLeft} onClick={onBack}>Goals</Button>
        <Select label="Market" value={market} onChange={setMarket} options={[{ value: 'DAM', label: 'DAM prices' }, { value: 'RTM', label: 'RTM prices' }]} />
        <div className="fields">
          <NumberField label="Power" unit="MW" value={mw} min={1} max={2000} onChange={setMw} />
          <NumberField label="Duration" unit="hours" value={hours} min={0.5} max={8} step={0.25} onChange={setHours} />
          <NumberField label="Round-trip efficiency" unit="%" value={rte} min={50} max={100} onChange={setRte} />
        </div>
      </>}
      kpis={[
        { label: 'Arbitrage margin', value: fmt(plan.revenue / 1e5, 2), unit: '₹ lakh/day', sub: 'Before charges and degradation' },
        { label: 'Margin per MW', value: fmt(plan.revenue / mw), unit: '₹/MW/day' },
        { label: 'Energy charged', value: fmt(plan.chargedMWh), unit: 'MWh' },
        { label: 'Cycles', value: fmt(plan.chargedMWh / (mw * hours), 2), unit: 'per day' },
      ]}
      panels={[
        { id: 'schedule', title: 'Dispatch schedule', node: <Chart label="Battery charge and discharge by block" data={rows} x="time" unit="MW" digits={1} refY={{ y: 0, label: '' }} series={[{ key: 'mw', name: 'Discharge (+) / charge (−)', color: C[0], negative: C[1], type: 'bar' }]} /> },
        { id: 'soc', title: 'State of charge', node: <Chart label="State of charge by block" data={rows} x="time" unit="%" domain={[0, 100]} series={[{ key: 'soc', name: 'State of charge', color: C[2] }]} /> },
        { id: 'price', title: `${market} price forecast`, node: <Chart label={`${market} price by block`} data={rows} x="time" unit="₹/kWh" digits={2} domain={[0, 10]} series={[{ key: 'price', name: 'Forecast price', color: C[1] }]} /> },
        { id: 'projects', title: 'Projects', flush: true, node: <DataTable rows={d.bessProjects} initialSort={{ key: 'mw', dir: -1 }} columns={[{ key: 'project', label: 'Project' }, { key: 'mw', label: 'Power', unit: 'MW', kind: 'num' }, { key: 'status', label: 'Status', kind: 'badge' }]} />, View: BessProjects },
      ]}
      columns="1fr 1fr 1fr" areas={['schedule schedule projects', 'soc price projects']}
    />
  )
}

export function BessProjects() {
  const rows = d.bessProjects
  const live = rows.filter((r) => r.status === 'Operational')
  const states = rows.toSorted((a, b) => b.mwh - a.mwh).slice(0, 8)
  return (
    <PageBody
      kpis={[
        { label: 'Total capacity', value: fmt(sum(rows.map((r) => r.mw))), unit: 'MW', sub: `${fmt(sum(rows.map((r) => r.mwh)))} MWh` },
        { label: 'Operational', value: fmt(sum(live.map((r) => r.mw))), unit: 'MW', sub: `${live.length} projects` },
        { label: 'Under construction', value: fmt(sum(rows.filter((r) => r.status === 'Under construction').map((r) => r.mw))), unit: 'MW' },
        { label: 'Average availability', value: fmt(sum(live.map((r) => r.availability!)) / live.length, 1), unit: '%' },
      ]}
      panes={[
        { id: 'chart', label: 'Energy', node: <Panel title="Projects by energy capacity"><BarList unit="MWh" digits={0} items={states.map((p) => ({ label: p.project, value: p.mwh }))} /></Panel> },
        { id: 'table', label: 'Projects', node: (
          <TablePanel title="BESS projects" rows={rows} initialSort={{ key: 'mw', dir: -1 }} columns={[
            { key: 'project', label: 'Project' }, { key: 'mw', label: 'Power', unit: 'MW', kind: 'num' }, { key: 'mwh', label: 'Energy', unit: 'MWh', kind: 'num' }, { key: 'hours', label: 'Duration', unit: 'hours', kind: 'num', digits: 1 }, { key: 'availability', label: 'Availability', unit: '%', kind: 'num', digits: 1 }, { key: 'rte', label: 'Round-trip efficiency', unit: '%', kind: 'num', digits: 1 }, { key: 'status', label: 'Status', kind: 'badge' },
          ]} />
        ) },
      ]}
    />
  )
}
