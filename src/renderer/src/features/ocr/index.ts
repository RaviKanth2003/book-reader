// OCR for scanned pages (F-019): the wiring of one queue per open book, and the renderer API F-020
// reads (getOcrPage, onOcrPage, ocrStatus, readOcrPage). Its in-memory results live in ocr-memory.ts.
//
//   a book opens ──► its first spread rendered (render window idle once) ──► `ocr` is 'auto' (the default since F-020)?
//                    ──► createOcrQueue(doc, key) ──► results ──► memory + listeners
//   the current page changes ──► queue.pageChanged()
//   another book / the book closes ──► queue.stop('close') (a running result is dropped)
//   `ocr` → 'off' ──► queue.stop('off') ; 'off' → 'auto' ──► a new queue for the open book
//   the engine can't start ──► one toast per session; no queue starts again in this session
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { OcrLine, OcrPage } from '../../../../shared/ipc'
import { warn } from '../../app-log'
import { ocrRenderActive, renderForOcr, type PdfDocument } from '../../pdf'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { renderWindowStore } from '../../stores/render-window-store'
import { ocrSettingOf } from '../../stores/settings-store'
import { highlightsStore } from '../highlights'
import { settingsStore } from '../themes'
import { ENGINE_NAME, engineOptions, startEngine } from './engine'
import { createOcrMemory, readOcrPageFrom } from './ocr-memory'
import { createEngineLifecycle, createOcrQueue, type OcrQueue, type OcrStatus } from './ocr-queue'

export type { OcrStatus } from './ocr-queue'

export const ENGINE_FAILURE_TOAST =
  "Couldn't start text recognition, so scanned pages can't be searched or highlighted as text. " +
  'Everything else works as before.'

/** Results kept in memory besides the render window's pages (spec: "plus the latest 10"). */
const MEMORY_LATEST = 10

const IDLE_STATUS: OcrStatus = {
  running: false,
  done: 0,
  total: 0,
  failed: 0,
  off: false,
  sorted: false,
  engineStarted: false
}

/** The status the chip shows (the open book's queue; idle when there is none). */
export const ocrStatusStore: StoreApi<OcrStatus> = createStore<OcrStatus>()(() => ({ ...IDLE_STATUS }))

export function useOcrStatus<T>(selector: (status: OcrStatus) => T): T {
  return useStore(ocrStatusStore, selector)
}

interface Current {
  doc: PdfDocument
  key: string
  queue: OcrQueue
}

/**
 * The preload's OCR rejections carry main's error name as their message (a name may not survive
 * the context bridge); gives the error that name back, so the queue's log line can tell a cache
 * that can't be written (OcrCacheWriteError) from a refusal.
 */
function rethrowNamed(error: unknown): never {
  if (error instanceof Error && error.name === 'Error' && /^Ocr[A-Za-z]*Error$/.test(error.message)) {
    error.name = error.message
  }
  throw error
}

let current: Current | null = null
/** The document whose first spread has rendered (the queue may start for it). */
let renderedDoc: PdfDocument | null = null
/** Pages recognized by queues that have ended, in this session (the test hook adds the current one). */
let earlierRecognitions = 0
let engineFailed = false
let held = false
let failEngine = false
let failPageNumber: number | null = null
/** forceOcr before a queue exists: the next queue reads exactly these. */
let forcedNext: number[] | null = null

/** page → result, for the open book (window pages plus the latest 10). */
const memory = createOcrMemory({ windowPages: () => renderWindowStore.getState().pages, latest: MEMORY_LATEST })
let memoryDoc: PdfDocument | null = null
const listeners = new Set<(page: number) => void>()

function openKey(): string | null {
  const { bookKey, book } = openBookStore.getState()
  if (bookKey !== null) return bookKey
  // book-state:load failed: the highlights load knows the key too.
  const highlightsBook = highlightsStore.getState().book
  return book !== null && highlightsBook !== null && highlightsBook.path === book.path ? highlightsBook.bookKey : null
}

function toPage(page: number, result: OcrPage | { lines: OcrLine[] }): OcrPage | null {
  if ('format' in result) return result
  const book = openBookStore.getState().book
  if (book === null) return null
  return {
    format: 1,
    lang: 'eng',
    engine: ENGINE_NAME,
    book: { fingerprint: book.fingerprint, pageCount: book.pageCount, fileSize: book.fileSize },
    page,
    lines: result.lines,
    createdAt: new Date().toISOString()
  }
}

