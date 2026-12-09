// The OCR queue of one open book (F-019). Every dependency is injected (the engine, the document,
// IPC, the clock), so the unit tests run the real queue with fakes and a fake clock.
//
//   start ─► ocr:pages ─► sort: for each page in ocrOrder, one per macrotask, while the window
//            isn't busy: readPageKind ─► 'scanned' ─► a valid cache file (ocr:get)? done : pending
//         ─► read: the first pending page in ocrOrder (from the shown spread)
//               wait for 1 s of quiet render window ─► engine ─► renderForOcr ─► recognize
//               ─► toOcrPage ─► ocr:save (a rejection: logged once, the result kept) ─► onResult
//         ─► queue empty: the worker ends 30 s later
//
// A page turn re-orders the rest from the new page, aborts a running OCR render (the page stays
// pending) and waits 1 s of quiet again; a running recognition finishes (it doesn't use PDF.js).
// Learner decision (2026-11-26, memory): while the reader pages with work still pending, the
// worker is ended (after its running recognition) and started again once paging settles.
import type { OcrLine, OcrPage, OcrSaveInput } from '../../../../shared/ipc'
import { mayRenderForOcr, OCR_IDLE_MS, ocrOrder, WORKER_IDLE_END_MS } from '../../lib/ocr-order'
import { toOcrPage } from '../../lib/ocr-result'
import type { OcrImage, PdfDocument } from '../../pdf/types'
import { ENGINE_NAME, type OcrEngine } from './engine'

export type { OcrEngine } from './engine'

/** How often a busy render window is checked again. */
const BUSY_POLL_MS = 100
/** `stop('off')` lets a running recognition finish for this long, then ends the worker (spec problem 7). */
export const OFF_GRACE_MS = 1500

export interface OcrStatus {
  /** The queue has work: sorting pages or reading them. */
  running: boolean
  /** Pages read in this run. */
  done: number
  /** Scanned pages that need reading (no valid cache file), plus forced ones. */
  total: number
  failed: number
  off: boolean
  /** Every page's kind is known (the total is final unless pages are forced). */
  sorted: boolean
  /** The engine started at least once in this run. */
  engineStarted: boolean
}

export interface OcrQueueDeps {
  doc: Pick<PdfDocument, 'pageCount' | 'readPageKind' | 'getPageGeometry'>
  bookKey: string
  /** The shown spread's pages (ascending) and the current page. */
  shown(): { pages: readonly number[]; currentPage: number }
  renderWindow(): { busy: boolean; since: number }
  renderForOcr(page: number, signal: AbortSignal): Promise<OcrImage>
  startEngine(): Promise<OcrEngine>
  ipc: {
    pages(key: string): Promise<number[]>
    get(key: string, page: number): Promise<OcrPage | null>
    save(key: string, page: number, input: OcrSaveInput): Promise<void>
  }
  now(): number
  setTimeout(fn: () => void, ms: number): unknown
  clearTimeout(id: unknown): void
  /** A line for the log: page numbers, counts and error names only (D10). */
  log(message: string): void
  /** The engine couldn't start: the caller shows the toast (once per session) and stops OCR. */
  onEngineFailure(): void
  /** A page's result: the saved file, or the lines alone when it couldn't be saved. */
  onResult(page: number, result: OcrPage | { lines: OcrLine[] }): void
  onStatus(status: OcrStatus): void
  /** Test hook: that page's recognition fails. */
  failPage?(page: number): boolean
  /** Test hook (forceOcr): read exactly these pages, whatever their kind or cache. */
  forced?: readonly number[]
}

export interface OcrQueue {
  /** Re-orders from the new page, aborts a running OCR render, waits OCR_IDLE_MS of quiet. */
  pageChanged(): void
  /** Test hook: queues the pages, whatever their kind or cache. */
  force(pages: readonly number[]): void
  /** 'close': drops everything at once. 'off': no new page; a running one may finish for OFF_GRACE_MS. */
  stop(mode: 'close' | 'off'): Promise<void>
  stats(): { recognitions: number; workerAlive: boolean }
  status(): OcrStatus
}

