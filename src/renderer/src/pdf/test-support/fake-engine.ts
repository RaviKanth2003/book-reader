// Controllable fake of the slice of PDF.js the pdf/ module uses (see ../engine.ts).
// Nothing runs by itself unless asked: tests settle pages and render tasks by hand.
import { vi } from 'vitest'
import type {
  DocumentParams,
  EngineDocument,
  EngineLoadingTask,
  EnginePage,
  EngineRenderTask,
  EngineTextContent,
  EngineTextLayer,
  EngineViewport,
  PdfEngine
} from '../engine'
import type { TextLayerContainer } from '../types'

export interface Deferred<T> {
  promise: Promise<T>
  resolve(value: T): void
  reject(error: unknown): void
}

export function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** What PDF.js rejects a cancelled render task with (recognised by `name`). */
export function renderingCancelled(): Error {
  return Object.assign(new Error('Rendering cancelled'), { name: 'RenderingCancelledException' })
}
export function passwordException(): Error {
  return Object.assign(new Error('No password given'), { name: 'PasswordException' })
}
export function invalidPdfException(): Error {
  return Object.assign(new Error('Invalid PDF structure.'), { name: 'InvalidPDFException' })
}

/** Lets pending promise callbacks (and timers queued before this call) run. */
export const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

export class FakeRenderTask implements EngineRenderTask {
  readonly promise: Promise<void>
  readonly cancel: ReturnType<typeof vi.fn<() => void>>
  private readonly deferred = createDeferred<void>()

  constructor(cancelRejects: boolean) {
    this.promise = this.deferred.promise
    // A task nobody awaits must not count as an unhandled rejection of the test itself.
    this.promise.catch(() => {})
    this.cancel = vi.fn(() => {
      if (cancelRejects) this.deferred.reject(renderingCancelled())
    })
  }
  resolve(): void {
    this.deferred.resolve()
  }
  reject(error: unknown): void {
    this.deferred.reject(error)
  }
}

/** F-008: what PDF.js's TextLayer is to renderTextLayer: render() settles by hand (or by itself with autoRender). */
export class FakeTextLayer implements EngineTextLayer {
  readonly render: ReturnType<typeof vi.fn<() => Promise<void>>>
  readonly cancel: ReturnType<typeof vi.fn<() => void>>
  private readonly deferred = createDeferred<void>()

  constructor(cancelRejects: boolean, autoRender: boolean) {
    this.deferred.promise.catch(() => {})
    this.render = vi.fn(() => this.deferred.promise)
    if (autoRender) this.deferred.resolve()
    this.cancel = vi.fn(() => {
      if (cancelRejects) this.deferred.reject(renderingCancelled())
    })
  }
  resolve(): void {
    this.deferred.resolve()
  }
  reject(error: unknown): void {
    this.deferred.reject(error)
  }
}

export interface FakeTextLayerCall {
  /** The page whose text content was handed over (matched by identity of the content). */
  pageNumber: number
  params: { textContent: EngineTextContent; container: TextLayerContainer; viewport: EngineViewport }
  layer: FakeTextLayer
}

export interface FakePageOptions {
  view?: number[]
  rotate?: number
  userUnit?: number
}

export interface FakeEngineOptions {
  numPages?: number
  /** By page, index 0 = page 1. Pages not listed are 300 x 400, rotate 0. */
  pages?: FakePageOptions[]
  fingerprints?: Array<string | null>
  labels?: string[] | null
  /** getDocument's promise rejects with this. */
  loadError?: unknown
  /** loadingTask.destroy() rejects with this. */
  destroyError?: unknown
  /** getPage waits until `releasePage(n)`. */
  holdGetPage?: boolean
  /** getPage(n) rejects with these. */
  getPageErrors?: Record<number, unknown>
  /** F-024: the text items getTextContent() gives for page n. Unlisted pages give one item with text. */
  texts?: Record<number, ReadonlyArray<unknown>>
  /** F-024: getTextContent() of page n rejects with these. */
  getTextErrors?: Record<number, unknown>
  /** F-024: the document has a document-level cleanup() (optional in EngineDocument). */
  documentCleanup?: boolean
  /** F-024: that cleanup() stays pending until `settleDocumentCleanup()`. */
  holdDocumentCleanup?: boolean
  /** F-025: the annotations getAnnotations() gives for page n (raw PDF.js shapes). Unlisted pages give none. */
  annotations?: Record<number, ReadonlyArray<unknown>>
  /** F-025: getAnnotations() of page n rejects with these. */
  annotationErrors?: Record<number, unknown>
  /** F-025: explicit destination arrays by name; getDestination() gives null for a name not listed (or listed as null). */
  destinations?: Record<string, ReadonlyArray<unknown> | null>
  /** F-025: getPageIndex({ num }) gives this 0-based index, by the ref's object number. */
  pageIndexes?: Record<number, number>
  /** F-025: getPageIndex({ num }) rejects with these, by the ref's object number. */
  pageIndexErrors?: Record<number, unknown>
  /** F-013: what getOutline() resolves with (raw PDF.js items: title, dest, url, items). Default null. */
  outline?: ReadonlyArray<unknown> | null
  /** F-013: getOutline() call n (0-based) rejects with failures[n] when it is listed (and not undefined). */
  outlineFailures?: unknown[]
  /** F-027: the Info dictionary Title getMetadata() gives (any value: a test may give a non-string). Default: no Info. */
  metaInfoTitle?: unknown
  /** F-027: the XMP dc:title getMetadata() gives; undefined: no XMP block (metadata null). */
  metaXmpTitle?: unknown
  /** F-027: getMetadata() rejects with this. */
  metadataFailure?: unknown
  /** F-027: the document has no getMetadata method at all (optional in EngineDocument). */
  noGetMetadata?: boolean
  /** F-013: getDestination(name) rejects with these. */
  destinationErrors?: Record<string, unknown>
  /**
   * F-022: what getViewerPreferences() resolves with: a Map (pdfjs-dist 6.5), a plain object (older
   * versions) or null (no preferences). Default null.
   */
  viewerPreferences?: Map<string, unknown> | Record<string, unknown> | null
  /** F-022: getViewerPreferences() rejects with this. */
  viewerPreferencesError?: unknown
  /** The render task of page n rejects with these as soon as render() is called. */
  renderErrors?: Record<number, unknown>
  /** Render tasks resolve by themselves. Default: the test resolves them. */
  autoRender?: boolean
  /** cancel() rejects the task with RenderingCancelledException, as PDF.js does. Default true. */
  cancelRejects?: boolean
}

