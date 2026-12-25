// F-047: the one source of the highlights' row order. The panel (usePanelRows) and the J/K keys
// (step-highlight) both read it, so they can never disagree.
//
// The order needs each page's geometry (rotation, box origin), which pdf/ reads per page and
// asynchronously. Reading starts when the book's highlights load, panel open or not: at most 4
// requests at a time, applied in one state update per 50 ms. Until a page's geometry is here it
// counts as unrotated; only a rotated page can reorder, and only within itself. A geometry that
// can't be read leaves its page unrotated (pdf/ logs why).
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { Highlight } from '../../../../shared/ipc'
import type { HighlightRow } from '../../lib/highlight-groups'
import { sortRows } from '../../lib/highlight-order'
import type { PageGeometry, PdfDocument } from '../../pdf'
import type { HighlightsStore } from '../../stores/highlights-store'
import type { OpenBookStore } from '../../stores/open-book-store'
import { rowsOf } from '../highlights/highlight-rows'
import { knownGeometry } from '../highlights/use-page-geometry'

const MAX_REQUESTS = 4
const APPLY_EVERY_MS = 50

export interface RowOrderState {
  /** The document the geometries belong to. */
  doc: PdfDocument | null
  geometries: ReadonlyMap<number, PageGeometry>
}

/** The highlights' rows in order, with the geometries given and those already known elsewhere. */
export function orderedRows(
  doc: PdfDocument | null,
  highlights: readonly Highlight[],
  geometries: ReadonlyMap<number, PageGeometry>
): HighlightRow[] {
  const pages = new Map(geometries)
  if (doc !== null) {
    for (const h of highlights) {
      if (!pages.has(h.page)) {
        const known = knownGeometry(doc, h.page)
        if (known !== undefined) pages.set(h.page, known)
      }
    }
  }
  return sortRows(rowsOf(highlights).rows, pages)
}

export function createRowOrderSource(deps: { books: OpenBookStore; highlights: HighlightsStore }): {
  store: StoreApi<RowOrderState>
  /** The open book's rows in order; [] unless its highlights are 'ok' or 'changed'. */
  rows(): HighlightRow[]
  /** Follows both stores; returns the unsubscribe. */
  start(): () => void
} {
  const { books, highlights } = deps
  const store = createStore<RowOrderState>()(() => ({ doc: null, geometries: new Map<number, PageGeometry>() }))

  // The reading for one document; `token` changes with it, so late answers are ignored.
  let doc: PdfDocument | null = null
  let token = 0
  let found = new Map<number, PageGeometry>()
  let waiting: number[] = []
  const reading = new Set<number>()
  let timer: ReturnType<typeof setTimeout> | null = null

  const scheduleApply = (): void => {
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      store.setState({ doc, geometries: new Map(found) })
    }, APPLY_EVERY_MS)
  }

  const pump = (): void => {
    while (doc !== null && reading.size < MAX_REQUESTS) {
      const page = waiting.shift()
      if (page === undefined) return
      const started = token
      reading.add(page)
      doc.getPageGeometry(page).then(
        (geometry) => {
          if (started !== token) return
          reading.delete(page)
          found.set(page, geometry)
          scheduleApply()
          pump()
        },
        () => {
          if (started !== token) return
          reading.delete(page)
          pump()
        }
      )
    }
  }

  const reset = (next: PdfDocument | null): void => {
    doc = next
    token += 1
    found = new Map()
    waiting = []
    reading.clear()
    if (timer !== null) clearTimeout(timer)
    timer = null
    store.setState({ doc, geometries: new Map() })
  }

  /** The highlights the order is made of: none while they are loading or failed. */
  const loaded = (): readonly Highlight[] => {
    const state = highlights.getState()
    return state.status === 'ok' || state.status === 'changed' ? state.highlights : []
  }

  const sync = (): void => {
    const current = books.getState().document
    if (current !== doc) reset(current)
    if (doc === null) return
    waiting = []
    let added = false
    for (const page of [...new Set(loaded().map((h) => h.page))].sort((a, b) => a - b)) {
      if (found.has(page) || reading.has(page)) continue
      const known = knownGeometry(doc, page)
      if (known === undefined) waiting.push(page)
      else {
        found.set(page, known)
        added = true
      }
    }
    if (added) scheduleApply()
    pump()
  }

  return {
    store,
    rows: () => {
      const current = books.getState().document
      if (current === null) return []
      const { geometries, doc: of } = store.getState()
      return orderedRows(current, loaded(), of === current ? geometries : new Map())
    },
    start: () => {
      const stopBooks = books.subscribe((state, previous) => {
        if (state.document !== previous.document) sync()
      })
      const stopHighlights = highlights.subscribe((state, previous) => {
        if (state.highlights !== previous.highlights || state.status !== previous.status) sync()
      })
      sync()
      return () => {
        stopBooks()
        stopHighlights()
        reset(null)
      }
    }
  }
}