const errorName = (error: unknown): string =>
  error instanceof Error ? error.name : typeof error === 'string' ? 'Error' : 'unknown'

const isAbort = (error: unknown): boolean => error instanceof Error && error.name === 'AbortError'

/**
 * One worker at a time across queues: `stop('off')` lets the running recognition finish for
 * OFF_GRACE_MS, and a queue started in that time (Off, then Automatically) must not start a second
 * worker. Track every stop; `start` waits until none is pending, then starts the engine.
 */
export function createEngineGate(): {
  track(stopping: Promise<unknown>): void
  start(startEngine: () => Promise<OcrEngine>): Promise<OcrEngine>
} {
  const stops = new Set<Promise<unknown>>()
  return {
    track(stopping) {
      stops.add(stopping)
      const release = (): void => {
        stops.delete(stopping)
      }
      stopping.then(release, release)
    },
    async start(startEngine) {
      while (stops.size > 0) await Promise.allSettled([...stops])
      return startEngine()
    }
  }
}

/**
 * The wiring the feature entry uses: every queue stop goes through `stop` (so the gate tracks it),
 * every worker start through `start`. Kept here so a test can drive Off, then Automatically.
 */
export function createEngineLifecycle(): {
  stop(queue: Pick<OcrQueue, 'stop'>, mode: 'close' | 'off'): Promise<void>
  start(startEngine: () => Promise<OcrEngine>): Promise<OcrEngine>
} {
  const gate = createEngineGate()
  return {
    stop(queue, mode) {
      const stopped = queue.stop(mode)
      gate.track(stopped)
      return stopped
    },
    start: (startEngine) => gate.start(startEngine)
  }
}

