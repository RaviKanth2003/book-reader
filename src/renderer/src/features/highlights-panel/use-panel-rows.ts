// F-010: the panel's rows. The open book's highlights (F-007's store), sorted (lib/highlight-order)
// and turned into rows with the page labels (F-004's lookup). F-029: a cross-page highlight (a linked
// pair) is one row, placed by its first part.
//
// The order needs each page's geometry (rotation, box origin), which pdf/ reads per page and
// asynchronously. The rows are shown at once with the geometries already known (others count as
// unrotated), and re-sorted as the rest arrive: at most 4 requests at a time, applied in one state
// update per 50 ms. Only a rotated page can reorder, and only within itself. A geometry that
// can't be read leaves its page unrotated (pdf/ logs why).
import { useEffect, useMemo, useState } from 'react'
import type { Highlight } from '../../../../shared/ipc'
import { warn } from '../../app-log'
import { panelRowOf, sortRows, type PanelRowData } from '../../lib/highlight-order'
import type { PageGeometry, PdfDocument } from '../../pdf'
import { rowsOf } from '../highlights/highlight-rows'
import { knownGeometry } from '../highlights/use-page-geometry'
import { loadPageLabels } from '../navigation/load-page-labels'

const MAX_REQUESTS = 4
const APPLY_EVERY_MS = 50

interface LabelsState {
  doc: PdfDocument
  labels: readonly string[] | null
}

interface GeometriesState {
  doc: PdfDocument
  pages: ReadonlyMap<number, PageGeometry>
}

const NO_GEOMETRIES: ReadonlyMap<number, PageGeometry> = new Map()

/** The book's page labels, once per document (BookView and Navigation read them too: cheap). */
function useLabels(doc: PdfDocument | null): readonly string[] | null {
  const [state, setState] = useState<LabelsState | null>(null)
  useEffect(() => {
    if (doc === null) return
    let active = true
    void loadPageLabels(doc, warn).then((labels) => {
      if (active) setState({ doc, labels })
    })
    return () => {
      active = false
    }
  }, [doc])
  return state !== null && state.doc === doc ? state.labels : null
}

/** The geometries of the highlights' pages, read a few at a time. */
function useGeometries(doc: PdfDocument | null, highlights: readonly Highlight[]): ReadonlyMap<number, PageGeometry> {
  const [state, setState] = useState<GeometriesState | null>(null)
  // The distinct pages, as one string so a highlight added on a page already read changes nothing.
  const pageList = useMemo(
    () => [...new Set(highlights.map((h) => h.page))].sort((a, b) => a - b).join(','),
    [highlights]
  )

  useEffect(() => {
    if (doc === null || pageList === '') return
    let active = true
    const found = new Map<number, PageGeometry>()
    const waiting: number[] = []
    for (const page of pageList.split(',').map(Number)) {
      const known = knownGeometry(doc, page)
      if (known === undefined) waiting.push(page)
      else found.set(page, known)
    }
    let timer: number | null = null
    const apply = (): void => {
      timer = null
      if (active) setState({ doc, pages: new Map(found) })
    }
    const scheduleApply = (): void => {
      if (timer === null) timer = window.setTimeout(apply, APPLY_EVERY_MS)
    }
    const next = (): void => {
      const page = waiting.shift()
      if (page === undefined || !active) return
      doc.getPageGeometry(page).then(
        (geometry) => {
          found.set(page, geometry)
          scheduleApply()
          next()
        },
        () => next()
      )
    }
    if (found.size > 0) scheduleApply()
    for (let i = 0; i < MAX_REQUESTS; i++) next()
    return () => {
      active = false
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [doc, pageList])

  return state !== null && state.doc === doc ? state.pages : NO_GEOMETRIES
}

/** The rows in panel order for the open book's highlights. */
export function usePanelRows(doc: PdfDocument | null, highlights: readonly Highlight[]): PanelRowData[] {
  const labels = useLabels(doc)
  const geometries = useGeometries(doc, highlights)
  return useMemo(() => {
    // Pages with no geometry read yet count as unrotated; the known ones are used at once.
    const pages = new Map(geometries)
    if (doc !== null) {
      for (const h of highlights) {
        if (!pages.has(h.page)) {
          const known = knownGeometry(doc, h.page)
          if (known !== undefined) pages.set(h.page, known)
        }
      }
    }
    return sortRows(rowsOf(highlights).rows, pages).map((row) => panelRowOf(row, labels))
  }, [doc, highlights, geometries, labels])
}