function stopCurrent(mode: 'close' | 'off'): void {
  const ending = current
  if (ending === null) return
  current = null
  // An 'off' queue keeps showing its status (running false, off true) until another one starts.
  offQueue = mode === 'off' ? ending.queue : null
  // Its counters count until its stop settles ('off' may let a running page finish), then are added up.
  stopping.add(ending.queue)
  const stopped = engineLifecycle.stop(ending.queue, mode)
  void stopped.finally(() => {
    stopping.delete(ending.queue)
    earlierRecognitions += ending.queue.stats().recognitions
  })
  if (mode === 'close') ocrStatusStore.setState({ ...IDLE_STATUS })
}
/** A new queue's worker starts only after every earlier queue's stop has settled (one worker at a time). */
const engineLifecycle = createEngineLifecycle()
/** Queues told to stop whose stop hasn't settled yet. */
const stopping = new Set<OcrQueue>()
/** The queue stopped by `ocr: 'off'`, whose last status stays shown. */
let offQueue: OcrQueue | null = null

function maybeStart(): void {
  if (current !== null || engineFailed || held) return
  const { document: doc } = openBookStore.getState()
  if (doc === null || doc !== renderedDoc) return
  if (ocrSettingOf(settingsStore.getState().settings) !== 'auto') return
  const key = openKey()
  if (key === null) return
  const forced = forcedNext ?? undefined
  forcedNext = null
  const key8 = key.slice(0, 8)
  let queue: OcrQueue | null = null
  const isCurrent = (): boolean => queue !== null && current?.queue === queue
  queue = createOcrQueue({
    doc,
    bookKey: key,
    shown: () => {
      const window = renderWindowStore.getState()
      const page = openBookStore.getState().book?.currentPage ?? 1
      return { pages: window.doc === doc && window.shown.length > 0 ? window.shown : [page], currentPage: page }
    },
    renderWindow: () => {
      const window = renderWindowStore.getState()
      return window.doc === doc ? { busy: window.busy, since: window.since } : { busy: false, since: window.since }
    },
    renderForOcr: (page, signal) => renderForOcr(doc, page, signal),
    startEngine: () => engineLifecycle.start(() => startEngine(engineOptions(document.baseURI, { missingCore: failEngine }))),
    ipc: {
      pages: (bookKey) => window.bookReader.ocrPages(bookKey),
      get: (bookKey, page) => window.bookReader.ocrGet(bookKey, page),
      save: (bookKey, page, input) => window.bookReader.ocrSave(bookKey, page, input).catch(rethrowNamed)
    },
    now: () => performance.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
    log: warn,
    onEngineFailure: () => {
      if (engineFailed) return
      engineFailed = true
      noticesStore.getState().push('error', ENGINE_FAILURE_TOAST)
    },
    onResult: (page, result) => {
      if (!isCurrent() || memoryDoc !== doc) return // another book by now: dropped
      const ocrPage = toPage(page, result)
      if (ocrPage === null) return
      memory.remember(page, ocrPage)
      for (const listener of [...listeners]) {
        try {
          listener(page)
        } catch (error) {
          warn(`[ocr] ${key8}: a listener failed: ${error instanceof Error ? error.name : 'unknown'}`)
        }
      }
    },
    onStatus: (status) => {
      const shows = queue === null || current?.queue === queue || (current === null && offQueue === queue)
      if (shows) ocrStatusStore.setState(status)
    },
    failPage: (page) => page === failPageNumber,
    forced
  })
  current = { doc, key, queue }
  offQueue = null
  ocrStatusStore.setState(queue.status())
}

/** The open book changed (another document, or none). */
function bookChanged(doc: PdfDocument | null): void {
  stopCurrent('close')
  memory.clear()
  memoryDoc = doc
  renderedDoc = null
  // The render window may already be idle for this document (it published before this ran).
  windowChanged()
}

function windowChanged(): void {
  const window = renderWindowStore.getState()
  const doc = openBookStore.getState().document
  if (doc !== null && renderedDoc !== doc && window.doc === doc && !window.busy) {
    renderedDoc = doc
    maybeStart()
  }
}

