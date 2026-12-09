// window.__renderHarness: what the F-002 e2e tests call on the render harness page.
// Test-only: the harness page exists only under BOOK_READER_E2E=1 (see root.tsx).
import type {
  CanvasReport,
  HarnessError,
  HarnessOpenResult,
  HarnessPage,
  HarnessRenderResult,
  RenderHarnessApi,
  SlotReport
} from '../../../../shared/e2e'
import {
  loadDocument,
  pdfDocumentOptions,
  renderPage,
  PageRenderError,
  PdfLoadError,
  type PdfDocument
} from '../../pdf'
import { countDistinctColors, differingShare, inkShare, type PixelImage } from './pixel-stats'

/** "Differs from white" and "differs from the reference" both mean: a channel more than 32 away. */
const INK_TOLERANCE = 32
const DISTINCT_COLOR_LIMIT = 256
const SHOW_TIMEOUT_MS = 120_000

/** What the harness component provides: where slots and raw canvases live, and how to set slots. */
export interface HarnessView {
  /**
   * Shows one PageCanvas per page, or none for `doc` null. A new `generation` remounts all of
   * them; the same one keeps them mounted and only changes their props. `revision` is new on
   * every call.
   */
  setSlots(doc: PdfDocument | null, pages: HarnessPage[], generation: number, revision: number): void
  /** The element holding the slots; each slot is `[data-slot][data-generation][data-revision]`. */
  slotsRoot(): HTMLElement | null
  /** The element raw canvases are appended to. */
  rawRoot(): HTMLElement | null
}

interface SlotLog {
  states: string[]
  placeholderSeenWhileLoading: boolean
  renders: number
}

function toHarnessError(error: unknown): HarnessError {
  if (error instanceof PdfLoadError) {
    return { name: error.name, message: error.message, reason: error.reason }
  }
  if (error instanceof PageRenderError) {
    return { name: error.name, message: error.message, pageNumber: error.pageNumber }
  }
  if (error instanceof Error) return { name: error.name, message: error.message }
  return { name: 'Error', message: String(error) }
}

function pixelsOf(canvas: HTMLCanvasElement): PixelImage {
  const context = canvas.getContext('2d')
  if (context === null) throw new Error('The canvas has no 2D context')
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  return { width: canvas.width, height: canvas.height, data }
}

function canvasReport(canvas: HTMLCanvasElement): CanvasReport {
  const rect = canvas.getBoundingClientRect()
  const { data } = pixelsOf(canvas)
  return {
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    cssWidth: rect.width,
    cssHeight: rect.height,
    distinctColors: countDistinctColors(data, DISTINCT_COLOR_LIMIT),
    inkShare: inkShare(data, INK_TOLERANCE)
  }
}

async function decodePng(pngBase64: string): Promise<PixelImage> {
  const bytes = Uint8Array.from(atob(pngBase64), (char) => char.charCodeAt(0))
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none'
  })
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext('2d')
  if (context === null) throw new Error('No 2D context for the reference image')
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  return pixelsOf(canvas)
}

const nextFrame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 16))

