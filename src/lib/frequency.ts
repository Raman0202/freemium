/** Allowed grid frequency, Hz: Grid Code 2023, regulation 30(1). */
export const HZ_BAND: [number, number] = [49.9, 50.05]
/** Past these it is critical. 50.10 Hz is where deviation charges change again; 49.85 Hz is the same step below the band. */
export const HZ_CRITICAL: [number, number] = [49.85, 50.1]

/** Where a reading stands, judged on the two decimals that are shown. */
export function hzLevel(hz: number): 'normal' | 'alert' | 'critical' {
  const v = Math.round(hz * 100) / 100
  if (v < HZ_CRITICAL[0] || v > HZ_CRITICAL[1]) return 'critical'
  return v < HZ_BAND[0] || v > HZ_BAND[1] ? 'alert' : 'normal'
}
