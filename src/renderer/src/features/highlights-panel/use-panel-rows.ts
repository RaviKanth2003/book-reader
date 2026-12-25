// F-010: the panel's rows. The open book's highlights (F-007's store), in the order of the shared
// row source (row-order.ts, F-047: also what J and K walk) and turned into rows with the page
// labels (F-004's lookup). F-029: a cross-page highlight (a linked pair) is one row, placed by its
// first part.
import { useMemo } from 'react'
import { useStore } from 'zustand'
import type { Highlight } from '../../../../shared/ipc'
import { panelRowOf, type PanelRowData } from '../../lib/highlight-order'
import { chapterList, type Chapter } from '../../lib/scrubber'
import type { OutlineEntry, PageGeometry, PdfDocument } from '../../pdf'
import { useContents } from '../contents-panel'
import { usePageLabels } from '../navigation/use-page-labels'
import { rowOrder } from '.'
import { orderedRows } from './row-order'

const NO_GEOMETRIES: ReadonlyMap<number, PageGeometry> = new Map()

const NO_ENTRIES: OutlineEntry[] = []

/**
 * F-048: F-038's chapters of the open book, [] until the outline is there (or when it failed). The
 * outline is asked for by the navigation, once per book; this only reads it.
 */
export function usePanelChapters(doc: PdfDocument | null): Chapter[] {
  const entries = useContents((state) =>
    state.document === doc && state.status === 'ok' ? state.entries : NO_ENTRIES
  )
  return useMemo(() => (doc === null ? [] : chapterList(entries, doc.pageCount)), [entries, doc])
}

/** The rows in panel order for the open book's highlights. */
export function usePanelRows(doc: PdfDocument | null, highlights: readonly Highlight[]): PanelRowData[] {
  const labels = usePageLabels(doc) ?? null
  const geometries = useStore(rowOrder.store, (state) => (state.doc === doc ? state.geometries : NO_GEOMETRIES))
  return useMemo(
    () => orderedRows(doc, highlights, geometries).map((row) => panelRowOf(row, labels)),
    [doc, highlights, geometries, labels]
  )
}
