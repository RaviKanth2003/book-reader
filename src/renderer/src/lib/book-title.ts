// The title a card (and the toolbar and window title) shows (F-027 AC-2). Pure.
import type { BookTitle } from '../../../shared/ipc'

const MAX_TITLE_CHARS = 120
const GENERIC = new Set(['untitled', 'untitled document', 'document', 'title'])
const PRODUCER_PREFIXES = ['microsoft word - ', 'microsoft powerpoint - ', 'microsoft excel - ']
const FILE_ENDINGS = ['.doc', '.docx', '.indd', '.tex', '.pdf', '.qxd']

/** Tab, CR and LF become spaces; other control characters and U+FFFD go; trimmed and collapsed. */
function clean(text: string): string {
  const kept = Array.from(text.replace(/[\t\r\n]/g, ' '))
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0
      return code > 0x1f && (code < 0x7f || code > 0x9f) && code !== 0xfffd
    })
    .join('')
  return kept.replace(/\s+/g, ' ').trim()
}

function isSensible(title: string): boolean {
  if (title === '' || [...title].length > MAX_TITLE_CHARS) return false
  if (!/[\p{L}\p{N}]/u.test(title)) return false
  const lower = title.toLowerCase()
  if (GENERIC.has(lower)) return false
  if (PRODUCER_PREFIXES.some((prefix) => lower.startsWith(prefix))) return false
  return !FILE_ENDINGS.some((ending) => lower.endsWith(ending))
}

function cleanFileName(fileName: string): string {
  const cleaned = fileName
    .replace(/\.pdf$/i, '')
    .replace(/[+_]/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
  return cleaned === '' ? fileName : cleaned
}

/** The PDF's own title when sensible, else the cleaned file name. Never returns ''. */
export function displayTitle(metaTitle: string | null, fileName: string): string {
  if (metaTitle !== null) {
    const cleaned = clean(metaTitle)
    if (isSensible(cleaned)) return cleaned
  }
  return cleanFileName(fileName)
}

/** A card's text: the title once read, else the cleaned file name. */
export function cardTitle(title: BookTitle | undefined, fileName: string): string {
  return displayTitle(title !== undefined && title.state === 'read' ? title.title : null, fileName)
}