export function createOcrQueue(deps: OcrQueueDeps): OcrQueue {
  const key8 = deps.bookKey.slice(0, 8)
  const pending = new Set<number>()
  let stopped = false
  let off = false
  let sorted = false
  let running = true
  let done = 0
  let failed = 0
  let total = 0
  let recognitions = 0
  let lastPageChange = Number.NEGATIVE_INFINITY

  let engine: OcrEngine | null = null
  let engineStarting: Promise<OcrEngine | null> | null = null
  let engineStarted = false
  let recognizing: Promise<void> | null = null
  let renderAbort: AbortController | null = null
  let idleEndTimer: unknown = null
  let loop: Promise<void> | null = null
  let saveProblemLogged = false
  /** After stop('off'): a running recognition may still finish and be saved, for OFF_GRACE_MS. */
  let finishing = false

  const status = (): OcrStatus => ({ running, done, total, failed, off, sorted, engineStarted })
  const publish = (): void => deps.onStatus(status())

  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      deps.setTimeout(resolve, ms)
    })

  function cancelIdleEnd(): void {
    if (idleEndTimer !== null) {
      deps.clearTimeout(idleEndTimer)
      idleEndTimer = null
    }
  }

  function endEngine(): void {
    cancelIdleEnd()
    const ending = engine
    engine = null
    engineStarting = null
    if (ending !== null) void ending.terminate().catch(() => undefined)
  }

  /** The reader turned a page less than OCR_IDLE_MS ago. */
  const paging = (): boolean => deps.now() - lastPageChange < OCR_IDLE_MS

  /** Resolves once the render window has been quiet for OCR_IDLE_MS (and no page turn since). */
  async function waitForQuiet(): Promise<void> {
    for (;;) {
      if (stopped) return
      const window = deps.renderWindow()
      const signal = { busy: window.busy, since: Math.max(window.since, lastPageChange) }
      const now = deps.now()
      if (mayRenderForOcr(signal, now)) return
      await sleep(signal.busy ? BUSY_POLL_MS : Math.max(1, OCR_IDLE_MS - (now - signal.since)))
    }
  }

  /** Resolves once the render window isn't busy (the cheap page-kind reads only need that). */
  async function waitNotBusy(): Promise<void> {
    while (!stopped && deps.renderWindow().busy) await sleep(BUSY_POLL_MS)
  }

  /** The running engine, started if needed; null when it can't start (the queue then stops). */
  function ensureEngine(): Promise<OcrEngine | null> {
    if (engine !== null) return Promise.resolve(engine)
    if (engineStarting !== null) return engineStarting
    const starting = deps.startEngine().then(
      (started) => {
        if (engineStarting !== starting || stopped) {
          // Ended or stopped while it started: never keep it.
          void started.terminate().catch(() => undefined)
          return null
        }
        engine = started
        engineStarted = true
        publish()
        return started
      },
      (error: unknown) => {
        if (engineStarting === starting) engineStarting = null
        if (stopped) return null
        deps.log(`[ocr] the engine couldn't start: ${errorName(error)}`)
        stopped = true
        running = false
        pending.clear()
        deps.onEngineFailure()
        publish()
        return null
      }
    )
    engineStarting = starting
    return starting
  }

  /** Sorts the pages (kind, cache) in reading order from the shown spread. */
  async function sort(): Promise<void> {
    let cachedPages: Set<number>
    try {
      cachedPages = new Set(await deps.ipc.pages(deps.bookKey))
    } catch {
      cachedPages = new Set()
    }
    const { pages, currentPage } = deps.shown()
    for (const page of ocrOrder(deps.doc.pageCount, pages, currentPage)) {
      await waitNotBusy()
      if (stopped) return
      let scanned: boolean
      try {
        scanned = (await deps.doc.readPageKind(page)) === 'scanned'
      } catch {
        // pdf/ logged it; a page whose kind can't be read is left alone.
        scanned = false
      }
      if (stopped) return
      if (scanned) {
        let cached: OcrPage | null = null
        if (cachedPages.has(page)) cached = await deps.ipc.get(deps.bookKey, page).catch(() => null)
        if (stopped) return
        if (cached === null && !pending.has(page)) {
          pending.add(page)
          total += 1
          publish()
        }
      }
      // One page per macrotask: the reader's input and renders go first.
      await sleep(0)
    }
  }

  /** The next pending page in reading order from the shown spread. */
  function nextPage(): number | undefined {
    const { pages, currentPage } = deps.shown()
    return ocrOrder(deps.doc.pageCount, pages, currentPage).find((page) => pending.has(page))
  }

  /** Reads one page. A failure is counted and the page is not tried again in this run. */
  async function readPage(page: number): Promise<void> {
    await waitForQuiet()
    if (stopped) return
    // After every await: a page turn since the quiet wait, or a worker that was ended meanwhile
    // (pageChanged ends it while nothing is recognizing), leaves the page pending, as an abort does.
    // Never render without the quiet wait, never recognize on an ended worker (code review round 1).
    const quietSince = lastPageChange
    const interrupted = (started: OcrEngine): boolean =>
      stopped || lastPageChange !== quietSince || engine !== started
    const started = await ensureEngine()
    if (started === null || interrupted(started)) return
    const geometry = await deps.doc.getPageGeometry(page)
    if (interrupted(started)) return
    const startedAt = deps.now()
    const controller = new AbortController()
    renderAbort = controller
    let image: OcrImage
    try {
      image = await deps.renderForOcr(page, controller.signal)
    } catch (error) {
      if (isAbort(error) || stopped) return // still pending: read again once paging settles
      throw error
    } finally {
      if (renderAbort === controller) renderAbort = null
    }
    if (interrupted(started) || controller.signal.aborted) return

    let lines: OcrLine[]
    let confidence: number
    const recognition = (async () => {
      if (deps.failPage?.(page) === true) {
        throw Object.assign(new Error('The test hook failed this page.'), { name: 'OcrTestFailure' })
      }
      const result = await started.recognize(image.image, image.scale * 72)
      return result
    })()
    let finish!: () => void
    recognizing = new Promise<void>((resolve) => {
      finish = resolve
    })
    try {
      const result = await recognition
      lines = toOcrPage(result, geometry, image.shown).lines
      confidence = result.confidence
    } catch (error) {
      // The worker was ended while it read (close, the end of the 'off' grace): still pending.
      if (isAbort(error)) return
      throw error
    } finally {
      finish()
      recognizing = null
    }
    if (stopped && !finishing) return // closed, or too late after 'off': the result is dropped
    recognitions += 1
    pending.delete(page)
    done += 1
    const words = lines.reduce((sum, line) => sum + line.words.length, 0)
    deps.log(
      `[ocr] ${key8}: page ${page} read in ${Math.round(deps.now() - startedAt)} ms, ${words} words, ` +
        `mean confidence ${Math.round(confidence)}`
    )
    publish()
    deps.onResult(page, { lines })
    const input: OcrSaveInput = { engine: ENGINE_NAME, lines }
    try {
      await deps.ipc.save(deps.bookKey, page, input)
    } catch (error) {
      // Used for this session either way; one log line per book.
      if (!saveProblemLogged) {
        saveProblemLogged = true
        deps.log(
          errorName(error) === 'OcrCacheWriteError'
            ? `[ocr] ${key8}: the cache couldn't be written: ${errorName(error)}`
            : `[ocr] ${key8}: a result wasn't saved: ${errorName(error)}`
        )
      }
    }
  }

  async function work(): Promise<void> {
    for (;;) {
      if (stopped) break
      const page = nextPage()
      if (page === undefined) break
      try {
        await readPage(page)
      } catch (error) {
        if (stopped && !finishing) break
        failed += 1
        pending.delete(page)
        deps.log(`[ocr] ${key8}: page ${page} couldn't be read: ${errorName(error)}`)
        publish()
      }
      // While the reader pages and work is left, the worker doesn't stay (memory).
      if (!stopped && paging() && pending.size > 0 && recognizing === null) endEngine()
    }
    loop = null
    if (stopped) return
    running = false
    publish()
    // The queue is empty: the worker stays for a while, in case more work comes.
    if (engine !== null) {
      cancelIdleEnd()
      idleEndTimer = deps.setTimeout(() => {
        idleEndTimer = null
        if (pending.size === 0) endEngine()
        publish()
      }, WORKER_IDLE_END_MS)
    }
  }

  function kick(): void {
    if (stopped || loop !== null) return
    running = true
    cancelIdleEnd()
    publish()
    loop = work()
  }

  // Start: forced pages (test hook) skip the sort; otherwise the pages are sorted first, so the
  // total is known before reading starts.
  publish()
  if (deps.forced !== undefined && deps.forced.length > 0) {
    for (const page of deps.forced) {
      if (Number.isInteger(page) && page >= 1 && page <= deps.doc.pageCount && !pending.has(page)) {
        pending.add(page)
        total += 1
      }
    }
    sorted = true
    loop = work()
  } else {
    loop = sort().then(() => {
      sorted = true
      loop = null
      publish()
      if (!stopped) kick()
    })
  }

  return {
    pageChanged() {
      if (stopped) return
      lastPageChange = deps.now()
      renderAbort?.abort()
      // Paging with work left: the worker goes now unless it is recognizing (then after it).
      if (pending.size > 0 && recognizing === null) endEngine()
    },
    force(pages) {
      if (stopped) return
      for (const page of pages) {
        if (Number.isInteger(page) && page >= 1 && page <= deps.doc.pageCount && !pending.has(page)) {
          pending.add(page)
          total += 1
        }
      }
      publish()
      if (sorted) kick()
    },
    async stop(mode) {
      if (stopped && mode === 'off') return
      stopped = true
      off = mode === 'off'
      running = false
      pending.clear()
      renderAbort?.abort()
      publish()
      const running_ = recognizing
      if (mode === 'off' && running_ !== null) {
        finishing = true
        await Promise.race([running_, sleep(OFF_GRACE_MS)])
        finishing = false
      }
      endEngine()
      publish()
    },
    stats: () => ({ recognitions, workerAlive: engine !== null || engineStarting !== null }),
    status
  }
}
