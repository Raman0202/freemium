import desktopShot from '../assets/epm-desktop.webp'
import { Badge, C, DevicePair, SinglePage } from '../components/index.ts'

const VIEWS: [string, string][] = [
  ['Demand Supply Position', 'Demand, Availability, Schedule, Grid Frequency and RTM Price'], ['Generation and Outages', 'Declared Capacity (DC) by Owner and Source, and Units under Outage'],
  ['Power Procurement Cost', 'Generation, Power Purchase, Power Sale and DSM in One Total'], ['Deviation (DSM)', 'Over-Drawal (OD) and Under-Drawal (UD) per Time Block, with DSM Charges'],
]

/** Phone view with the figures of the desktop screenshot. The lines follow its chart, one point per hour from 03:00 to 15:00, in MW. */
const DEMAND = [3620, 3640, 3900, 4300, 5100, 4900, 4700, 4880, 4400, 4120, 3950, 3930, 4098]
const AVAILABLE = [5630, 5630, 5640, 5650, 5950, 6200, 6200, 6190, 6210, 6200, 6180, 6170, 6190]
const line = (mw: number[]) => mw.map((v, i) => `${i * 10},${(70 - v / 100).toFixed(1)}`).join(' ')
const Figure = ({ name, value, unit, tone }: { name: string; value: string; unit?: string; tone?: 'good' | 'bad' }) => <div><dt>{name}</dt><dd className={tone}>{value} <small>{unit}</small></dd></div>

const Mobile = () => (
  <div className="desk desk-phone epm">
    <p className="desk-title"><b>DEMO</b><Badge tone="success">Live</Badge></p>
    <section>
      <p className="epm-now"><span>Demand, Block 62</span><b>4,098 <small>MW</small></b><em className="bad">5.4% above Previous Day</em></p>
      <svg viewBox="0 5 120 36" aria-hidden>{[10, 25, 40].map((y) => <line key={y} x2="120" y1={y} y2={y} />)}<polyline points={line(AVAILABLE)} stroke={C[1]} /><polyline points={line(DEMAND)} stroke={C[0]} /></svg>
      <ul><li style={{ color: C[0] }}><span>Demand</span></li><li style={{ color: C[1] }}><span>Availability</span></li></ul>
    </section>
    <dl><Figure name="OD/UD" value="+276" unit="MW" tone="bad" /><Figure name="Frequency" value="49.98" unit="Hz" tone="good" /></dl>
    <dl><Figure name="Peak" value="5,146" unit="MW" /><Figure name="RTM Price" value="₹3,500" unit="/MWh" /></dl>
    <h3>Cost up to Block 62</h3>
    <dl><Figure name="Total Cost" value="₹45.7" unit="Cr" /><Figure name="Energy" value="106.7" unit="MU" /></dl>
    <h3>Generation and DSM</h3>
    <dl><Figure name="Utilisation" value="77%" /><Figure name="DSM Charges" value="₹43.5" unit="L" tone="bad" /></dl>
  </div>
)

export const EpmPair = () => (
  <DevicePair
    laptop={<img src={desktopShot} width={1909} height={915} alt="EPM home for a sample state: demand supply position, financial and procurement summary, generation, outages and DSM" />}
    phone={<Mobile />}
  />
)

export const Epm = () => (
  <SinglePage product="EPM" brand={<><b>EPM</b> Energy Portfolio Management</>} title={<><em>Run</em> Your Power Portfolio on <em>One Screen</em>.</>}
    text="Demand, generation, power procurement cost and DSM deviation for the current time block, in one live view."
    heading="What You See" points={VIEWS} pair={<EpmPair />} />
)
