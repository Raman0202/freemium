import desktopShot from '../assets/bess-desktop.webp'
import phoneShot from '../assets/bess-phone.webp'
import { DevicePair, SinglePage } from '../components/index.ts'

const RESULTS: [string, string][] = [
  ['Optimal BESS Size', 'MW and MWh with the Highest NPV'], ['Project Returns', 'NPV, IRR, Payback Period and LCOS'],
  ['Revenue Strategies', 'Energy Arbitrage, Solar Co-location and Capacity Contracts'], ['Battery Operations', 'Cycles, State of Health (SoH) and Round-Trip Losses'],
]

export const BessPair = () => (
  <DevicePair
    laptop={<img src={desktopShot} width={1912} height={944} alt="Archive of BESS projects: projects completed, highest NPV project, and a table of simulations with strategy, battery, optimal size, NPV, IRR and LCOS" />}
    phone={<img src={phoneShot} width={392} height={852} alt="Summary of a 40 MWh, 10 MW battery project on a phone: NPV, IRR, payback, upfront CapEx and first-year operations" />}
  />
)

export const Bess = () => (
  <SinglePage product="VidyutSanchay" wordmark={<p className="ies-wordmark"><strong>Vidyut<em>Sanchay</em></strong>A BESS Platform <em>By GNA</em></p>} title={<><em>Size</em> Your Battery for the <em>Highest NPV</em>.</>}
    text="BESS sizes simulated for each time block, and compared on NPV, IRR, Levelised Cost of Storage (LCOS) and yearly operations."
    heading="What Each Project Shows" points={RESULTS} pair={<BessPair />} />
)
