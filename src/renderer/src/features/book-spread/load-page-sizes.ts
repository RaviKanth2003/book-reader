// Every page's size for the book view (F-003). Imports types only, so it runs in Node tests.
import type { PdfDocument, Size } from '../../pdf/types'

/**
 * All page sizes (after /Rotate, in PDF units), or null when they can't be read or there isn't
 * exactly one per page. Warns once with the error's name, never the page text (D10).
 */
export async function loadPageSizes(
  doc: PdfDocument,
  warn: (message: string) => void
): Promise<Size[] | null> {
  let sizes: Size[]
  try {
    sizes = await doc.getPageSizes()
  } catch (error) {
    warn(`[book-view] page sizes unavailable: ${error instanceof Error ? error.name : 'unknown'}`)
    return null
  }
  if (sizes.length !== doc.pageCount) {
    warn(`[book-view] page sizes unavailable: ${sizes.length} sizes for ${doc.pageCount} pages`)
    return null
  }
  return sizes
}
