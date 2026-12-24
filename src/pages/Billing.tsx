import { Badge, DevicePair, SinglePage } from '../components/index.ts'
import * as d from '../data/index.ts'
import { fmt, sum } from '../lib/format.ts'

const CHECKS: [string, string][] = [
  ['Generator Bills', 'Energy and Capacity Charges against REA and PPA'], ['DSM Bills', 'Deviation Charges against Weekly DSM Account'],
  ['DISCOM Bills', 'Wheeling Charge and Cross-Subsidy Surcharge (CSS) against Tariff Order and Meter Data'], ['SLDC Bills', 'Scheduling and System Operation Charges against SLDC Fee Order'],
]
const having = (status: d.Bill['status']) => d.bills.filter((b) => b.status === status)
const lakh = (v: number | null) => (v === null ? '–' : fmt(v, 1))

/** All bills with the result of each check. The phone covers the last two columns. Sized in em, so it scales with its frame. */
const Desk = () => (
  <div className="desk">
    <p className="desk-title"><b>Bill Verification</b><span>Sample Data</span></p>
    <dl>
      <div><dt>Total Billed</dt><dd>{fmt(sum(d.bills.map((b) => b.billed)), 1)} <small>₹ Lakh</small></dd></div>
      <div><dt>Verified</dt><dd className="good">{having('Verified').length} <small>of {d.bills.length} Bills</small></dd></div>
      <div><dt>Mismatch</dt><dd className="bad">{having('Mismatch').length} <small>Bills</small></dd></div>
      <div><dt>Excess Billed</dt><dd className="bad">{fmt(sum(d.bills.map((b) => b.excess ?? 0)), 1)} <small>₹ Lakh</small></dd></div>
    </dl>
    <table>
      <thead><tr><th>Type</th><th>Charge</th><th>Result</th><th className="num">Excess (₹ Lakh)</th><th className="num">Billed</th><th className="num">As per Records</th><th>Checked Against</th></tr></thead>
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
    <p className="desk-title"><b>{worst.type} Bill</b><Badge>{worst.status}</Badge></p>
    <p>{worst.id}<br />{worst.charge}</p>
    <p className="desk-excess"><span>Excess Billed</span><b className="bad">₹{lakh(worst.excess)} Lakh</b></p>
    {([['Quantity', worst.unit, fmt(worst.qty, 1), fmt(worst.records!.qty, 1)], ['Rate', worst.rateUnit, fmt(worst.rate, 2), fmt(worst.records!.rate, 2)], ['Amount', '₹ Lakh', lakh(worst.billed), lakh(worst.payable)]] as const).map(([name, unit, billed, records]) => (
      <dl key={name}>
        <div><dt>{name}</dt><dd><small>{unit}</small></dd></div>
        <div><dt>Billed</dt><dd className={billed === records ? undefined : 'bad'}>{billed}</dd></div>
        <div><dt>Records</dt><dd>{records}</dd></div>
      </dl>
    ))}
    <p className="desk-source"><span>Checked Against</span><b>{worst.source}</b></p>
  </div>
)

export const BillingPair = () => <DevicePair laptop={<Desk />} phone={<BillCheck />} />

export const Billing = () => (
  <SinglePage product="Billing Desk" brand={<><b>Billing Desk</b> Power Bill Verification</>} title={<><em>Verify</em> Every Power Bill <em>Before You Pay</em>.</>}
    text="Quantity, rate and amount on each bill, checked against the Regional Energy Account (REA), PPA, meter data and tariff orders."
    heading="Bills We Verify" points={CHECKS} pair={<BillingPair />} />
)
