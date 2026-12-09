// The book's printed page labels for navigation (F-004). Imports types only, so it runs in Node
// tests.
import type { PdfDocument } from '../../pdf/types'

/**
 * The labels (one per page), or null when the book has none, they can't be read, or there isn't
 * exactly one per page. Warns with the error's name only, never a label (D10).
 */
export async function loadPageLabels(
  doc: PdfDocument,
  warn: (message: string) => void
): Promise<string[] | null> {
  let labels: string[] | null
  try {
    labels = await doc.getPageLabels()
  } catch (error) {
    warn(`[navigation] page labels unavailable: ${error instanceof Error ? error.name : 'unknown'}`)
    return null
  }
  if (labels === null) return null
  if (labels.length !== doc.pageCount) {
    warn('[navigation] page labels unavailable: wrong count')
    return null
  }
  return labels
}
