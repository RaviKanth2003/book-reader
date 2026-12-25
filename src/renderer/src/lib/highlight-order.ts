// F-010: the highlights panel's order and row text. Pure, so every rotation and label case is
// unit-tested.
//
//   order: page ─► top edge of the first rect as shown (rotation and box origin count) ─►
//          createdAt ─► id (a stable last resort). Reading direction never changes it.
//   label: "xii · page 13" when the book's label differs from the number, else "Page 13" (D16:
//          the page number is stored, the label is only shown). A cross-page highlight (F-029):
//          "Pages 2–3", or "xii–xiii · pages 13–14".
//   rows (F-029): a row is placed by its first part, as a single highlight would be.
import type { Highlight, HighlightColor } from '../../../shared/ipc'
import type { HighlightRow } from './highlight-groups'
import type { PageGeometry } from '../pdf/types'
import { linkBox } from './link-geometry'
import { chapterAt, type Chapter } from './scrubber'

/**
 * The top edge of the highlight's first rect as shown, in PDF units from the shown page's top.
 * With no geometry (not read yet, or unreadable) the page counts as unrotated: the higher rect
 * (larger y) comes first, which is what linkBox gives at rotation 0.
 */
function shownTop(highlight: Highlight, geometry: PageGeometry | undefined): number {
  const rect = highlight.rects[0]
  if (rect === undefined) return 0
  if (geometry === undefined) return -Math.max(rect[1], rect[3])
  const sideways = geometry.rotation === 90 || geometry.rotation === 270
  const unitSize = sideways
    ? { width: geometry.height, height: geometry.width }
    : { width: geometry.width, height: geometry.height }
  return linkBox(rect, geometry, unitSize).y
}

/** The panel's order (see the top of the file). Returns a new array; the input is untouched. */
export function sortHighlights(
  highlights: readonly Highlight[],
  geometries: ReadonlyMap<number, PageGeometry>
): Highlight[] {
  const keyed = highlights.map((highlight) => ({
    highlight,
    top: shownTop(highlight, geometries.get(highlight.page))
  }))
  keyed.sort((a, b) => {
    const x = a.highlight
    const y = b.highlight
    if (x.page !== y.page) return x.page - y.page
    if (a.top !== b.top) return a.top - b.top
    if (x.createdAt !== y.createdAt) return x.createdAt < y.createdAt ? -1 : 1
    if (x.id !== y.id) return x.id < y.id ? -1 : 1
    return 0
  })
  return keyed.map((entry) => entry.highlight)
}

/** F-029: the rows in the panel's order, each placed by its first part. A new array. */
export function sortRows(
  rows: readonly HighlightRow[],
  geometries: ReadonlyMap<number, PageGeometry>
): HighlightRow[] {
  const byFirstPart = new Map<Highlight, HighlightRow>()
  for (const row of rows) {
    const first = row.parts[0]
    if (first !== undefined) byFirstPart.set(first, row)
  }
  return sortHighlights([...byFirstPart.keys()], geometries).map((first) => byFirstPart.get(first) as HighlightRow)
}

/**
 * F-047: the row one step from the selected one, in the order given (`rows` is already sorted).
 * With nothing selected (or an id in no row) the step starts from the shown spread: forwards at the
 * first row on or after its first page, backwards at the last row on or before its last page.
 */
export function stepRow(
  rows: readonly HighlightRow[],
  shownPages: readonly number[],
  selectedId: string | null,
  dir: 1 | -1
): { id: string } | 'end' {
  const at = selectedId === null ? -1 : rows.findIndex((row) => row.ids.includes(selectedId))
  let found: HighlightRow | undefined
  if (at !== -1) found = rows[at + dir]
  else if (dir === 1) {
    const from = shownPages[0]
    found = from === undefined ? undefined : rows.find((row) => row.page >= from)
  } else {
    const to = shownPages[shownPages.length - 1]
    found = to === undefined ? undefined : [...rows].reverse().find((row) => row.page <= to)
  }
  return found === undefined ? 'end' : { id: found.id }
}

