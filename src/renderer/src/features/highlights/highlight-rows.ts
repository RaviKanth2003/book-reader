// F-029: the open book's highlights folded into rows (lib/highlight-groups), once per list. The
// store replaces its `highlights` array on every change, so the array itself is the cache key: the
// panel, every page's highlight layer and the floating controls share one fold (5,000 highlights).
import type { Highlight } from '../../../../shared/ipc'
import { groupHighlights, rowIndex, type HighlightRow } from '../../lib/highlight-groups'

export interface HighlightRows {
  rows: HighlightRow[]
  /** Every part id → its row. */
  byId: Map<string, HighlightRow>
}

const cache = new WeakMap<readonly Highlight[], HighlightRows>()

export function rowsOf(highlights: readonly Highlight[]): HighlightRows {
  let found = cache.get(highlights)
  if (found === undefined) {
    const rows = groupHighlights(highlights)
    found = { rows, byId: rowIndex(rows) }
    cache.set(highlights, found)
  }
  return found
}
