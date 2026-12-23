/** GNAi logo, traced from the brand image. `company` leaves off the i, for GNA Energy itself. Height is set in CSS; width follows. */
export const Logo = ({ company }: { company?: boolean }) => (
  <svg className="logo" viewBox={company ? '63 95 728 203' : '63 95 800 203'} aria-hidden>
    <g fill="#F18E52" fillRule="evenodd">
      <path d="M272 155C255 118 220 95 172 95C108 95 63 135 63 197C63 260 108 298 168 298C200 298 225 289 239 272L248 295H280V185H176V224H222C210 246 195 256 172 256C140 256 121 234 121 197C121 160 140 138 172 138C195 138 210 147 218 167Z" />
      <path d="M313 102H370L467 208V102H521V295H467L368 185V295H313Z" />
      <path d="M630 102H707L791 295H728L715 264H617L604 295H543ZM668 142L699 224H632Z" />
    </g>
    {!company && <path fill="#34676E" d="M809 96H863V132H809ZM809 151H863V293H809Z" />}
  </svg>
)