export interface FakeRenderCall {
  pageNumber: number
  params: Parameters<EnginePage['render']>[0]
  task: FakeRenderTask
}

export interface FakeEngine {
  engine: PdfEngine
  getDocumentCalls: DocumentParams[]
  getPageCalls: number[]
  renderCalls: FakeRenderCall[]
  loadingTask: { destroy: ReturnType<typeof vi.fn<() => Promise<void>>> }
  /** F-024: the page number of every getTextContent() call, in order. */
  textContentCalls: number[]
  /** F-024: the page number of every page.cleanup() call, in order. */
  cleanupCalls: number[]
  /** F-024: calls of the document-level cleanup (needs `documentCleanup`). */
  documentCleanupSpy: ReturnType<typeof vi.fn<() => Promise<void>>>
  /** F-024: settles every pending document-level cleanup. */
  settleDocumentCleanup(): void
  /** F-024: the same calls as a spy, so tests can compare `invocationCallOrder` with other spies. */
  cleanupSpy: ReturnType<typeof vi.fn<(pageNumber: number) => void>>
  /** F-025: the page number of every getAnnotations() call, in order. */
  annotationCalls: number[]
  /** F-025: the name of every getDestination() call, in order. */
  destinationCalls: string[]
  /** F-013: how many getOutline() calls reached the engine. */
  outlineCalls: { count: number }
  /** F-008: every createTextLayer() call, in order. */
  textLayerCalls: FakeTextLayerCall[]
  /** Settles every held getPage(n). */
  releasePage(pageNumber: number): void
}

