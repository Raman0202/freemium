import desktopShot from '../assets/ies-desktop.webp'
import phoneShot from '../assets/ies-phone.webp'
import { DevicePair, SinglePage } from '../components/index.ts'

const SECURITY = ['Ed25519 Message Signing', 'Encryption at Rest', 'Rate Limiting', 'Duplicate Request Protection', 'Deny-by-Default Policy Checks', 'Weekly IES Schema Updates']

export const IesPair = () => (
  <DevicePair
    laptop={<img src={desktopShot} width={1918} height={938} alt="Dashboard of the GNA BPP Publisher Platform: data products, top requested data products, requests by status, access by user type and data freshness" />}
    phone={<img src={phoneShot} width={395} height={855} alt="Menu of the GNA BAP Consumer Platform on a phone, with core, operations and compliance pages" />}
  />
)

export const Ies = () => (
  <SinglePage product="IES" brand={<><b>India Energy Stack</b> Participant</>} title={<>One Platform for <em>Sharing</em> Power Market <em>Datasets</em>.</>}
    text={<>Built on the <b>India Energy Stack</b> (IES), India’s digital infrastructure for the Power Market.</>}
    heading="Security and Compliance" points={SECURITY} pair={<IesPair />} />
)
