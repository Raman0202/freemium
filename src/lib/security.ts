/**
 * What the built page may load and run: only its own files. The build puts it in index.html (vite.config.ts).
 * A new outside service, such as sign-in, payment or Vidyut AI, needs its address added here, usually under connect-src.
 */
export const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' data:", "connect-src 'self'", "manifest-src 'self'",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'", // forms are handled in the page and never posted
  "require-trusted-types-for 'script'", "trusted-types 'none'", 'upgrade-insecure-requests',
].join('; ')

/** Longest text a field takes. */
export const MAX = { search: 100, ask: 500, chat: 4000 }

export const FILE_TYPES = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt']
export const FILE_RULE = 'PDF, Word, Excel, CSV or text, up to 20 MB'
/** Whether a file may be attached. The server has to check the content again: a name proves nothing. */
export const fileAllowed = (f: { name: string; size: number }) => f.size > 0 && f.size <= 20 * 1024 * 1024 && FILE_TYPES.some((t) => f.name.toLowerCase().endsWith(t))
/** Text from outside without control and direction characters, which can make "exe.pdf" out of "fdp.exe". */
export const plain = (text: string) => text.replace(/\p{C}/gu, '')