/**
 * The row's page text: `"<label> · page <n>"` when the label differs from `<n>`, else `"Page <n>"`.
 * F-029, a row over two pages (`lastPage` > `page`): `"<l1>–<l2> · pages <n>–<m>"` when either label
 * differs from its number, else `"Pages <n>–<m>"`.
 */
export function rowLabel(page: number, labels: readonly string[] | null, lastPage: number = page): string {
  const isPlain = (n: number): boolean => {
    const label = labels?.[n - 1]
    return label === undefined || label === String(n)
  }
  if (lastPage !== page) {
    if (isPlain(page) && isPlain(lastPage)) return `Pages ${page}–${lastPage}`
    const labelOf = (n: number): string => labels?.[n - 1] ?? String(n)
    return `${labelOf(page)}–${labelOf(lastPage)} · pages ${page}–${lastPage}`
  }
  if (isPlain(page)) return `Page ${page}`
  return `${labels?.[page - 1] ?? ''} · page ${page}`
}

/** What one panel row shows. */
export interface PanelRowData {
  id: string
  /** F-029: the ids of the row's items (one, or the two parts of a cross-page highlight), page order. */
  ids: string[]
  page: number
  kind: 'text' | 'area'
  label: string
  /** The snippet (whitespace collapsed for display), or "Area highlight". */
  text: string
  /** F-016: the highlight's color (Sunny for a missing or unknown one). */
  color: HighlightColor
  /** F-016: the note, or null (none, or not a valid note). */
  note: string | null
}

export const AREA_ROW_TEXT = 'Area highlight'

/** One panel row from one row of `groupHighlights` (F-029: a pair's text is the joined sentence). */
export function panelRowOf(row: HighlightRow, labels: readonly string[] | null): PanelRowData {
  const text = row.text === null ? AREA_ROW_TEXT : row.text.replace(/\s+/g, ' ').trim()
  return {
    id: row.id,
    ids: [...row.ids],
    page: row.page,
    kind: row.kind,
    label: rowLabel(row.page, labels, row.lastPage),
    text,
    color: row.color,
    note: row.note
  }
}

/**
 * Where the focus goes after the row `deletedId` is deleted (AC-3): the next row, else the
 * previous one, else the panel's close button.
 */
export function focusAfterDelete(ids: readonly string[], deletedId: string): string | 'close' {
  const index = ids.indexOf(deletedId)
  if (index === -1) return ids[0] ?? 'close'
  return ids[index + 1] ?? ids[index - 1] ?? 'close'
}

/** F-048: the rows in the pressed colours, in the same order; with none pressed, every row. */
export function filterRows<T extends { color: HighlightColor }>(
  rows: readonly T[],
  colours: ReadonlySet<HighlightColor>
): T[] {
  return colours.size === 0 ? [...rows] : rows.filter((row) => colours.has(row.color))
}

/** F-048: one item of the panel's list: a chapter header or a highlight's row. */
export type PanelItem = { kind: 'header'; title: string; count: number } | { kind: 'row'; row: PanelRowData }

/**
 * F-048: a header before each chapter's rows (F-038's rule, by the row's first page). `rows` are in
 * page order. Rows before the first chapter, and a book without chapters, get no header; a chapter
 * without rows gets none either. Two chapters with one title stay two.
 */
export function groupRows(rows: readonly PanelRowData[], chapters: readonly Chapter[]): PanelItem[] {
  const items: PanelItem[] = []
  let chapter: Chapter | null = null
  let header: Extract<PanelItem, { kind: 'header' }> | null = null
  for (const row of rows) {
    const next = chapterAt(chapters, row.page)
    if (next !== null && next !== chapter) {
      header = { kind: 'header', title: next.title, count: 0 }
      items.push(header)
    }
    chapter = next
    if (header !== null) header.count += 1
    items.push({ kind: 'row', row })
  }
  return items
}
