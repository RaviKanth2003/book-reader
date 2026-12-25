// F-045: the preview's timers, its one render and its release, with a fake engine and fake timers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { peekFilter } from '../../lib/link-peek'
import type { PageGeometry, PageKind, PdfDocument, RenderOutcome } from '../../pdf/types'
import { createPeekController, type PeekDeps, type PeekRequest } from './peek-controller'

const GEOMETRY: PageGeometry = { width: 612, height: 792, rotation: 0, originX: 0, originY: 0 }

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  promise.catch(() => undefined)
  return { promise, resolve, reject }
}

/** Lets promise callbacks and due timers run without moving the clock. */
const settle = () => vi.advanceTimersByTimeAsync(0)
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

function setup(dpr = 1) {
  const renders: Array<{
    page: number
    canvas: { width: number; height: number }
    done: ReturnType<typeof deferred<RenderOutcome>>
    cancel: ReturnType<typeof vi.fn>
  }> = []
  /** Pages the book view holds. */
  const held: number[] = []
  const releasePage = vi.fn()
  const warn = vi.fn<(message: string) => void>()
  const getPageGeometry = vi.fn(() => Promise.resolve(GEOMETRY))
  const getPageKind = vi.fn((): Promise<PageKind> => Promise.resolve('text'))
  const doc = { pageCount: 5, getPageGeometry, getPageKind } as unknown as PdfDocument
  const renderPage = vi.fn((_doc: unknown, page: number, canvas: { width: number; height: number }) => {
    const done = deferred<RenderOutcome>()
    const cancel = vi.fn(() => done.resolve('cancelled'))
    canvas.width = 360
    canvas.height = 466
    renders.push({ page, canvas, done, cancel })
    return { done: done.promise, cancel }
  })
  const deps: PeekDeps = {
    renderPage: renderPage as unknown as PeekDeps['renderPage'],
    releasePage,
    createCanvas: () =>
      ({ width: 0, height: 0, style: { width: '', height: '' }, remove: vi.fn() }) as unknown as HTMLCanvasElement,
    windowPages: () => held,
    view: () => ({ width: 1600, height: 900, dpr, direction: 'ltr' }),
    blocked: () => false,
    warn
  }
  const controller = createPeekController(deps)
  const request = (target: number): PeekRequest => ({
    doc,
    anchorPage: 1,
    key: `1:${target}`,
    target,
    linkRect: () => ({ left: 100, top: 100, right: 220, bottom: 116 })
  })
  const state = () => controller.store.getState()
  return { controller, deps, request, state, renders, renderPage, releasePage, getPageGeometry, getPageKind, held, doc, warn }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('peek controller (F-045)', () => {
  // Catches: opening on hover at once or after another delay, a press or a blur that leaves the rest
  // timer running, switching at once (or never) while open, the old page not given back on a switch.
  it('F045_AC1_restSwitchAndBlur', async () => {
    const t = setup()
    t.controller.arm(t.request(3))
    await wait(499)
    expect(t.renderPage).not.toHaveBeenCalled()
    expect(t.state().target).toBeNull()
    await wait(1)
    expect(t.state().target).toBe(3)
    expect(t.renderPage).toHaveBeenCalledTimes(1)
    expect(t.renders[0].page).toBe(3)
    t.renders[0].done.resolve('rendered')
    await settle()
    expect(t.state().state).toBe('shown')

    // another link while open: 150 ms, not 500
    t.controller.leaveLink()
    t.controller.arm(t.request(5))
    await wait(149)
    expect(t.state().target).toBe(3)
    await wait(1)
    expect(t.state().target).toBe(5)
    expect(t.releasePage).toHaveBeenCalledWith(t.doc, 3)
    expect(t.renders.map((r) => r.page)).toEqual([3, 5])
    t.controller.close()

    // a mouse button cancels the pending rest
    t.controller.arm(t.request(3))
    await wait(300)
    t.controller.pointerDown()
    await wait(1000)
    expect(t.state().target).toBeNull()
    expect(t.renderPage).toHaveBeenCalledTimes(2)

    // close() (the window losing focus) cancels it too
    t.controller.arm(t.request(3))
    await wait(300)
    t.controller.close()
    await wait(1000)
    expect(t.state().target).toBeNull()
    expect(t.renderPage).toHaveBeenCalledTimes(2)
  })

  // Catches: the closers attached only when the preview opens, so a window that loses focus (or a page
  // turn) during the rest still gets a preview.
  it('F045_AC1_closersCancelAPendingRest', async () => {
    const t = setup()
    // Stands for the window's blur and page-turn listeners: they exist only while attached.
    let closer: (() => void) | null = null
    const detach = vi.fn(() => {
      closer = null
    })
    const watch = vi.fn(() => {
      closer = () => t.controller.close()
      return detach
    })
    t.deps.watch = watch

    t.controller.arm(t.request(3))
    expect(watch).toHaveBeenCalledTimes(1)
    await wait(300)
    const fire = closer as (() => void) | null
    fire?.()
    await wait(1000)
    expect(t.state().target).toBeNull()
    expect(t.renderPage).not.toHaveBeenCalled()
    expect(detach).toHaveBeenCalledTimes(1)
  })

  // Catches: no leave delay (or a shorter or longer one), entering the preview not stopping it,
  // leaving the preview not starting it again.
  it('F045_AC2_leaveDelay', async () => {
    const t = setup()
    const open = async () => {
      t.controller.openNow(t.request(3))
      await settle()
    }

    await open()
    t.controller.leaveLink()
    await wait(199)
    expect(t.state().target).toBe(3)
    await wait(1)
    expect(t.state().target).toBeNull()

    // onto the preview before the delay is over, then off it again
    await open()
    t.controller.leaveLink()
    await wait(199)
    t.controller.enterPreview()
    await wait(1000)
    expect(t.state().target).toBe(3)
    t.controller.leavePreview()
    await wait(199)
    expect(t.state().target).toBe(3)
    await wait(1)
    expect(t.state().target).toBeNull()
  })

  // Catches: a late geometry answer that still renders (and so loads a released page again), releasing
  // a page the book view holds, releasing later than close(), a drawing left running or not counted,
  // a canvas that keeps its pixels.
  it('F045_AC5_staleAndHeldPages', async () => {
    const t = setup()

    // closed before the page's size is known
    const geometry = deferred<PageGeometry>()
    t.getPageGeometry.mockReturnValueOnce(geometry.promise)
    t.controller.openNow(t.request(5))
    await settle()
    t.controller.close()
    geometry.resolve(GEOMETRY)
    await settle()
    expect(t.renderPage).not.toHaveBeenCalled()
    expect(t.state().target).toBeNull()

    // a page the book view holds is never given back
    t.held.push(3)
    t.releasePage.mockClear()
    t.controller.openNow(t.request(3))
    await settle()
    t.renders[0].done.resolve('rendered')
    await settle()
    expect(t.state().state).toBe('shown')
    const releasedBefore = t.controller.stats().released
    t.controller.close()
    await settle()
    expect(t.releasePage).not.toHaveBeenCalled()
    expect(t.controller.stats().released).toBe(releasedBefore)

    // an unfinished drawing is cancelled and everything is given back inside close()
    const cancelledBefore = t.controller.stats().cancelled
    t.controller.openNow(t.request(5))
    await settle()
    const running = t.renders[1]
    expect(t.controller.stats().running).toBe(1)
    expect(t.controller.stats().canvases).toBe(1)
    t.releasePage.mockClear()
    t.controller.close()
    // no await between close() and these: the release happens inside close()
    expect(running.cancel).toHaveBeenCalled()
    expect(t.releasePage).toHaveBeenCalledTimes(1)
    expect(t.releasePage).toHaveBeenCalledWith(t.doc, 5)
    expect(running.canvas.width).toBe(0)
    expect(running.canvas.height).toBe(0)
    expect(t.state().canvas).toBeNull()
    expect(t.state().target).toBeNull()
    await settle()
    expect(t.controller.stats()).toMatchObject({ running: 0, canvases: 0, cancelled: cancelledBefore + 1 })
  })

  // Catches: the render not given the pixel cap, or a cap that follows a device pixel ratio above 2.
  // A 612 x 792 page fills the 360 px width, so at ratio 2 it is 720 x 932 device pixels.
  it('F045_AC5_pixelCapReachesTheRender', async () => {
    const t = setup(3)
    t.controller.openNow(t.request(3))
    await settle()
    expect(t.renderPage).toHaveBeenCalledTimes(1)
    const size = (t.renderPage.mock.calls[0] as unknown[])[3] as { cssWidth: number; maxPixels?: number }
    expect(size.cssWidth).toBeCloseTo(360, 5)
    expect(size.maxPixels).toBe(720 * 932)
    t.controller.close()
  })

  // Catches: a failed drawing left on 'loading' or closing the preview (no way to jump), an unhandled
  // rejection for a failed page size, a scanned page filtered as a text page. The card's text is in
  // peek-popup.test.ts.
  it('F045_AC6_errorAndFilter', async () => {
    const t = setup()
    t.controller.openNow(t.request(3))
    await settle()
    t.renders[0].done.reject(Object.assign(new Error('boom'), { name: 'PageRenderError' }))
    await settle()
    expect(t.state().state).toBe('error')
    expect(t.state().target).toBe(3)
    t.controller.close()

    t.getPageGeometry.mockReturnValueOnce(Promise.reject(new Error('no page')))
    t.controller.openNow(t.request(5))
    await settle()
    expect(t.state().state).toBe('error')
    expect(t.state().target).toBe(5)

    expect(peekFilter('text')).toBe('var(--page-filter)')
    expect(peekFilter('scanned')).toBe('var(--page-filter-scanned)')
    t.controller.close()

    // the drawn picture gets the filter of the target page's kind
    for (const [target, kind, filter] of [
      [3, 'scanned', 'var(--page-filter-scanned)'],
      [5, 'text', 'var(--page-filter)']
    ] as const) {
      t.getPageKind.mockResolvedValueOnce(kind)
      t.controller.openNow(t.request(target))
      await settle()
      t.renders[t.renders.length - 1].done.resolve('rendered')
      await settle()
      expect(t.state().state).toBe('shown')
      expect(t.state().canvas?.style.filter).toBe(filter)
      expect(t.getPageKind).toHaveBeenLastCalledWith(target)
      t.controller.close()
    }
  })

  // Catches: the failure's log line carrying the error's text (it can hold a URL, a label or book
  // text), no line at all, or a line that does not say which page failed (D10).
  it('F045_AC7_failureLogHasNoBookText', async () => {
    const t = setup()
    const secret = 'https://example.com/secret "Go to page xii" words from the book'
    const failure = () => Object.assign(new Error(secret), { name: 'PageRenderError' })
    const expectCleanLine = (page: number) => {
      expect(t.warn).toHaveBeenCalledTimes(1)
      const line = t.warn.mock.calls[0].join(' ')
      expect(line).toContain(`page ${page}`)
      for (const part of [secret, 'example.com', 'Go to page', 'words from the book']) {
        expect(line).not.toContain(part)
      }
      t.warn.mockClear()
    }

    // the drawing fails
    t.controller.openNow(t.request(3))
    await settle()
    t.renders[0].done.reject(failure())
    await settle()
    expect(t.state().state).toBe('error')
    expectCleanLine(3)
    t.controller.close()

    // the page's size can't be read
    t.getPageGeometry.mockReturnValueOnce(Promise.reject(failure()))
    t.controller.openNow(t.request(5))
    await settle()
    expect(t.state().state).toBe('error')
    expectCleanLine(5)
    t.controller.close()
  })
})
