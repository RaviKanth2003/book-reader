// F-017: the Markdown for one book's highlights. Pure. Every text that comes from the PDF or the
// reader goes through `escapeMarkdown`, so nothing becomes markup while the raw file stays readable.
// F-029: a cross-page highlight is one quote (the joined sentence) under its first page's heading,
// with its colour and note once; the count is the number of highlights the reader sees.
import type { Highlight } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
import { displayTitle } from './book-title'
import { colorLabel } from './highlight-color'
import { groupHighlights, type HighlightRow } from './highlight-groups'
import { rowLabel, sortRows, AREA_ROW_TEXT } from './highlight-order'

/**
 * A backslash before every `\` `` ` `` `*` `_` `[` `]` `<` `>` `&` `|` `~`, before a line-start `#`,
 * `+`, `-` or `=`, and before the `.` or `)` that follows a line-start number (`1\.`).
 */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_[\]<>&|~]/g, '\\$&')
    .replace(/^( *)([#+=-])/, '$1\\$2')
    .replace(/^( *)(\d+)([.)])/, '$1$2\\$3')
}

/** `YYYY-MM-DD` in local time. */
export function localDateString(now: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const SUFFIX = ' - highlights.md'
const MAX_FILE_NAME_CHARS = 200

/** `<name without .pdf> - highlights.md`; Windows-invalid characters become `_`; at most 200 characters. */
export function exportFileName(bookFileName: string): string {
  // eslint-disable-next-line no-control-regex
  const safe = bookFileName.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
  let base = safe.slice(0, MAX_FILE_NAME_CHARS - SUFFIX.length)
  // Never end on half of a surrogate pair.
  if (/[\ud800-\udbff]$/.test(base)) base = base.slice(0, -1)
  return `${base}${SUFFIX}`
}

/**
 * The heading and the suggested file name of an export: the book's title as the cards show it
 * (F-027), not the raw file name. `metaTitle` is the PDF's own title, or null.
 */
export function exportNames(metaTitle: string | null, bookFileName: string): { title: string; fileName: string } {
  const title = displayTitle(metaTitle, bookFileName)
  return { title, fileName: exportFileName(title) }
}

function quoteOf(row: HighlightRow): string {
  if (row.text === null) return `*${AREA_ROW_TEXT}*`
  return escapeMarkdown(row.text.replace(/\s*[\r\n]+\s*/g, ' '))
}

function noteOf(note: string): string {
  const noteLines = note.split(/\r\n|\r|\n/)
  // A trailing line break would leave a stray backslash at the end.
  while (noteLines.length > 1 && noteLines[noteLines.length - 1] === '') noteLines.pop()
  return noteLines
    .map(escapeMarkdown)
    .join('\\\n')
}

export function highlightsToMarkdown(input: {
  title: string
  highlights: readonly Highlight[]
  labels: readonly string[] | null
  geometries: ReadonlyMap<number, PageGeometry>
  exportedOn: string
}): string {
  const rows = sortRows(groupHighlights(input.highlights), input.geometries)
  const count = rows.length
  const lines: string[] = [
    `# ${escapeMarkdown(input.title)}`,
    '',
    `${count} ${count === 1 ? 'highlight' : 'highlights'}, exported from Book Reader on ${input.exportedOn}.`,
    ''
  ]
  let page = -1
  for (const row of rows) {
    if (row.page !== page) {
      page = row.page
      lines.push(`## ${escapeMarkdown(rowLabel(page, input.labels))}`, '')
    }
    const { note } = row
    lines.push(
      `> ${quoteOf(row)}`,
      '',
      `*${colorLabel(row.color)}*${note === null ? '' : ` — ${noteOf(note)}`}`,
      ''
    )
  }
  return lines.join('\n')
}
