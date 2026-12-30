export const fmt = (v: number | null | undefined, digits = 0) =>
  v == null || Number.isNaN(v) ? '—' : v.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const fmtSigned = (v: number | null | undefined, digits = 1) => (v != null && v > 0 ? '+' : '') + fmt(v, digits)

export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const avg = (a: number[]) => (a.length ? sum(a) / a.length : 0)

const day = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}
export const REPORT_DATE = day(-1)

/** "2026-12-17 12:00" gives "17 Dec 2026, 12:00". Any other text stays as it is. */
export const dateText = (s: string) => s.replace(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?$/, (_, date, time) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) + (time ? `, ${time}` : ''))

/** 15-minute block start, "HH:MM" */
export const blockTime = (b: number) => `${String(Math.floor(b / 4) % 24).padStart(2, '0')}:${String((b % 4) * 15).padStart(2, '0')}`
/** Index (0-95) of the running 15-minute block in Indian time, whatever the device's time zone. */
export const blockAt = (ms: number) => Math.floor(((ms / 60000 + 330) % 1440) / 15)
