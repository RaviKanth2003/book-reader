// F-009: a page's F-024 kind ('text' or 'scanned'), for the area tool and (F-010) the text layer:
// asked once per document and page; a failure gives null (the page then gets neither tool), and
// the answer for another document or page is never used.
import { useEffect, useState } from 'react'
import type { PageKind, PdfDocument } from '../../pdf'

interface KindState {
  doc: PdfDocument
  page: number
  kind: PageKind | null
}

/** The page's kind; null when it can't be read, undefined while it is being asked. */
export function usePageKind(doc: PdfDocument, page: number): PageKind | null | undefined {
  const [state, setState] = useState<KindState | null>(null)

  useEffect(() => {
    let active = true
    doc.getPageKind(page).then(
      (kind) => {
        if (active) setState({ doc, page, kind })
      },
      () => {
        // getPageKind logged why.
        if (active) setState({ doc, page, kind: null })
      }
    )
    return () => {
      active = false
    }
  }, [doc, page])

  if (state === null || state.doc !== doc || state.page !== page) return undefined
  return state.kind
}
