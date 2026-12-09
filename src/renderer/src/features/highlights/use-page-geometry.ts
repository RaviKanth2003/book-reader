// F-008: one page's PageGeometry, read from pdf/ (cached there per page). The geometries already
// known are also kept here per document, so code that runs on a click or a key (the selection
// reader, the "Highlight" action, the floating buttons) can read them at once.
import { useEffect, useState } from 'react'
import type { PageGeometry, PdfDocument } from '../../pdf'

const known = new WeakMap<PdfDocument, Map<number, PageGeometry>>()

/** The page's geometry if some component has read it already; else undefined. */
export function knownGeometry(doc: PdfDocument, page: number): PageGeometry | undefined {
  return known.get(doc)?.get(page)
}

function remember(doc: PdfDocument, page: number, geometry: PageGeometry): void {
  const pages = known.get(doc) ?? new Map<number, PageGeometry>()
  pages.set(page, geometry)
  known.set(doc, pages)
}

interface LoadedState {
  doc: PdfDocument
  page: number
  geometry: PageGeometry | null
}

/**
 * The page's geometry, or null until it is known (or when it can't be read: pdf/ logs that). An
 * answer for another document or page is never returned.
 */
export function usePageGeometry(doc: PdfDocument, page: number): PageGeometry | null {
  const [state, setState] = useState<LoadedState | null>(null)

  useEffect(() => {
    let active = true
    doc.getPageGeometry(page).then(
      (geometry) => {
        remember(doc, page, geometry)
        if (active) setState({ doc, page, geometry })
      },
      () => {
        if (active) setState({ doc, page, geometry: null })
      }
    )
    return () => {
      active = false
    }
  }, [doc, page])

  if (state !== null && state.doc === doc && state.page === page) return state.geometry
  return knownGeometry(doc, page) ?? null
}
