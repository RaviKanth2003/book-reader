// The one label source of the screen (F-040): the PDF's labels read once per document, then the
// saved page number offset applied on every change of the offset (no second PDF.js call).
import { useEffect, useMemo, useState } from 'react'
import { warn } from '../../app-log'
import { applyPageOffset } from '../../lib/page-labels'
import type { PdfDocument } from '../../pdf'
import { useOpenBook } from '../../stores/open-book-store'
import { loadPageLabels } from './load-page-labels'

/** The PDF's own labels once read: undefined while loading, null when the book has none. */
export function usePdfLabels(doc: PdfDocument | null): readonly string[] | null | undefined {
  const [state, setState] = useState<{ doc: PdfDocument; labels: readonly string[] | null } | null>(null)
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
  return state !== null && state.doc === doc ? state.labels : undefined
}

/** The PDF's labels with the open book's saved offset applied (undefined while loading). */
export function useOffsetLabels(
  doc: PdfDocument | null,
  pdfLabels: readonly string[] | null | undefined
): readonly string[] | null | undefined {
  const offset = useOpenBook((state) => state.pageOffset)
  return useMemo(
    () => (pdfLabels === undefined || doc === null ? undefined : applyPageOffset(pdfLabels, offset, doc.pageCount)),
    [pdfLabels, offset, doc]
  )
}

/** The labels to show: the PDF's, else the offset's. undefined while loading, null when none. */
export function usePageLabels(doc: PdfDocument | null): readonly string[] | null | undefined {
  return useOffsetLabels(doc, usePdfLabels(doc))
}
