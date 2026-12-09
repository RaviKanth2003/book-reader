// F-029: the highlights as the reader sees them. A linked pair (two items, one `groupId`, pages n and
// n+1; the rule is shared with main in `shared/highlight-pairs.ts`) is one row; every other item is
// a row of its own. Pure: the panel, the count, the export and the highlight layer all fold the
// store's items through this.
//
//   items ──► groupMembers (one pass) ──► one row per single, one row per valid pair
//             row: parts in page order · text = parts joined with one space · colour and note
//                  from the first part (an older build may have changed one half)
import { groupMembers, inPageOrder, isLinkedPair } from '../../../shared/highlight-pairs'
import type { Highlight, HighlightColor } from '../../../shared/ipc'
import { displayColor, displayNote } from './highlight-color'

/** One highlight for the reader: one item, or the two parts of a cross-page highlight. */
export interface HighlightRow {
  /** The first part's id: the row's key, and the jump and delete target. */
  id: string
  /** 1 or 2 ids, page order. */
  ids: string[]
  /** Page order. */
  parts: Highlight[]
  /** The first part's page. */
  page: number
  /** The last part's page (= `page` for a single). */
  lastPage: number
  kind: 'text' | 'area'
  /** The text parts joined with one space; null for an area highlight. */
  text: string | null
  /** The first part's colour (Sunny for a missing or unknown one). */
  color: HighlightColor
  /** The first part's note, or null. */
  note: string | null
}

function rowOf(parts: Highlight[]): HighlightRow {
  const first = parts[0] as Highlight
  const last = parts[parts.length - 1] as Highlight
  return {
    id: first.id,
    ids: parts.map((part) => part.id),
    parts,
    page: first.page,
    lastPage: last.page,
    kind: first.kind,
    text: first.kind === 'area' ? null : parts.map((part) => part.text ?? '').join(' '),
    color: displayColor(first),
    note: displayNote(first)
  }
}

/**
 * The rows, in order of first appearance in `highlights` (a pair appears where its first stored
 * part does). One pass plus one map (F-010 AC-6: 5,000 highlights). The input is untouched.
 */
export function groupHighlights(highlights: readonly Highlight[]): HighlightRow[] {
  const members = groupMembers(highlights)
  const rows: HighlightRow[] = []
  /** Groups already given their row. */
  const done = new Set<string>()
  for (const item of highlights) {
    const group = typeof item.groupId === 'string' ? item.groupId : null
    const parts = group === null ? undefined : members.get(group)
    if (group !== null && parts !== undefined && isLinkedPair(parts)) {
      if (done.has(group)) continue
      done.add(group)
      rows.push(rowOf(inPageOrder(parts)))
    } else {
      rows.push(rowOf([item]))
    }
  }
  return rows
}

/** Every part id → its row. */
export function rowIndex(rows: readonly HighlightRow[]): Map<string, HighlightRow> {
  const index = new Map<string, HighlightRow>()
  for (const row of rows) {
    for (const part of row.parts) index.set(part.id, row)
  }
  return index
}

/** The first part on a shown page (the note badge and the floating controls anchor to it); else the first part. */
export function firstShownPart(row: HighlightRow, shownPages: readonly number[]): Highlight {
  return row.parts.find((part) => shownPages.includes(part.page)) ?? (row.parts[0] as Highlight)
}

/**
 * Whether picking `color` changes anything: a part whose stored colour isn't `color` (a missing
 * colour counts, as before F-029). So a pick equal to the drawn colour still brings a pair whose
 * halves differ (an older build changed one) back together.
 */
export function needsRecolor(row: HighlightRow, color: HighlightColor): boolean {
  return row.parts.some((part) => part.color !== color)
}