export function createFakeEngine(options: FakeEngineOptions = {}): FakeEngine {
  const numPages = options.numPages ?? options.pages?.length ?? 10
  const cancelRejects = options.cancelRejects ?? true
  const getDocumentCalls: DocumentParams[] = []
  const getPageCalls: number[] = []
  const renderCalls: FakeRenderCall[] = []
  const held = new Map<number, Array<Deferred<void>>>()
  const textContentCalls: number[] = []
  const cleanupCalls: number[] = []
  const annotationCalls: number[] = []
  const textLayerCalls: FakeTextLayerCall[] = []
  /** The text content objects handed out, so a text layer can be tied to its page. */
  const contentPages = new WeakMap<object, number>()
  const destinationCalls: string[] = []
  const outlineCalls = { count: 0 }
  const cleanupSpy = vi.fn<(pageNumber: number) => void>()
  const documentCleanupGates: Array<Deferred<void>> = []
  const documentCleanupSpy = vi.fn<() => Promise<void>>(() => {
    if (!options.holdDocumentCleanup) return Promise.resolve()
    const gate = createDeferred<void>()
    documentCleanupGates.push(gate)
    return gate.promise
  })

  const destroy = vi.fn<() => Promise<void>>(() =>
    options.destroyError === undefined ? Promise.resolve() : Promise.reject(options.destroyError)
  )

  function makePage(pageNumber: number): EnginePage {
    const spec = options.pages?.[pageNumber - 1] ?? {}
    const view = spec.view ?? [0, 0, 300, 400]
    const page: EnginePage = {
      view,
      rotate: spec.rotate ?? 0,
      userUnit: spec.userUnit ?? 1,
      getViewport({ scale }: { scale: number }): EngineViewport {
        return { width: (view[2] - view[0]) * scale, height: (view[3] - view[1]) * scale }
      },
      render(params: Parameters<EnginePage['render']>[0]): EngineRenderTask {
        const task = new FakeRenderTask(cancelRejects)
        renderCalls.push({ pageNumber, params, task })
        const failure = options.renderErrors?.[pageNumber]
        if (failure !== undefined) task.reject(failure)
        else if (options.autoRender) task.resolve()
        return task
      },
      getTextContent(): Promise<EngineTextContent> {
        textContentCalls.push(pageNumber)
        const failure = options.getTextErrors?.[pageNumber]
        if (failure !== undefined) return Promise.reject(failure)
        const content = { items: options.texts?.[pageNumber] ?? [{ str: 'text', dir: 'ltr' }] }
        contentPages.set(content, pageNumber)
        return Promise.resolve(content)
      },
      getAnnotations(): Promise<ReadonlyArray<unknown>> {
        annotationCalls.push(pageNumber)
        const failure = options.annotationErrors?.[pageNumber]
        if (failure !== undefined) return Promise.reject(failure)
        return Promise.resolve(options.annotations?.[pageNumber] ?? [])
      },
      cleanup(): void {
        cleanupCalls.push(pageNumber)
        cleanupSpy(pageNumber)
      }
    }
    return page
  }

  const document: EngineDocument = {
    getViewerPreferences(): Promise<unknown> {
      if (options.viewerPreferencesError !== undefined) return Promise.reject(options.viewerPreferencesError)
      return Promise.resolve(options.viewerPreferences ?? null)
    },
    ...(options.documentCleanup ? { cleanup: documentCleanupSpy } : {}),
    numPages,
    fingerprints: options.fingerprints ?? ['fake-fingerprint', null],
    getPageLabels: () => Promise.resolve(options.labels ?? null),
    ...(options.noGetMetadata
      ? {}
      : {
          getMetadata(): Promise<{ info: unknown; metadata: { get(name: string): unknown } | null }> {
            if (options.metadataFailure !== undefined) return Promise.reject(options.metadataFailure)
            const xmp = options.metaXmpTitle
            return Promise.resolve({
              info: options.metaInfoTitle === undefined ? {} : { Title: options.metaInfoTitle },
              metadata: xmp === undefined ? null : { get: (name: string) => (name === 'dc:title' ? xmp : null) }
            })
          }
        }),
    getDestination(name: string): Promise<ReadonlyArray<unknown> | null> {
      destinationCalls.push(name)
      const failure = options.destinationErrors?.[name]
      if (failure !== undefined) return Promise.reject(failure)
      return Promise.resolve(options.destinations?.[name] ?? null)
    },
    getOutline(): Promise<ReadonlyArray<unknown> | null> {
      const call = outlineCalls.count++
      const failure = options.outlineFailures?.[call]
      if (failure !== undefined) return Promise.reject(failure)
      return Promise.resolve(options.outline ?? null)
    },
    getPageIndex(ref: { num: number; gen: number }): Promise<number> {
      const failure = options.pageIndexErrors?.[ref.num]
      if (failure !== undefined) return Promise.reject(failure)
      const index = options.pageIndexes?.[ref.num]
      return index === undefined
        ? Promise.reject(new Error('Page index not found'))
        : Promise.resolve(index)
    },
    async getPage(pageNumber: number): Promise<EnginePage> {
      getPageCalls.push(pageNumber)
      if (options.holdGetPage) {
        const gate = createDeferred<void>()
        held.set(pageNumber, [...(held.get(pageNumber) ?? []), gate])
        await gate.promise
      }
      const failure = options.getPageErrors?.[pageNumber]
      if (failure !== undefined) throw failure
      return makePage(pageNumber)
    }
  }

  const engine: PdfEngine = {
    getDocument(params: DocumentParams): EngineLoadingTask {
      getDocumentCalls.push(params)
      const promise =
        options.loadError === undefined ? Promise.resolve(document) : Promise.reject(options.loadError)
      promise.catch(() => {})
      return { promise, destroy }
    },
    createTextLayer(params): EngineTextLayer {
      const layer = new FakeTextLayer(cancelRejects, options.autoRender === true)
      textLayerCalls.push({ pageNumber: contentPages.get(params.textContent) ?? 0, params, layer })
      return layer
    }
  }

  return {
    engine,
    getDocumentCalls,
    getPageCalls,
    renderCalls,
    loadingTask: { destroy },
    textContentCalls,
    cleanupCalls,
    cleanupSpy,
    annotationCalls,
    destinationCalls,
    outlineCalls,
    textLayerCalls,
    documentCleanupSpy,
    settleDocumentCleanup(): void {
      for (const gate of documentCleanupGates.splice(0)) gate.resolve()
    },
    releasePage(pageNumber: number): void {
      for (const gate of held.get(pageNumber) ?? []) gate.resolve()
      held.delete(pageNumber)
    }
  }
}
