// F-020: the OCR text layer of one shown, recognized scanned page. Transparent spans built from
// F-019's words, with F-008's text-layer marker (class `textLayer`, a trailing `.endOfContent`), so
// F-008's selection, `H`, `Ctrl+C`, F-016's colours and notes, F-029's pairs and F-014's marks
// treat it as a text layer.
//
//   page box:  canvas ─ highlights ─ search marks ─ area tool ─ OCR layer ─ links   (bottom → top)
//
// Pointer routing: the container lets the pointer through; only word spans (and their 4 px edges)
// take it, so a press on a word starts a native text selection and a press in a gap or margin
// reaches F-009's area tool below. While a drag runs (`selecting`), `.endOfContent` covers the
// layer so a drag that leaves a word stays a text selection.
//
// Security: every word goes in with `textContent` (never as markup); the DOM is built here, in an
// effect, like PDF.js's text layer.
//
// A scan whose text runs down (or up) the shown page, as on a /Rotate 90 page: each span is turned
// with F-008's `--rotate` and the layer says so in `data-text-turn` (lib/ocr-layout.ts).
//
// Shown only while: the page is `scanned`, it rendered, `ocr` is 'auto' and a result exists.
// Rebuilt on zoom/resize (width, height) and when this page's result arrives (onOcrPage).
import { useEffect, useRef, useState } from 'react'
import type { OcrPage } from '../../../../shared/ipc'
import { ocrLayerNodes, type FontMetrics } from '../../lib/ocr-layout'
import type { PdfDocument } from '../../pdf'
import { openBookStore } from '../../stores/open-book-store'
import { ocrSettingOf } from '../../stores/settings-store'
import { usePageGeometry } from '../highlights/use-page-geometry'
import { usePageKind } from '../highlights/use-page-kind'
import { useSettings } from '../themes'
import { getOcrPage, onOcrPage } from '.'

export interface OcrTextLayerProps {
  doc: PdfDocument
  /** 1-based. */
  page: number
  /** The page box's size in CSS px. */
  width: number
  height: number
  /** The page failed to render (error placeholder): no layer. */
  failed: boolean
}

const FONT_FAMILY = 'sans-serif'
/** Glyphs are measured once at this size and scaled (widths grow linearly with the size). */
const MEASURE_SIZE = 100
const FALLBACK_METRICS: FontMetrics = { ascent: 0.8, descent: 0.2 }

let measurer: CanvasRenderingContext2D | null | undefined
let cachedMetrics: FontMetrics | null = null
const widths = new Map<string, number>()

function context(): CanvasRenderingContext2D | null {
  if (measurer === undefined) {
    measurer = document.createElement('canvas').getContext('2d')
    if (measurer !== null) measurer.font = `${MEASURE_SIZE}px ${FONT_FAMILY}`
  }
  return measurer
}

function fontMetrics(): FontMetrics {
  if (cachedMetrics !== null) return cachedMetrics
  const ctx = context()
  const m = ctx?.measureText('Hg')
  const ascent = (m?.fontBoundingBoxAscent ?? 0) / MEASURE_SIZE
  const descent = (m?.fontBoundingBoxDescent ?? 0) / MEASURE_SIZE
  cachedMetrics = ascent > 0 && descent >= 0 ? { ascent, descent } : FALLBACK_METRICS
  return cachedMetrics
}

function measure(text: string, fontSize: number): number {
  let width = widths.get(text)
  if (width === undefined) {
    width = context()?.measureText(text).width ?? 0
    if (widths.size > 5000) widths.clear()
    widths.set(text, width)
  }
  return (width * fontSize) / MEASURE_SIZE
}

interface Loaded {
  doc: PdfDocument
  page: number
  result: OcrPage
}

export function OcrTextLayer({ doc, page, width, height, failed }: OcrTextLayerProps): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null)
  const kind = usePageKind(doc, page)
  const geometry = usePageGeometry(doc, page)
  const ocrOn = useSettings((state) => ocrSettingOf(state.settings) === 'auto')
  const active = kind === 'scanned' && !failed && ocrOn
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  // The page's result: asked when the layer may show, and again when this page's result arrives.
  useEffect(() => {
    if (!active) return
    let live = true
    const load = (): void => {
      void getOcrPage(page).then((result) => {
        // getOcrPage answers for the open book: drop an answer for another document or a stale one.
        if (!live || result === null || openBookStore.getState().document !== doc) return
        setLoaded({ doc, page, result })
      })
    }
    load()
    const stop = onOcrPage((arrived) => {
      if (arrived === page) load()
    })
    return () => {
      live = false
      stop()
    }
  }, [doc, page, active])

  const result = active && loaded !== null && loaded.doc === doc && loaded.page === page ? loaded.result : null

  useEffect(() => {
    const element = ref.current
    if (element === null || result === null || geometry === null || !(width > 0) || !(height > 0)) return
    const nodes = ocrLayerNodes(result, geometry, { width, height }, fontMetrics(), measure)
    const children: Node[] = []
    for (const node of nodes) {
      if (node.kind === 'br') {
        children.push(document.createElement('br'))
        continue
      }
      const span = document.createElement('span')
      span.textContent = node.text
      if (node.kind === 'space') span.className = 'ocrSpace'
      span.style.left = `${node.left}px`
      span.style.top = `${node.top}px`
      span.style.setProperty('--font-height', `${node.fontSize}px`)
      span.style.setProperty('--scale-x', String(node.scaleX))
      if (node.rotate !== 0) span.style.setProperty('--rotate', `${node.rotate}deg`)
      children.push(span)
    }
    // Text that runs down or up the page: its line rects are merged as columns (read-selection).
    let turn = 0
    for (const node of nodes) if (node.kind !== 'br') turn = node.rotate
    element.setAttribute('data-text-turn', String(turn))
    const end = document.createElement('div')
    end.className = 'endOfContent'
    children.push(end)
    element.replaceChildren(...children)
    // F-014: the search layer redraws its marks from this layer's text.
    element.dispatchEvent(new Event('text-layer-ready', { bubbles: true }))
    return () => {
      element.replaceChildren()
    }
  }, [result, geometry, width, height])

  if (result === null) return null
  return (
    <div
      ref={ref}
      data-testid="ocr-text-layer"
      className="textLayer ocrTextLayer"
      style={{ '--total-scale-factor': 1 } as React.CSSProperties}
      onMouseDown={(event) => {
        if (event.button === 0) event.currentTarget.classList.add('selecting')
      }}
    />
  )
}
