import desktopShot from '../assets/bess-desktop.webp'
import phoneShot from '../assets/bess-phone.webp'
import { DevicePair, SinglePage } from '../components/index.ts'

const RESULTS: [string, string][] = [
  ['Optimal size', 'MWh and MW with the highest NPV'], ['Project returns', 'NPV, IRR, payback and LCOS'],
  ['Revenue strategies', 'Energy arbitrage, solar co-location and capacity contracts'], ['Battery operations', 'Cycles, state of health and round-trip losses'],
]

export const BessPair = () => (
  <DevicePair
    laptop={<img src={desktopShot} width={1912} height={944} alt="Archive of BESS projects: projects completed, highest NPV project, and a table of simulations with strategy, battery, optimal size, NPV, IRR and LCOS" />}
    phone={<img src={phoneShot} width={392} height={852} alt="Summary of a 40 MWh, 10 MW battery project on a phone: NPV, IRR, payback, upfront CapEx and first-year operations" />}
  />
)

export const Bess = () => (
  <SinglePage wordmark={<p className="ies-wordmark"><strong>Vidyut<em>Sanchay</em></strong>A BESS Platform <em>By GNA</em></p>} title={<><em>Size</em> Your Battery for the <em>Highest NPV</em>.</>}
    text="Battery sizes simulated block by block, and compared on returns, cost of storage and yearly operations."
    heading="What each project shows" points={RESULTS} pair={<BessPair />} />
)
