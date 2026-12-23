import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Building2, CalendarClock, CircleDot, Database, FileKey, Inbox, KeyRound, Repeat, Reply, Tags, Target, Timer, Users, Zap } from 'lucide-react'
import { Button, DataTable, Overview, PageBody, StartGoals, TablePanel, type StartGoal } from '../components/index.ts'
import * as d from '../data/index.ts'
import { avg, fmt } from '../lib/format.ts'
import { useHash } from '../lib/hooks.ts'

const count = <R extends { status: string }>(rows: R[], s: string) => rows.filter((r) => r.status === s).length

export const Catalog = () => (
  <PageBody
    kpis={[
      { label: 'Datasets', value: fmt(d.datasets.length) }, { label: 'Published', value: fmt(count(d.datasets, 'Published')) },
      { label: 'Open access', value: fmt(d.datasets.filter((x) => x.access === 'Open').length) }, { label: 'Consent required', value: fmt(d.datasets.filter((x) => x.access === 'Consent').length) },
    ]}
    panes={[{ id: 't', label: 'Datasets', node: <TablePanel title="Dataset Catalog" rows={d.datasets} columns={[{ key: 'dataset', label: 'Dataset' }, { key: 'category', label: 'Category' }, { key: 'provider', label: 'Data Provider' }, { key: 'access', label: 'Access' }, { key: 'version', label: 'Version', kind: 'mono' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> }]}
  />
)
export const Requests = () => (
  <PageBody
    kpis={[
      { label: 'Requests', value: fmt(d.accessRequests.length) }, { label: 'Pending', value: fmt(count(d.accessRequests, 'Pending')), tone: 'warning' },
      { label: 'Approved', value: fmt(count(d.accessRequests, 'Approved')), tone: 'good' }, { label: 'Denied', value: fmt(count(d.accessRequests, 'Denied')), tone: 'bad' },
    ]}
    panes={[{ id: 't', label: 'Requests', node: <TablePanel title="Access Requests" rows={d.accessRequests} columns={[{ key: 'id', label: 'Request', kind: 'mono' }, { key: 'dataset', label: 'Dataset' }, { key: 'consumer', label: 'Data Consumer' }, { key: 'purpose', label: 'Purpose' }, { key: 'days', label: 'Validity', unit: 'days', kind: 'num' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> }]}
  />
)
export const Grants = () => (
  <PageBody
    kpis={[
      { label: 'Grants', value: fmt(d.grants.length) }, { label: 'Active', value: fmt(count(d.grants, 'Active')), tone: 'good' },
      { label: 'Revoked', value: fmt(count(d.grants, 'Revoked')), tone: 'bad' }, { label: 'Datasets covered', value: fmt(new Set(d.grants.map((g) => g.dataset)).size) },
    ]}
    panes={[{ id: 't', label: 'Grants', node: <TablePanel title="Grants" rows={d.grants} columns={[{ key: 'id', label: 'Grant', kind: 'mono' }, { key: 'dataset', label: 'Dataset' }, { key: 'consumer', label: 'Data Consumer' }, { key: 'days', label: 'Validity', unit: 'days', kind: 'num' }, { key: 'used', label: 'Requests served', kind: 'num' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> }]}
  />
)
export const Transactions = () => (
  <PageBody
    kpis={[
      { label: 'Transactions', value: fmt(d.transactions.length) }, { label: 'Success rate', value: fmt((count(d.transactions, 'Success') / d.transactions.length) * 100, 1), unit: '%' },
      { label: 'Failed', value: fmt(count(d.transactions, 'Failed')), tone: 'bad' }, { label: 'Average response', value: fmt(avg(d.transactions.flatMap((t) => t.latency ?? []))), unit: 'ms' },
    ]}
    panes={[{ id: 't', label: 'Transactions', node: <TablePanel title="Transactions" rows={d.transactions} columns={[{ key: 'id', label: 'Transaction', kind: 'mono' }, { key: 'consumer', label: 'Data Consumer' }, { key: 'action', label: 'Action', kind: 'mono' }, { key: 'callback', label: 'Callback', kind: 'mono' }, { key: 'latency', label: 'Response', unit: 'ms', kind: 'num' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> }]}
  />
)

/** What a visitor can do on the IES platform. Each id is also the id of the view it leads to. */
export const IES_GOALS: StartGoal[] = [
  { id: 'catalog', icon: Database, title: 'Find a dataset', text: 'Published and draft datasets by provider.', get: ['Datasets with category and data provider', 'Access type, version and status'], views: ['Dataset Catalog', 'Access Requests'], figures: [
    { name: 'Category', icon: Tags, text: 'Tariff, metering, network, asset, market or regulatory' }, { name: 'Data provider', icon: Building2, text: 'Organisation that publishes the dataset' },
    { name: 'Access', icon: KeyRound, text: 'Open, by consent or by grant' }, { name: 'Status', icon: CircleDot, text: 'Published or draft' },
  ] },
  { id: 'requests', icon: Inbox, title: 'Follow access requests', text: 'Pending, approved and denied requests.', get: ['Requests with data consumer and purpose', 'Validity asked for and decision'], views: ['Access Requests', 'Grants'], figures: [
    { name: 'Data consumer', icon: Users, text: 'Organisation asking for the data' }, { name: 'Purpose', icon: Target, text: 'What the data will be used for' },
    { name: 'Validity', icon: CalendarClock, text: 'Days of access asked for' }, { name: 'Status', icon: CircleDot, text: 'Pending, approved or denied' },
  ] },
  { id: 'grants', icon: FileKey, title: 'Review grants', text: 'Who can use which dataset, and for how long.', get: ['Active and revoked grants by dataset', 'Validity and requests served'], views: ['Grants', 'Transactions'], figures: [
    { name: 'Data consumer', icon: Users, text: 'Organisation holding the grant' }, { name: 'Validity', icon: CalendarClock, text: 'Days the grant stays valid' },
    { name: 'Requests served', icon: Repeat, text: 'Data requests answered under the grant' }, { name: 'Status', icon: CircleDot, text: 'Active or revoked' },
  ] },
  { id: 'transactions', icon: Repeat, title: 'Track transactions', text: 'Each exchange, its response time and result.', get: ['Action and callback of every transaction', 'Response time and failures'], views: ['Transactions', 'Grants'], figures: [
    { name: 'Action', icon: Zap, text: 'Search, select, init, confirm or status' }, { name: 'Callback', icon: Reply, text: 'Reply sent for the action' },
    { name: 'Response', icon: Timer, text: 'Response time in ms' }, { name: 'Status', icon: CircleDot, text: 'Success or failed' },
  ] },
]

export function Ies() {
  const [started, setStarted] = useState(false)
  // A link such as #/ies/grants skips the start screen.
  const linked = useHash().split('/')[2]
  useEffect(() => { if (linked) setStarted(true) }, [linked])
  return started || linked ? <Platform onBack={() => setStarted(false)} /> : <Start onOpen={() => setStarted(true)} />
}

/** The register each goal leads to, shown beside the goals. */
const LATEST: Record<string, { title: string; table: ReactNode }> = {
  catalog: { title: 'Dataset Catalog', table: <DataTable rows={d.datasets} columns={[{ key: 'dataset', label: 'Dataset' }, { key: 'access', label: 'Access' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> },
  requests: { title: 'Access Requests', table: <DataTable rows={d.accessRequests} columns={[{ key: 'dataset', label: 'Dataset' }, { key: 'purpose', label: 'Purpose' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> },
  grants: { title: 'Grants', table: <DataTable rows={d.grants} columns={[{ key: 'dataset', label: 'Dataset' }, { key: 'consumer', label: 'Data Consumer' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> },
  transactions: { title: 'Transactions', table: <DataTable rows={d.transactions} columns={[{ key: 'id', label: 'Transaction', kind: 'mono' }, { key: 'action', label: 'Action', kind: 'mono' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> },
}

function Start({ onOpen }: { onOpen: () => void }) {
  const [id, setId] = useState('catalog')
  const goal = IES_GOALS.find((g) => g.id === id)!
  const { title, table } = LATEST[id]
  return (
    <div className="start">
      <StartGoals title="What do you want to do with energy data?" text="Select a task to view its outputs and key parameters." goals={IES_GOALS} goal={goal} onPick={setId}>
        <Button variant="primary" icon={ArrowRight} onClick={onOpen}>Go to IES platform</Button><Button onClick={() => { location.hash = `#/ies/${id}` }}>Open {title}</Button>
      </StartGoals>
      <section className="start-sample" aria-labelledby="sample-title">
        <header><h2 id="sample-title">IES at a glance</h2><p>Sample data</p></header>
        <dl className="sample-kpis">
          <div><dt>Datasets<Database size={15} aria-hidden /></dt><dd>{fmt(d.datasets.length)}</dd></div>
          <div><dt>Pending<Inbox size={15} aria-hidden /></dt><dd>{fmt(count(d.accessRequests, 'Pending'))} <small>of {d.accessRequests.length}</small></dd></div>
          <div><dt>Active grants<FileKey size={15} aria-hidden /></dt><dd>{fmt(count(d.grants, 'Active'))} <small>of {d.grants.length}</small></dd></div>
          <div><dt>Transactions<Repeat size={15} aria-hidden /></dt><dd>{fmt(d.transactions.length)}</dd></div>
        </dl>
        <section className="sample-card sample-table"><h3>{title}</h3><div key={id}>{table}</div></section>
      </section>
    </div>
  )
}

const Platform = ({ onBack }: { onBack: () => void }) => (
  <Overview
    filters={<Button icon={ArrowLeft} onClick={onBack}>Goals</Button>}
    kpis={[
      { label: 'Datasets', value: fmt(d.datasets.length), sub: `${count(d.datasets, 'Published')} published` },
      { label: 'Pending requests', value: fmt(count(d.accessRequests, 'Pending')), tone: 'warning', sub: `of ${d.accessRequests.length}` },
      { label: 'Active grants', value: fmt(count(d.grants, 'Active')), tone: 'good', sub: `of ${d.grants.length}` },
      { label: 'Failed transactions', value: fmt(count(d.transactions, 'Failed')), tone: 'bad', sub: `of ${d.transactions.length}` },
    ]}
    columns="1fr 1fr 1fr 1fr" areas={['catalog requests grants transactions']}
    panels={[
      { id: 'catalog', title: 'Dataset Catalog', flush: true, View: Catalog, node: <DataTable rows={d.datasets} columns={[{ key: 'dataset', label: 'Dataset' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> },
      { id: 'requests', title: 'Access Requests', flush: true, View: Requests, node: <DataTable rows={d.accessRequests} columns={[{ key: 'dataset', label: 'Dataset' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> },
      { id: 'grants', title: 'Grants', flush: true, View: Grants, node: <DataTable rows={d.grants} columns={[{ key: 'dataset', label: 'Dataset' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> },
      { id: 'transactions', title: 'Transactions', flush: true, View: Transactions, node: <DataTable rows={d.transactions} columns={[{ key: 'id', label: 'Transaction', kind: 'mono' }, { key: 'action', label: 'Action', kind: 'mono' }, { key: 'status', label: 'Status', kind: 'badge' }]} /> },
    ]}
  />
)
