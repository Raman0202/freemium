/** Level 1, shown to users as "Basic", is every section page. Level 2, shown to users as "Premium", is every full view opened from them. */
export type Level = 1 | 2
export type Account = { name: string; email: string; level: Level }

/** Reads a stored account. Anything malformed counts as signed out. */
export function parseAccount(raw: string | null): Account | null {
  try {
    const a = JSON.parse(raw ?? 'null')
    return typeof a?.name === 'string' && a.name && typeof a.email === 'string' ? { name: a.name.slice(0, 80), email: a.email.slice(0, 254), level: a.level === 2 ? 2 : 1 } : null
  } catch {
    return null
  }
}

/** "asha.rao@example.com" gives "Asha Rao". */
export const nameFrom = (email: string) => email.split('@')[0].split(/[._+-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || email
export const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
