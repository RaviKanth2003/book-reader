// F-008: the text layer of one shown text page (F-024 kind 'text'): PDF.js's transparent spans
// over the canvas, so Chromium's own selection works on the page text. Scanned pages get none.
// Rebuilt when the page box's size changes (zoom, resize); emptied when the page leaves the shown
// spread. Above the highlight layer, below the link layer (a link wins over a selection start).
//
// While a drag runs, the layer has the `selecting` class: its `.endOfContent` block then covers
// the layer, so a drag past a line's end doesn't jump to the end of the page (as PDF.js's
// TextLayerBuilder does). use-highlight-input removes the class on pointerup.
import { useEffect, useRef } from 'react'
import { renderTextLayer, type PdfDocument } from '../../pdf'
import { usePageKind } from './use-page-kind'

export interface TextLayerProps {
  doc: PdfDocument
  /** 1-based. */
  page: number
  /** The page box's size in CSS px. */
  width: number
  height: number
}

export function TextLayer({ doc, page, width, height }: TextLayerProps): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null)
  // F-010 backlog: the page kind comes from the same hook as the area tool's.
  const isText = usePageKind(doc, page) === 'text'

  useEffect(() => {
    const element = ref.current
    if (element === null || !isText || !(width > 0) || !(height > 0)) return
    const handle = renderTextLayer(doc, page, element, { cssWidth: width, cssHeight: height })
    handle.done.then(
      (outcome) => {
        if (outcome !== 'rendered') return
        const end = document.createElement('div')
        end.className = 'endOfContent'
        element.append(end)
        // F-014: the search layer redraws its marks from this layer's text.
        element.dispatchEvent(new Event('text-layer-ready', { bubbles: true }))
      },
      () => {
        // pdf/ logged it (page number and error name only); the page simply has no selectable text.
      }
    )
    return () => handle.cancel()
  }, [doc, page, width, height, isText])

  if (!isText) return null
  return (
    <div
      ref={ref}
      data-testid="text-layer"
      className="textLayer"
      onMouseDown={(event) => {
        if (event.button === 0) event.currentTarget.classList.add('selecting')
      }}
    />
  )
}
