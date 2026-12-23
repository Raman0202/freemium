import { Check } from 'lucide-react'
import { Badge, Logo } from '../components/index.ts'
import * as d from '../data/index.ts'
import { fmt, sum } from '../lib/format.ts'
import { DevicePair } from './IesIntro.tsx'

const CHECKS = [
  ['Generator bills', 'Energy and capacity charges against REA and PPA'], ['DSM bills', 'Deviation charges against the weekly DSM account'],
  ['DISCOM bills', 'Wheeling and surcharge against meter data and tariff order'], ['SLDC bills', 'Scheduling and operation charges against the SLDC fee order'],
]
const having = (status: d.Bill['status']) => d.bills.filter((b) => b.status === status)
const lakh = (v: number | null) => (v === null ? '–' : fmt(v, 1))

/** All bills with the result of each check. The phone covers the last two columns. Sized in em, so it scales with its frame. */
const Desk = () => (
  <div className="desk">
    <p className="desk-title"><b>Bill verification</b><span>Sample data</span></p>
    <dl>
      <div><dt>Total billed</dt><dd>{fmt(sum(d.bills.map((b) => b.billed)), 1)} <small>₹ lakh</small></dd></div>
      <div><dt>Verified</dt><dd className="good">{having('Verified').length} <small>of {d.bills.length} bills</small></dd></div>
      <div><dt>Mismatch</dt><dd className="bad">{having('Mismatch').length} <small>bills</small></dd></div>
      <div><dt>Excess billed</dt><dd className="bad">{fmt(sum(d.bills.map((b) => b.excess ?? 0)), 1)} <small>₹ lakh</small></dd></div>
    </dl>
    <table>
      <thead><tr><th>Type</th><th>Charge</th><th>Result</th><th className="num">Excess (₹ lakh)</th><th className="num">Billed</th><th className="num">As per records</th><th>Checked against</th></tr></thead>
      <tbody>{d.bills.map((b) => (
        <tr key={b.id}><td>{b.type}</td><td>{b.charge}</td><td><Badge>{b.status}</Badge></td><td className="num"><span className={b.excess ? 'bad' : undefined}>{lakh(b.excess)}</span></td><td className="num">{lakh(b.billed)}</td><td className="num">{lakh(b.payable)}</td><td>{b.source}</td></tr>
      ))}</tbody>
    </table>
  </div>
)

/** One mismatched bill: what was billed beside what the records say. */
const worst = having('Mismatch').toSorted((a, b) => b.excess! - a.excess!)[0]
const BillCheck = () => (
  <div className="desk desk-phone">
    <p className="desk-title"><b>{worst.type} bill</b><Badge>{worst.status}</Badge></p>
    <p>{worst.id}<br />{worst.charge}</p>
    <p className="desk-excess"><span>Excess billed</span><b className="bad">₹{lakh(worst.excess)} lakh</b></p>
    {([['Quantity', worst.unit, fmt(worst.qty, 1), fmt(worst.records!.qty, 1)], ['Rate', worst.rateUnit, fmt(worst.rate, 2), fmt(worst.records!.rate, 2)], ['Amount', '₹ lakh', lakh(worst.billed), lakh(worst.payable)]] as const).map(([name, unit, billed, records]) => (
      <dl key={name}>
        <div><dt>{name}</dt><dd><small>{unit}</small></dd></div>
        <div><dt>Billed</dt><dd className={billed === records ? undefined : 'bad'}>{billed}</dd></div>
        <div><dt>Records</dt><dd>{records}</dd></div>
      </dl>
    ))}
    <p className="desk-source"><span>Checked against</span><b>{worst.source}</b></p>
  </div>
)

const VIEWS = { laptop: { title: 'Bill verification on desktop', node: <Desk /> }, phone: { title: 'Bill check on mobile', node: <BillCheck /> } }

export const BillingPair = () => <DevicePair views={VIEWS} />

/** Billing Desk: a single page, laid out like the first page of IES. */
export const Billing = () => (
  <div className="ies">
    <div className="ies-text">
      <p className="ies-brand"><Logo company /><span><b>Billing Desk</b> bill verification</span></p>
      <h2><em>Verify</em> Every Power Bill <em>Before You Pay</em>.</h2>
      <p>Quantity, rate and amount on each bill, checked against energy accounts, meter data and tariff orders.</p>
      <section className="ies-safe bill-checks" aria-labelledby="bill-checks"><h3 id="bill-checks">Bills we verify</h3><ul>{CHECKS.map(([name, text]) => <li key={name}><i aria-hidden><Check size={12} strokeWidth={3} /></i><span><b>{name}</b><span>{text}</span></span></li>)}</ul></section>
    </div>
    <div className="ies-pair"><BillingPair /></div>
  </div>
)