function settingChanged(): void {
  const setting = ocrSettingOf(settingsStore.getState().settings)
  if (setting === 'off') {
    if (current !== null) {
      stopCurrent('off')
    } else {
      ocrStatusStore.setState({ ...IDLE_STATUS, off: true })
    }
  } else {
    maybeStart()
  }
}

let started = false

/** Once, from main.tsx. */
export function startOcr(): void {
  if (started) return
  started = true
  memoryDoc = openBookStore.getState().document
  openBookStore.subscribe((state, previous) => {
    if (state.document !== previous.document) {
      bookChanged(state.document)
    } else if (state.book !== null && previous.book !== null && state.book.currentPage !== previous.book.currentPage) {
      current?.queue.pageChanged()
    } else if (state.bookKey !== previous.bookKey) {
      maybeStart()
    }
  })
  renderWindowStore.subscribe(windowChanged)
  highlightsStore.subscribe((state, previous) => {
    if (state.book !== previous.book) maybeStart()
  })
  let setting = ocrSettingOf(settingsStore.getState().settings)
  settingsStore.subscribe((state) => {
    const next = ocrSettingOf(state.settings)
    if (next === setting) return
    setting = next
    settingChanged()
  })
}

/** F-020: a page's OCR result for the open book: memory first, then the cache (null when none). */
export async function getOcrPage(page: number): Promise<OcrPage | null> {
  const doc = openBookStore.getState().document
  if (doc === null || !Number.isInteger(page) || page < 1 || page > doc.pageCount) return null
  const kept = memoryDoc === doc ? memory.get(page) : undefined
  if (kept !== undefined) return kept
  const key = openKey()
  if (key === null) return null
  try {
    const found = await window.bookReader.ocrGet(key, page)
    if (found !== null && openBookStore.getState().document === doc && memoryDoc === doc) memory.remember(page, found)
    return found
  } catch {
    return null
  }
}

/**
 * F-020 search: the open book's result for a page without filling memory or starting the worker
 * (null when there is none, or when another book is open by the time the cache answers).
 */
export async function readOcrPage(page: number): Promise<OcrPage | null> {
  const doc = openBookStore.getState().document
  if (doc === null || !Number.isInteger(page) || page < 1 || page > doc.pageCount) return null
  const key = openKey()
  if (key === null) return null
  const kept = memoryDoc === doc ? memory : { get: () => undefined }
  const found = await readOcrPageFrom(kept, (n) => window.bookReader.ocrGet(key, n), page)
  return openBookStore.getState().document === doc ? found : null
}

/** F-020: called with the page number whenever a page's result arrives; returns the unsubscribe. */
export function onOcrPage(listener: (page: number) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** F-020: the open book's OCR progress. */
export function ocrStatus(): { running: boolean; done: number; total: number; failed: number; off: boolean } {
  const { running, done, total, failed, off } = ocrStatusStore.getState()
  return { running, done, total, failed, off }
}

// ---------------------------------------------------------------- test hooks (test mode only)

/** The test hook's `ocrState`. */
export function ocrTestState(): {
  running: boolean
  done: number
  total: number
  failed: number
  recognitions: number
  workerAlive: boolean
  ocrRenderActive: boolean
} {
  const { running, done, total, failed } = ocrStatusStore.getState()
  const live = current?.queue.stats() ?? { recognitions: 0, workerAlive: false }
  const ending = [...stopping].map((queue) => queue.stats())
  return {
    running,
    done,
    total,
    failed,
    recognitions: earlierRecognitions + live.recognitions + ending.reduce((sum, stats) => sum + stats.recognitions, 0),
    workerAlive: live.workerAlive || ending.some((stats) => stats.workerAlive),
    ocrRenderActive: ocrRenderActive()
  }
}

/** The test hook's `forceOcr`: reads these pages whatever their kind or cache. */
export function forceOcr(pages: number[]): void {
  const list = pages.filter((page) => Number.isInteger(page))
  if (current !== null) current.queue.force(list)
  else forcedNext = [...(forcedNext ?? []), ...list]
  maybeStart()
}

/** The test hook's `setOcrFailure`. */
export function setOcrFailure(failure: { engine?: boolean; page?: number }): void {
  if (failure.engine !== undefined) failEngine = failure.engine
  if (failure.page !== undefined) failPageNumber = failure.page
}

/** The test hook's `holdOcr`: while true, no queue starts. */
export function holdOcr(on: boolean): void {
  held = on
  if (!on) maybeStart()
}
