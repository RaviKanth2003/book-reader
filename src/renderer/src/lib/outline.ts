// F-013: the contents panel's pure logic: the visible rows of the outline tree and the entry that
// holds the current page. No DOM, no I/O.
import type { OutlineEntry, OutlineTarget } from '../pdf/types'

export interface OutlineRow {
  id: string
  title: string
  level: number
  target: OutlineTarget
  hasChildren: boolean
  expanded: boolean
}

/** The rows in document order; the children of a collapsed entry (and theirs) are left out. The input is not changed. */
export function flattenOutline(entries: OutlineEntry[], collapsed: ReadonlySet<string>): OutlineRow[] {
  const rows: OutlineRow[] = []
  // Iterative: a stack of [entry, level], pushed in reverse so the first child pops first.
  const stack: Array<{ entry: OutlineEntry; level: number }> = []
  for (let i = entries.length - 1; i >= 0; i -= 1) stack.push({ entry: entries[i]!, level: 0 })
  while (stack.length > 0) {
    const { entry, level } = stack.pop()!
    const hasChildren = entry.children.length > 0
    const expanded = hasChildren && !collapsed.has(entry.id)
    rows.push({ id: entry.id, title: entry.title, level, target: entry.target, hasChildren, expanded })
    if (expanded) {
      for (let i = entry.children.length - 1; i >= 0; i -= 1) stack.push({ entry: entry.children[i]!, level: level + 1 })
    }
  }
  return rows
}

/**
 * The last row in document order whose page entry has page <= `currentPage`; rows without a page
 * are skipped; null before the first. Give it the fully expanded rows.
 */
export function currentEntryId(rows: OutlineRow[], currentPage: number): string | null {
  let found: string | null = null
  for (const row of rows) {
    if (row.target.kind === 'page' && row.target.page <= currentPage) found = row.id
  }
  return found
}
