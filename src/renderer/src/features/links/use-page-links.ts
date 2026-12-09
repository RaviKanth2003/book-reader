// F-025: one shown page's links and geometry, read from pdf/ (cached there per page). F-008: the
// geometry (view box, origin, /Rotate) replaces the rotation and page size, so links and
// highlights are drawn in one frame.
import { useEffect, useState } from 'react'
import type { PageGeometry, PageLink, PdfDocument } from '../../pdf'

export interface PageLinks {
  links: PageLink[]
  geometry: PageGeometry
}

interface LoadedState {
  doc: PdfDocument
  page: number
  value: PageLinks | null
}

/**
 * The page's links and geometry, or null until both are known (or when they can't be read: pdf/
 * logs that). An answer for another document or page is never returned.
 */
export function usePageLinks(doc: PdfDocument, page: number): PageLinks | null {
  const [state, setState] = useState<LoadedState | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([doc.getLinks(page), doc.getPageGeometry(page)]).then(
      ([links, geometry]) => {
        if (active) setState({ doc, page, value: { links, geometry } })
      },
      () => {
        // getLinks or getPageGeometry already logged why (page number and error name only); the
        // page has no links.
        if (active) setState({ doc, page, value: null })
      }
    )
    return () => {
      active = false
    }
  }, [doc, page])

  return state !== null && state.doc === doc && state.page === page ? state.value : null
}
