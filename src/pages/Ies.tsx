import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button, DataTable, Overview, PageBody, TablePanel } from '../components/index.ts'
import * as d from '../data/index.ts'
import { avg, fmt } from '../lib/format.ts'
import { useHash } from '../lib/hooks.ts'
import { IesIntro } from './IesIntro.tsx'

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

export function Ies() {
  const [started, setStarted] = useState(false)
  // A link such as #/ies/grants skips the introduction.
  const linked = useHash().split('/')[2]
  useEffect(() => { if (linked) setStarted(true) }, [linked])
  return started || linked ? <Platform onBack={() => setStarted(false)} /> : <IesIntro onOpen={() => setStarted(true)} />
}

const Platform = ({ onBack }: { onBack: () => void }) => (
  <Overview
    filters={<Button icon={ArrowLeft} onClick={onBack}>About IES</Button>}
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
