// F-027: the title of an open document. DOM-free, so the open flow can import it without loading PDF.js.
import type { PdfDocument } from './types'

/** The document's raw title (XMP, then Info) or null. Never rejects. */
export async function readTitle(doc: PdfDocument): Promise<string | null> {
  try {
    return await doc.getMetadataTitle()
  } catch {
    return null
  }
}