export function createHarnessApi(view: HarnessView): RenderHarnessApi & { dispose(): void } {
  let doc: PdfDocument | null = null
  let generation = 0
  let revision = 0
  let shownPages: HarnessPage[] = []
  let logs: SlotLog[] = []
  const rawCanvases = new Map<string, HTMLCanvasElement>()
  const results = new Map<number, Promise<HarnessRenderResult>>()
  let nextHandleId = 1

  const slotElements = (): HTMLElement[] => {
    const root = view.slotsRoot()
    if (root === null) return []
    return Array.from(
      root.querySelectorAll<HTMLElement>(`[data-slot][data-generation="${generation}"]`)
    )
  }
  const pageCanvasIn = (slot: HTMLElement): HTMLElement | null =>
    slot.querySelector<HTMLElement>('[data-testid="page-canvas"]')

  // Records every data-state each slot's PageCanvas goes through, in order.
  const observer = new MutationObserver(() => {
    for (const slot of slotElements()) {
      const index = Number(slot.dataset.slot)
      const log = logs[index]
      const pageCanvas = pageCanvasIn(slot)
      const state = pageCanvas?.dataset.state
      if (log === undefined || state === undefined) continue
      if (state === 'loading' && slot.querySelector('[data-testid="page-placeholder"]') !== null) {
        log.placeholderSeenWhileLoading = true
      }
      if (log.states[log.states.length - 1] !== state) {
        log.states.push(state)
        if (state === 'rendered') log.renders++
      }
    }
  })
  const observeRoot = (): void => {
    const root = view.slotsRoot()
    if (root !== null) {
      observer.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-state']
      })
    }
  }
  observeRoot()

  function slots(): SlotReport[] {
    return slotElements().map((slot) => {
      const index = Number(slot.dataset.slot)
      const pageCanvas = pageCanvasIn(slot)
      const state = (pageCanvas?.dataset.state ?? 'loading') as SlotReport['state']
      const canvas = pageCanvas?.querySelector('canvas') ?? null
      const log = logs[index] ?? { states: [], placeholderSeenWhileLoading: false, renders: 0 }
      return {
        pageNumber: shownPages[index]?.pageNumber ?? Number(pageCanvas?.dataset.pageNumber),
        state,
        states: [...log.states],
        placeholderSeenWhileLoading: log.placeholderSeenWhileLoading,
        renders: log.renders,
        text: slot.innerText,
        canvas: state === 'rendered' && canvas !== null ? canvasReport(canvas) : null
      }
    })
  }

  /**
   * Resolves with the slot reports once React has applied the latest setSlots (every slot carries
   * the current revision) and no slot is 'loading'. Polls the states only; the pixel reports are
   * read once, at the end.
   */
  async function settled(caller: string): Promise<SlotReport[]> {
    const deadline = performance.now() + SHOW_TIMEOUT_MS
    for (;;) {
      const elements = slotElements()
      const states = elements.map((slot) => pageCanvasIn(slot)?.dataset.state ?? 'loading')
      const applied = elements.every((slot) => slot.dataset.revision === String(revision))
      if (
        applied &&
        states.length === shownPages.length &&
        states.every((state) => state !== 'loading')
      ) {
        return slots()
      }
      if (performance.now() > deadline) {
        throw new Error(`${caller}: pages still loading: ${JSON.stringify(states)}`)
      }
      await nextFrame()
    }
  }

  function clearSlots(): void {
    generation++
    shownPages = []
    logs = []
    view.setSlots(null, [], generation, ++revision)
  }

  function rawCanvas(key: string): HTMLCanvasElement {
    let canvas = rawCanvases.get(key)
    if (canvas === undefined) {
      canvas = document.createElement('canvas')
      canvas.dataset.canvasKey = key
      view.rawRoot()?.append(canvas)
      rawCanvases.set(key, canvas)
    }
    return canvas
  }

  function requireDoc(): PdfDocument {
    if (doc === null) throw new Error('No document is open in the harness')
    return doc
  }

  return {
    async open(path) {
      clearSlots()
      if (doc !== null) await doc.destroy()
      doc = null
      for (const canvas of rawCanvases.values()) canvas.remove()
      rawCanvases.clear()

      const api = window.bookReaderE2E
      if (api === undefined) {
        return { ok: false, error: { name: 'Error', message: 'window.bookReaderE2E is missing' } }
      }
      const read = await api.readPdf(path)
      if (!read.ok) return { ok: false, error: { name: 'TestReadPdfError', message: read.reason } }
      try {
        doc = await loadDocument(read.bytes)
      } catch (error) {
        return { ok: false, error: toHarnessError(error) } satisfies HarnessOpenResult
      }
      return { ok: true, pageCount: doc.pageCount, fingerprint: doc.fingerprint }
    },

    pageLabels: () => requireDoc().getPageLabels(),

    async pageSizes() {
      const current = requireDoc()
      const start = performance.now()
      const sizes = await current.getPageSizes()
      return { sizes, ms: performance.now() - start }
    },

    documentOptions: () => ({ ...pdfDocumentOptions }),

    async show(pages) {
      const current = requireDoc()
      generation++
      shownPages = pages.map((page) => ({ ...page }))
      logs = pages.map(() => ({ states: [], placeholderSeenWhileLoading: false, renders: 0 }))
      view.setSlots(current, shownPages, generation, ++revision)
      observeRoot()
      return settled('show')
    },

    async update(pages) {
      const current = requireDoc()
      if (pages.length !== shownPages.length) {
        throw new Error(`update: ${pages.length} pages given, but show mounted ${shownPages.length}`)
      }
      shownPages = pages.map((page) => ({ ...page }))
      view.setSlots(current, shownPages, generation, ++revision)
      return settled('update')
    },

    slots,

    startRender(canvasKey, page) {
      const id = nextHandleId++
      let result: Promise<HarnessRenderResult>
      try {
        const handle = renderPage(requireDoc(), page.pageNumber, rawCanvas(canvasKey), {
          cssWidth: page.cssWidth,
          cssHeight: page.cssHeight
        })
        result = handle.done.then(
          (outcome) => outcome,
          (error: unknown) => ({ error: toHarnessError(error) })
        )
      } catch (error) {
        result = Promise.resolve({ error: toHarnessError(error) })
      }
      results.set(id, result)
      return id
    },

    result(handleId) {
      const result = results.get(handleId)
      if (result === undefined) return Promise.reject(new Error(`No render with id ${handleId}`))
      return result
    },

    async destroy() {
      await doc?.destroy()
    },

    async compareCanvas(target, pngBase64, tolerance) {
      let canvas: HTMLCanvasElement | null | undefined
      if ('slot' in target) {
        const slot = slotElements().find((el) => Number(el.dataset.slot) === target.slot)
        canvas = slot?.querySelector('canvas')
      } else {
        canvas = rawCanvases.get(target.canvasKey)
      }
      if (canvas === null || canvas === undefined) throw new Error('compareCanvas: no such canvas')
      const actual = pixelsOf(canvas)
      const reference = await decodePng(pngBase64)
      const sameSize = actual.width === reference.width && actual.height === reference.height
      return {
        width: actual.width,
        height: actual.height,
        refWidth: reference.width,
        refHeight: reference.height,
        differingShare: sameSize ? differingShare(actual, reference, tolerance) : 1
      }
    },

    devicePixelRatio: () => window.devicePixelRatio,

    dispose() {
      observer.disconnect()
      void doc?.destroy()
      doc = null
    }
  }
}
