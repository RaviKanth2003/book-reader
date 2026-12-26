import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  canvasPixelSize,
  pageSizeFromView,
  regionRenderTransform,
  renderTransform
} from '../lib/render-size'
import { documentOptions, pdfjsAssetUrls } from './document-options'
import { PageRenderError, PdfLoadError } from './errors'
import { createPdfApi } from './pdf-api'
import type { CoverCanvas, RenderCanvas, TextLayerContainer } from './types'
import {
  createFakeEngine,
  flush,
  invalidPdfException,
  passwordException,
  renderingCancelled,
  type FakeEngineOptions
} from './test-support/fake-engine'

const options = documentOptions(pdfjsAssetUrls('file:///C:/app/out/renderer/index.html'))
const BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46])
const SIZE = { cssWidth: 600, cssHeight: 800 }
const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

/** What a cover canvas looked like when toBlob was called (after the render, before it is freed). */
interface CanvasSnapshot {
  width: number
  height: number
  styleWidth: string
  styleHeight: string
}

function setup(engineOptions: FakeEngineOptions = {}, dpr = 1, blobResult: Blob | null = new Blob(['webp'])) {
  const fake = createFakeEngine(engineOptions)
  const warn = vi.fn<(message: string) => void>()
  // F-011: every canvas renderCover asks for, with a toBlob that records the canvas as it is then.
  const canvases: CoverCanvas[] = []
  const snapshots: CanvasSnapshot[] = []
  const toBlobCalls: Array<[string, number]> = []
  const createCanvas = (): CoverCanvas => {
    const canvas: CoverCanvas = {
      width: 300,
      height: 150,
      style: { width: '', height: '' },
      toBlob: (type, quality) => {
        toBlobCalls.push([type, quality])
        snapshots.push({
          width: canvas.width,
          height: canvas.height,
          styleWidth: canvas.style.width,
          styleHeight: canvas.style.height
        })
        return Promise.resolve(blobResult)
      }
    }
    canvases.push(canvas)
    return canvas
  }
  const api = createPdfApi({ engine: fake.engine, options, devicePixelRatio: () => dpr, warn, createCanvas })
  return { fake, warn, api, canvases, snapshots, toBlobCalls }
}

/** A canvas that has not been touched: 300 x 150 is the browser default. */
const makeCanvas = (): RenderCanvas => ({ width: 300, height: 150, style: { width: '', height: '' } })

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  // Nothing in this file may log through the console: failures go to the injected `warn`.
  expect(console.error).not.toHaveBeenCalled()
  expect(console.warn).not.toHaveBeenCalled()
  vi.restoreAllMocks()
})

describe('loadDocument', () => {
  it('F002_AC4_getDocumentCalledWithSafeOptions', async () => {
    const { api, fake } = setup()
    await api.loadDocument(BYTES)
    expect(fake.getDocumentCalls).toHaveLength(1)
    const params = fake.getDocumentCalls[0]
    expect(params.enableScripting).toBe(false)
    expect(params.isEvalSupported).toBe(false)
    expect(params).toMatchObject({ ...options })
    expect(params.data).toEqual(BYTES)
  })

  it('F002_AC1_documentExposesCountFingerprintLabels', async () => {
    const { api } = setup({ numPages: 65, fingerprints: ['abc', null], labels: ['i', 'ii'] })
    const doc = await api.loadDocument(BYTES)
    expect(doc.pageCount).toBe(65)
    expect(doc.fingerprint).toBe('abc')
    expect(await doc.getPageLabels()).toEqual(['i', 'ii'])

    const { api: unlabelled } = setup({ labels: null })
    expect(await (await unlabelled.loadDocument(BYTES)).getPageLabels()).toBeNull()
  })

  it('F002_AC5_pageSizesRotatedAndCached', async () => {
    const { api, fake } = setup({
      pages: [{ rotate: 0 }, { rotate: 90 }, { rotate: 270 }]
    })
    const doc = await api.loadDocument(BYTES)
    expect(await doc.getPageSizes()).toEqual([
      { width: 300, height: 400 },
      { width: 400, height: 300 },
      { width: 400, height: 300 }
    ])
    const calls = fake.getPageCalls.length
    expect(calls).toBe(3)
    await doc.getPageSizes()
    expect(fake.getPageCalls).toHaveLength(calls)
  })

  it('F002_AC6_passwordErrorMapsToPassword', async () => {
    const original = passwordException()
    const { api, fake } = setup({ loadError: original })
    const failure = await api.loadDocument(BYTES).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(PdfLoadError)
    expect(failure).toMatchObject({ reason: 'password' })
    expect((failure as PdfLoadError).cause).toBe(original)
    expect(fake.loadingTask.destroy).toHaveBeenCalled()
  })

  it('F002_AC6_invalidPdfMapsToDamaged', async () => {
    for (const loadError of [invalidPdfException(), new Error('something else')]) {
      const { api } = setup({ loadError })
      const failure = await api.loadDocument(BYTES).catch((error: unknown) => error)
      expect(failure).toBeInstanceOf(PdfLoadError)
      expect(failure).toMatchObject({ reason: 'damaged' })
    }
  })

  it('F002_AC6_loadErrorSurvivesFailingCleanup', async () => {
    const { api, fake } = setup({ loadError: invalidPdfException(), destroyError: new Error('x') })
    await expect(api.loadDocument(BYTES)).rejects.toMatchObject({ reason: 'damaged' })
    expect(fake.loadingTask.destroy).toHaveBeenCalled()
  })
})

describe('renderPage: sizes', () => {
  it('F002_AC2_renderSetsPixelAndCssSize', async () => {
    const { api, fake } = setup({}, 1.5)
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    const handle = api.renderPage(doc, 1, canvas, SIZE)
    await flush()
    expect(canvas).toMatchObject({
      width: 900,
      height: 1200,
      style: { width: '600px', height: '800px' }
    })
    expect(fake.renderCalls).toHaveLength(1)
    const { params, task } = fake.renderCalls[0]
    expect(params.canvas).toBe(canvas)
    expect(params.transform).toEqual(
      renderTransform(pageSizeFromView([0, 0, 300, 400], 0), { width: 900, height: 1200 })
    )
    task.resolve()
    expect(await handle.done).toBe('rendered')
  })

  it('F002_AC2_renderCapsHugeCanvas', async () => {
    const { api, fake } = setup({}, 2)
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    const handle = api.renderPage(doc, 1, canvas, { cssWidth: 12000, cssHeight: 9000 })
    await flush()
    const capped = canvasPixelSize(12000, 9000, 2)
    expect(capped).toMatchObject({ width: 16384, height: 12288, capped: true })
    expect(canvas).toMatchObject({
      width: 16384,
      height: 12288,
      // The page is shown at its full CSS size: the browser scales the smaller canvas up.
      style: { width: '12000px', height: '9000px' }
    })
    expect(fake.renderCalls[0].params.transform).toEqual(
      renderTransform({ width: 300, height: 400 }, { width: 16384, height: 12288 })
    )
    fake.renderCalls[0].task.resolve()
    expect(await handle.done).toBe('rendered')
  })

  it('renderPage_invalidInputThrows', async () => {
    const { api, fake } = setup({ numPages: 10 })
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    expect(() => api.renderPage(doc, 0, canvas, SIZE)).toThrow(RangeError)
    expect(() => api.renderPage(doc, 11, canvas, SIZE)).toThrow(RangeError)
    expect(() => api.renderPage(doc, 1.5, canvas, SIZE)).toThrow(RangeError)
    expect(() => api.renderPage(doc, 1, canvas, { cssWidth: 0, cssHeight: 800 })).toThrow(RangeError)
    expect(() => api.renderPage(doc, 1, canvas, { cssWidth: 600, cssHeight: Number.NaN })).toThrow(
      RangeError
    )
    expect(fake.getPageCalls).toEqual([])
    expect(canvas.width).toBe(300)
  })
})

describe('renderPage: region (F-032)', () => {
  it('F032_AC7_regionRenderSizeAndTransform', async () => {
    const { api, fake } = setup({}, 1.5)
    const doc = await api.loadDocument(BYTES)

    // A 300 x 400 pt page shown at 1200 x 1600 CSS px; the region 100,200 400 x 300 of the box.
    const canvas = makeCanvas()
    const region = { x: 100, y: 200, width: 400, height: 300 }
    const handle = api.renderPage(doc, 1, canvas, { cssWidth: 1200, cssHeight: 1600, region })
    await flush()
    // round(region x dpr), and the caller places the canvas: style is untouched.
    expect(canvas).toMatchObject({ width: 600, height: 450, style: { width: '', height: '' } })
    expect(fake.renderCalls[0].params.transform).toEqual(
      regionRenderTransform(
        { width: 300, height: 400 },
        { width: 1200, height: 1600 },
        region,
        { width: 600, height: 450 }
      )
    )
    // The shift is the region's origin at the canvas scale: -100 x 1.5 and -200 x 1.5.
    expect(fake.renderCalls[0].params.transform).toEqual([6, 0, 0, 6, -150, -300])
    fake.renderCalls[0].task.resolve()
    expect(await handle.done).toBe('rendered')

    // A fractional region rounds to whole device pixels.
    const odd = makeCanvas()
    api.renderPage(doc, 1, odd, {
      cssWidth: 1200,
      cssHeight: 1600,
      region: { x: 0, y: 0, width: 333.4, height: 100.2 }
    })
    await flush()
    expect(odd).toMatchObject({ width: 500, height: 150 })
  })

  it('F032_AC7_regionOnRotatedPageUsesRotatedBox', async () => {
    const { api, fake } = setup({ pages: [{ view: [0, 0, 300, 400], rotate: 90 }] }, 1.5)
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    const region = { x: 200, y: 100, width: 800, height: 600 }
    api.renderPage(doc, 1, canvas, { cssWidth: 1600, cssHeight: 1200, region })
    await flush()
    expect(canvas).toMatchObject({ width: 1200, height: 900 })
    // The shown page is 400 x 300 pt (rotation swaps the sides).
    expect(fake.renderCalls[0].params.transform).toEqual(
      regionRenderTransform(
        { width: 400, height: 300 },
        { width: 1600, height: 1200 },
        region,
        { width: 1200, height: 900 }
      )
    )
    expect(fake.renderCalls[0].params.transform).toEqual([6, 0, 0, 6, -300, -150])
  })

  it('F032_AC7_regionCanvasIsCappedByMaxPixels', async () => {
    const { api } = setup({}, 1.5)
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    api.renderPage(doc, 1, canvas, {
      cssWidth: 2400,
      cssHeight: 3200,
      maxPixels: 1_000_000,
      region: { x: 0, y: 0, width: 1200, height: 1200 }
    })
    await flush()
    // 1800 x 1800 = 3.24 MP wanted; the cap holds.
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(1_000_000)
    expect(canvas.width * canvas.height).toBeGreaterThan(900_000)
    // The region's own shape (square), not the page's (3:4): the canvas is the region's.
    expect(canvas.width / canvas.height).toBeCloseTo(1, 2)
  })

  it('F032_AC7_invalidRegionThrowsBeforeAnything', async () => {
    const { api, fake } = setup({ numPages: 10 }, 1.5)
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    const size = { cssWidth: 1200, cssHeight: 1600 }
    const bad = [
      { x: 0, y: 0, width: 0, height: 100 },
      { x: 0, y: 0, width: 100, height: -5 },
      { x: -1, y: 0, width: 100, height: 100 },
      { x: 0, y: Number.NaN, width: 100, height: 100 },
      { x: 0, y: 0, width: Number.POSITIVE_INFINITY, height: 100 },
      { x: 1000, y: 0, width: 300, height: 100 },
      { x: 0, y: 1500, width: 100, height: 200 }
    ]
    for (const region of bad) {
      expect(() => api.renderPage(doc, 1, canvas, { ...size, region }), JSON.stringify(region)).toThrow(
        RangeError
      )
    }
    expect(fake.getPageCalls).toEqual([])
    expect(canvas.width).toBe(300)
    // A region on the box's edge is fine.
    expect(() =>
      api.renderPage(doc, 1, canvas, { ...size, region: { x: 900, y: 1400, width: 300, height: 200 } })
    ).not.toThrow()
  })

  it('F032_AC7_noRegionKeepsF002Result', async () => {
    const { api, fake } = setup({}, 1.5)
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    api.renderPage(doc, 1, canvas, SIZE)
    await flush()
    expect(canvas).toMatchObject({ width: 900, height: 1200, style: { width: '600px', height: '800px' } })
    expect(fake.renderCalls[0].params.transform).toEqual(
      renderTransform({ width: 300, height: 400 }, { width: 900, height: 1200 })
    )
  })
})

describe('renderPage: failures', () => {
  it('F002_AC6_forcedDrawFailureRejects', async () => {
    const { api, warn } = setup({ renderErrors: { 7: new Error('boom') } })
    const doc = await api.loadDocument(BYTES)
    const handle = api.renderPage(doc, 7, makeCanvas(), SIZE)
    const failure = await handle.done.catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(PageRenderError)
    expect(failure).toMatchObject({
      pageNumber: 7,
      message: "Page 7 couldn't be displayed"
    })
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('7')
  })

  it('F002_AC6_getPageFailureRejects', async () => {
    const { api, warn } = setup({ getPageErrors: { 7: new Error('no such page') } })
    const doc = await api.loadDocument(BYTES)
    const failure = await api.renderPage(doc, 7, makeCanvas(), SIZE).done.catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(PageRenderError)
    expect(failure).toMatchObject({ pageNumber: 7, message: "Page 7 couldn't be displayed" })
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('F002_AC6_canvasUsableAfterFailure', async () => {
    const { api, fake } = setup({ renderErrors: { 7: new Error('boom') } })
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    await expect(api.renderPage(doc, 7, canvas, SIZE).done).rejects.toBeInstanceOf(PageRenderError)
    // The failed render is forgotten: a new render on the same canvas works and cancels nothing.
    const next = api.renderPage(doc, 1, canvas, SIZE)
    await flush()
    const failedTask = fake.renderCalls[0].task
    expect(failedTask.cancel).not.toHaveBeenCalled()
    fake.renderCalls[1].task.resolve()
    expect(await next.done).toBe('rendered')
  })

  it('F002_AC6_getPageFailureAfterCancelIsNotReported', async () => {
    const { api, fake, warn } = setup({
      holdGetPage: true,
      getPageErrors: { 3: new Error('late failure') }
    })
    const doc = await api.loadDocument(BYTES)
    const handle = api.renderPage(doc, 3, makeCanvas(), SIZE)
    handle.cancel()
    fake.releasePage(3)
    expect(await handle.done).toBe('cancelled')
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('renderPage: cancelling', () => {
  it('F002_AC7_secondRenderCancelsFirst', async () => {
    const { api, fake, warn } = setup()
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    const first = api.renderPage(doc, 1, canvas, SIZE)
    await flush()
    const second = api.renderPage(doc, 2, canvas, SIZE)
    await flush()
    expect(fake.renderCalls).toHaveLength(2)
    expect(fake.renderCalls[0].task.cancel).toHaveBeenCalled()
    expect(await first.done).toBe('cancelled')
    fake.renderCalls[1].task.resolve()
    expect(await second.done).toBe('rendered')
    expect(warn).not.toHaveBeenCalled()
  })

  it('F002_AC7_cancelWhilePageLoads', async () => {
    const { api, fake } = setup({ holdGetPage: true })
    const doc = await api.loadDocument(BYTES)
    const canvas = makeCanvas()
    const handle = api.renderPage(doc, 1, canvas, SIZE)
    handle.cancel()
    expect(await handle.done).toBe('cancelled')
    fake.releasePage(1)
    await flush()
    expect(fake.renderCalls).toHaveLength(0)
    expect(canvas).toEqual({ width: 300, height: 150, style: { width: '', height: '' } })
  })

  it('F002_AC7_cancelledRenderNeverRejects', async () => {
    for (const lateError of [renderingCancelled(), new Error('x')]) {
      const { api, fake, warn } = setup({ cancelRejects: false })
      const doc = await api.loadDocument(BYTES)
      const handle = api.renderPage(doc, 1, makeCanvas(), SIZE)
      await flush()
      handle.cancel()
      fake.renderCalls[0].task.reject(lateError)
      expect(await handle.done).toBe('cancelled')
      expect(warn).not.toHaveBeenCalled()
    }
  })

  it('F002_AC7_cancelIsIdempotent', async () => {
    const { api, fake } = setup()
    const doc = await api.loadDocument(BYTES)
    const handle = api.renderPage(doc, 1, makeCanvas(), SIZE)
    await flush()
    handle.cancel()
    expect(() => handle.cancel()).not.toThrow()
    expect(await handle.done).toBe('cancelled')
    expect(fake.renderCalls[0].task.cancel).toHaveBeenCalledTimes(1)
  })

  it('F002_AC7_otherCanvasesUnaffected', async () => {
    const { api, fake } = setup()
    const doc = await api.loadDocument(BYTES)
    const one = api.renderPage(doc, 1, makeCanvas(), SIZE)
    const two = api.renderPage(doc, 2, makeCanvas(), SIZE)
    await flush()
    expect(fake.renderCalls).toHaveLength(2)
    for (const call of fake.renderCalls) call.task.resolve()
    expect(await one.done).toBe('rendered')
    expect(await two.done).toBe('rendered')
    for (const call of fake.renderCalls) expect(call.task.cancel).not.toHaveBeenCalled()
  })

  it('F002_AC7_destroyCancelsUnfinishedRenders', async () => {
    const { api, fake } = setup()
    const doc = await api.loadDocument(BYTES)
    const one = api.renderPage(doc, 1, makeCanvas(), SIZE)
    const two = api.renderPage(doc, 2, makeCanvas(), SIZE)
    await flush()
    await doc.destroy()
    expect(await one.done).toBe('cancelled')
    expect(await two.done).toBe('cancelled')
    expect(fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
    const lastCancel = Math.max(
      ...fake.renderCalls.map((call) => call.task.cancel.mock.invocationCallOrder[0])
    )
    expect(fake.loadingTask.destroy.mock.invocationCallOrder[0]).toBeGreaterThan(lastCancel)

    const getPageCalls = fake.getPageCalls.length
    const late = api.renderPage(doc, 3, makeCanvas(), SIZE)
    expect(await late.done).toBe('cancelled')
    expect(fake.getPageCalls).toHaveLength(getPageCalls)

    await doc.destroy()
    expect(fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
  })
})

describe('F-024: releasing pages and page kinds', () => {
  it('F024_AC2_releasePageCancelsThenCleansUp', async () => {
    const { api, fake } = setup()
    const doc = await api.loadDocument(BYTES)
    const handle = api.renderPage(doc, 3, makeCanvas(), SIZE)
    await flush()
    expect(fake.renderCalls).toHaveLength(1)

    api.releasePage(doc, 3)
    expect(await handle.done).toBe('cancelled')
    expect(fake.cleanupCalls).toEqual([3])
    const cancelOrder = fake.renderCalls[0].task.cancel.mock.invocationCallOrder[0]
    expect(fake.cleanupSpy.mock.invocationCallOrder[0]).toBeGreaterThan(cancelOrder)

    // A page this document never loaded: nothing is loaded, nothing is cleaned.
    const getPageCalls = fake.getPageCalls.length
    expect(() => api.releasePage(doc, 9)).not.toThrow()
    await flush()
    expect(fake.getPageCalls).toHaveLength(getPageCalls)
    expect(fake.cleanupCalls).toEqual([3])

    // A destroyed document: no throw and no further cleanup.
    await doc.destroy()
    const cleanups = fake.cleanupCalls.length
    expect(() => api.releasePage(doc, 3)).not.toThrow()
    expect(fake.cleanupCalls).toHaveLength(cleanups)
  })

  it('F024_AC2_pageSizesReleaseEachPage', async () => {
    const { api, fake } = setup({ pages: [{ rotate: 0 }, { rotate: 90 }, { rotate: 270 }] })
    const doc = await api.loadDocument(BYTES)
    expect(await doc.getPageSizes()).toEqual([
      { width: 300, height: 400 },
      { width: 400, height: 300 },
      { width: 400, height: 300 }
    ])
    expect([...fake.cleanupCalls].sort()).toEqual([1, 2, 3])
    // Cached: the second call neither reads nor cleans again.
    await doc.getPageSizes()
    expect(fake.cleanupCalls).toHaveLength(3)
  })

  it('F024_AC6_pageKindFromText', async () => {
    const cases: Array<{ name: string; items: unknown[]; kind: 'text' | 'scanned' }> = [
      { name: 'no items', items: [], kind: 'scanned' },
      { name: 'spaces only', items: [{ str: ' ' }, { str: '   ' }], kind: 'scanned' },
      { name: 'newline only', items: [{ str: '\n' }], kind: 'scanned' },
      { name: 'no-break space only', items: [{ str: '\u00a0' }], kind: 'scanned' },
      {
        name: 'marked content without str',
        items: [{ type: 'beginMarkedContent' }, { type: 'endMarkedContent' }],
        kind: 'scanned'
      },
      { name: 'one character', items: [{ str: 'a' }], kind: 'text' },
      { name: 'one character after spaces', items: [{ str: ' ' }, { str: ' a ' }], kind: 'text' }
    ]
    for (const { name, items, kind } of cases) {
      const { api } = setup({ texts: { 1: items } })
      const doc = await api.loadDocument(BYTES)
      expect(await doc.getPageKind(1), name).toBe(kind)
    }
  })

  it('F024_AC6_pageKindCachedPerDocument', async () => {
    const { api, fake } = setup({ numPages: 4 })
    const doc = await api.loadDocument(BYTES)
    expect(await doc.getPageKind(2)).toBe('text')
    expect(await doc.getPageKind(2)).toBe('text')
    expect(fake.textContentCalls).toEqual([2])
    await expect(doc.getPageKind(0)).rejects.toBeInstanceOf(RangeError)
    await expect(doc.getPageKind(5)).rejects.toBeInstanceOf(RangeError)
    expect(fake.textContentCalls).toEqual([2])
  })

  it('F024_AC6_pageKindFailureNotCached', async () => {
    const failure = Object.assign(new Error('secret words from the page'), { name: 'FormatError' })
    const { api, fake, warn } = setup({ getTextErrors: { 2: failure } })
    const doc = await api.loadDocument(BYTES)
    await expect(doc.getPageKind(2)).rejects.toBe(failure)
    expect(warn).toHaveBeenCalledTimes(1)
    const message = warn.mock.calls[0][0]
    expect(message).toMatch(/\b2\b/)
    expect(message).toContain('FormatError')
    expect(message).not.toContain('secret words')

    // Not cached: the next request asks the engine again.
    await expect(doc.getPageKind(2)).rejects.toBe(failure)
    expect(fake.textContentCalls).toEqual([2, 2])
    expect(warn).toHaveBeenCalledTimes(2)
    // Another page is not affected.
    expect(await doc.getPageKind(1)).toBe('text')
  })

  it('F024_AC2_documentCleanupOnlyWhenIdleAndRendersWait', async () => {
    const { api, fake } = setup({ numPages: 30, documentCleanup: true, holdDocumentCleanup: true })
    const doc = await api.loadDocument(BYTES)
    // Pages 1-21 are loaded (a kind request loads its page); nothing renders yet.
    await Promise.all(range(1, 21).map((n) => doc.getPageKind(n)))
    expect(fake.documentCleanupSpy).not.toHaveBeenCalled()

    // 19 releases are not enough, even when a render ends and the document is idle.
    for (const n of range(1, 19)) api.releasePage(doc, n)
    const first = api.renderPage(doc, 22, makeCanvas(), SIZE)
    await flush()
    fake.renderCalls[0].task.resolve()
    expect(await first.done).toBe('rendered')
    await flush()
    expect(fake.documentCleanupSpy).not.toHaveBeenCalled()

    // The 20th release comes while a render runs: nothing happens until that render ends.
    const second = api.renderPage(doc, 23, makeCanvas(), SIZE)
    await flush()
    api.releasePage(doc, 20)
    await flush()
    expect(fake.documentCleanupSpy).not.toHaveBeenCalled()
    fake.renderCalls[1].task.resolve()
    expect(await second.done).toBe('rendered')
    await flush()
    expect(fake.documentCleanupSpy).toHaveBeenCalledTimes(1)

    // While it runs, a new render waits; when it settles, the render goes on.
    const third = api.renderPage(doc, 24, makeCanvas(), SIZE)
    await flush()
    expect(fake.renderCalls).toHaveLength(2)
    fake.settleDocumentCleanup()
    await flush()
    expect(fake.renderCalls).toHaveLength(3)
    fake.renderCalls[2].task.resolve()
    expect(await third.done).toBe('rendered')
    // A new count starts: no second document cleanup yet.
    await flush()
    expect(fake.documentCleanupSpy).toHaveBeenCalledTimes(1)
  })

  it('F024_edge_destroyReleasesBeforeDestroy', async () => {
    const { api, fake } = setup()
    const doc = await api.loadDocument(BYTES)
    const handle = api.renderPage(doc, 1, makeCanvas(), SIZE)
    await flush()
    expect(await doc.getPageKind(2)).toBe('text') // loads page 2 as well
    expect(fake.renderCalls).toHaveLength(1)

    await doc.destroy()
    expect(await handle.done).toBe('cancelled')
    expect([...fake.cleanupCalls].sort()).toEqual([1, 2])
    const cancelOrder = fake.renderCalls[0].task.cancel.mock.invocationCallOrder[0]
    const destroyOrder = fake.loadingTask.destroy.mock.invocationCallOrder[0]
    for (const order of fake.cleanupSpy.mock.invocationCallOrder) {
      expect(order).toBeGreaterThan(cancelOrder)
      expect(order).toBeLessThan(destroyOrder)
    }
  })
})

describe('F-014 getPageText', () => {
  it('F014_AC4_getPageTextCachesAndFillsKind', async () => {
    const items = [
      { type: 'beginMarkedContent' },
      { str: 'Hel', hasEOL: false },
      { str: 'LO ', hasEOL: true },
      { str: 'Wor­ld', hasEOL: false },
      { type: 'endMarkedContent' }
    ]
    const { api, fake, warn } = setup({ numPages: 5, texts: { 2: items, 3: [] } })
    const doc = await api.loadDocument(BYTES)

    // Normalized, and cached: the second call does not ask the engine again.
    expect((await doc.getPageText(2)).text).toBe('hello world')
    expect((await doc.getPageText(2)).text).toBe('hello world')
    expect(fake.textContentCalls).toEqual([2])
    // It fills the page-kind cache: no second extraction for the kind.
    expect(await doc.getPageKind(2)).toBe('text')
    expect(fake.textContentCalls).toEqual([2])

    // An image page: '' and the kind is scanned, with no second extraction.
    expect((await doc.getPageText(3)).text).toBe('')
    expect(await doc.getPageKind(3)).toBe('scanned')
    expect(fake.textContentCalls).toEqual([2, 3])

    // Outside 1..pageCount: RangeError, nothing asked.
    for (const n of [0, 6, 1.5]) await expect(doc.getPageText(n)).rejects.toBeInstanceOf(RangeError)
    expect(fake.textContentCalls).toEqual([2, 3])
    expect(warn).not.toHaveBeenCalled()
  })

  it('F014_AC4_whitespaceOnlyPageIsEmptyAndScanned', async () => {
    const { api, fake } = setup({
      numPages: 4,
      texts: {
        1: [{ str: ' ', hasEOL: false }, { str: '\n', hasEOL: false }, { str: ' ', hasEOL: false }],
        2: [{ str: '', hasEOL: true }],
        3: [{ str: ' ', hasEOL: true }, { str: '\t ', hasEOL: false }],
        4: [{ str: 'hi', hasEOL: false }]
      }
    })
    const doc = await api.loadDocument(BYTES)

    // No visible character: no text, and the page-kind cache the search fills says scanned.
    for (const n of [1, 2, 3]) {
      expect((await doc.getPageText(n)).text, `page ${n}`).toBe('')
      expect(await doc.getPageKind(n), `page ${n}`).toBe('scanned')
    }
    // Control: a page with real text is unaffected.
    expect((await doc.getPageText(4)).text).toBe('hi')
    expect(await doc.getPageKind(4)).toBe('text')
    expect(fake.textContentCalls).toEqual([1, 2, 3, 4])
  })

  it('F014_AC4_getPageTextFailureLogsNameOnlyAndRetries', async () => {
    const failure = Object.assign(new Error('secret words from the page'), { name: 'FormatError' })
    const { api, fake, warn } = setup({ numPages: 4, getTextErrors: { 2: failure } })
    const doc = await api.loadDocument(BYTES)
    await expect(doc.getPageText(2)).rejects.toBe(failure)
    expect(warn).toHaveBeenCalledTimes(1)
    const message = warn.mock.calls[0][0]
    expect(message).toMatch(/\b2\b/)
    expect(message).toContain('FormatError')
    expect(message).not.toContain('secret words')

    // Not cached: the next call asks the engine again.
    await expect(doc.getPageText(2)).rejects.toBe(failure)
    expect(fake.textContentCalls).toEqual([2, 2])
    expect(warn).toHaveBeenCalledTimes(2)
    // Another page is not affected.
    expect((await doc.getPageText(1)).text).toBe('text')
  })

  it('F014_AC4_getPageTextKeepsRenderWindowPagesLoaded', async () => {
    const { api, fake } = setup({ numPages: 8 })
    const doc = await api.loadDocument(BYTES)
    // Page 2 is held by a kind request (as a page in the render window is): it stays loaded and
    // its cached text content is used, not read again.
    expect(await doc.getPageKind(2)).toBe('text')
    expect((await doc.getPageText(2)).text).toBe('text')
    expect(fake.textContentCalls).toEqual([2])
    expect(fake.cleanupCalls).not.toContain(2)

    // Page 5 is in no window: it is freed again after its text was read.
    expect((await doc.getPageText(5)).text).toBe('text')
    expect(fake.cleanupCalls).toEqual([5])
    // Its text is cached as a string: no new engine read and no new load.
    const loads = fake.getPageCalls.length
    expect((await doc.getPageText(5)).text).toBe('text')
    expect(fake.textContentCalls).toEqual([2, 5])
    expect(fake.getPageCalls).toHaveLength(loads)
  })

  it('F014_AC4_getPageTextDroppedOnDestroy', async () => {
    const { api, fake } = setup({ numPages: 4 })
    const doc = await api.loadDocument(BYTES)
    expect((await doc.getPageText(2)).text).toBe('text')
    await doc.destroy()
    // The cache went with the document: a destroyed document gives no text, and asks no engine.
    await expect(doc.getPageText(2)).rejects.toBeInstanceOf(Error)
    expect(fake.textContentCalls).toEqual([2])
  })

  // Wrong implementation caught: a cache that keeps the lowercased string, so the second search loses
  // the page's capitals (or one that extracts the page again to get them back).
  it('F049_AC5_pageTextKeepsCaseAlsoWhenCached', async () => {
    const items = [
      { str: 'Hel', hasEOL: false },
      { str: 'LO ', hasEOL: true },
      { str: 'Wor\u00adld', hasEOL: false }
    ]
    const { api, fake } = setup({ numPages: 3, texts: { 2: items } })
    const doc = await api.loadDocument(BYTES)
    for (const call of ['first', 'cached']) {
      const page = await doc.getPageText(2)
      expect(page.text, call).toBe('hello world')
      expect(page.display.join(''), call).toBe('HelLO World')
      expect(page.display, `${call}: one entry per character of the text`).toHaveLength(page.text.length)
    }
    expect(fake.textContentCalls).toEqual([2])
  })
})

describe('F-025 links', () => {
  const ref = (num: number) => ({ num, gen: 0 })
  const link = (extra: Record<string, unknown>, rect: number[] = [10, 10, 60, 30]) => ({
    subtype: 'Link',
    rect,
    ...extra
  })

  it('F025_AC2_resolvesDestinations', async () => {
    const { api } = setup({
      numPages: 10,
      annotations: {
        1: [
          link({ dest: [ref(12), { name: 'XYZ' }, 0, 0, null] }, [10, 10, 60, 30]),
          link({ dest: [6, { name: 'Fit' }] }, [10, 40, 60, 60]),
          link({ dest: 'chapter2' }, [10, 70, 60, 90])
        ]
      },
      destinations: { chapter2: [ref(20), { name: 'Fit' }] },
      pageIndexes: { 12: 2, 20: 4 }
    })
    const doc = await api.loadDocument(BYTES)
    const links = await doc.getLinks(1)
    expect(links.map((l) => l.target)).toEqual([
      { kind: 'page', page: 3 },
      { kind: 'page', page: 7 },
      { kind: 'page', page: 5 }
    ])
    // PDF order is kept: the rectangles come back in the same order.
    expect(links.map((l) => l.rect)).toEqual([
      [10, 10, 60, 30],
      [10, 40, 60, 60],
      [10, 70, 60, 90]
    ])
  })

  it('F025_AC2_resolvesNamedActions', async () => {
    const actions = ['NextPage', 'PrevPage', 'FirstPage', 'LastPage'].map((action) => link({ action }))
    const { api } = setup({
      numPages: 10,
      annotations: { 4: actions, 10: actions.slice(0, 1), 1: actions.slice(1, 2) }
    })
    const doc = await api.loadDocument(BYTES)
    expect((await doc.getLinks(4)).map((l) => l.target)).toEqual([
      { kind: 'page', page: 5 },
      { kind: 'page', page: 3 },
      { kind: 'page', page: 1 },
      { kind: 'page', page: 10 }
    ])
    // Next on the last page and Prev on the first page stay where they are (not "unresolvable").
    expect((await doc.getLinks(10)).map((l) => l.target)).toEqual([{ kind: 'page', page: 10 }])
    expect((await doc.getLinks(1)).map((l) => l.target)).toEqual([{ kind: 'page', page: 1 }])
  })

  it('F025_AC2_rectAbsoluteUserSpace', async () => {
    // F-008 (plan spec problem 1): one frame for links and highlights. The rect comes back in
    // absolute user space (corners put in order): no view-box origin subtracted, no userUnit.
    const rect = [60, 70, 30, 40] // corners in any order
    const plain = setup({
      pages: [{ view: [10, 20, 310, 420] }],
      annotations: { 1: [link({ action: 'FirstPage' }, rect)] }
    })
    const doc = await plain.api.loadDocument(BYTES)
    expect((await doc.getLinks(1))[0].rect).toEqual([30, 40, 60, 70])

    const scaled = setup({
      pages: [{ view: [10, 20, 310, 420], userUnit: 2 }],
      annotations: { 1: [link({ action: 'FirstPage' }, rect)] }
    })
    const scaledDoc = await scaled.api.loadDocument(BYTES)
    expect((await scaledDoc.getLinks(1))[0].rect).toEqual([30, 40, 60, 70])
  })

  it('F025_AC5_unresolvableLeftOutAndLogged', async () => {
    const failing = Object.assign(new Error('no such page'), { name: 'FormatError' })
    const { api, warn, fake } = setup({
      numPages: 10,
      annotations: {
        1: [
          link({ dest: 'SecretDestinationName' }, [0, 0, 10, 10]),
          link({ dest: [ref(30), { name: 'Fit' }] }, [0, 20, 10, 30]),
          link({ dest: [99, { name: 'Fit' }] }, [0, 40, 10, 50]),
          link({ dest: [ref(31), { name: 'Fit' }] }, [0, 60, 10, 70])
        ]
      },
      destinations: { SecretDestinationName: null },
      pageIndexes: { 31: 1 },
      pageIndexErrors: { 30: failing }
    })
    const doc = await api.loadDocument(BYTES)
    const links = await doc.getLinks(1)
    expect(links.map((l) => l.target)).toEqual([{ kind: 'page', page: 2 }])
    expect(warn).toHaveBeenCalledTimes(3)
    for (const [message] of warn.mock.calls) {
      expect(message).toMatch(/^\[pdf\] page 1: a link's destination couldn't be resolved: /)
      expect(message).not.toContain('SecretDestinationName')
    }
    expect(warn.mock.calls.some(([message]) => message.includes('FormatError'))).toBe(true)

    // Cached: asking again neither reads the page again nor logs again.
    await doc.getLinks(1)
    expect(fake.annotationCalls).toEqual([1])
    expect(warn).toHaveBeenCalledTimes(3)
  })

  it('F025_AC5_nonWebTargetsAreOther', async () => {
    const longUrl = `https://example.com/${'a'.repeat(2100)}`
    const { api, warn } = setup({
      annotations: {
        1: [
          link({ url: 'mailto:a@b.c', unsafeUrl: 'mailto:a@b.c' }, [0, 0, 10, 10]),
          link({ unsafeUrl: 'file.pdf' }, [0, 10, 10, 20]),
          link({ url: 'https://u:p@example.com/' }, [0, 20, 10, 30]),
          link({ attachment: { filename: 'a.txt' } }, [0, 30, 10, 40]),
          link({ action: 'Print' }, [0, 40, 10, 50]),
          link({ url: longUrl }, [0, 50, 10, 60]),
          link({ url: 'https://example.com/' }, [0, 60, 10, 70]),
          link({ url: 'https://example.com' }, [0, 70, 10, 80]),
          link({}, [0, 80, 10, 90]), // no action at all: left out
          { subtype: 'Widget', rect: [0, 90, 10, 100], url: 'https://example.com/w' },
          link({ url: 'https://example.com/zero' }, [5, 5, 5, 20]), // no area: left out
          link({ url: 'https://example.com/nan' }, [0, 0, Number.NaN, 10]) // not finite: left out
        ]
      }
    })
    const doc = await api.loadDocument(BYTES)
    expect((await doc.getLinks(1)).map((l) => l.target)).toEqual([
      { kind: 'other' },
      { kind: 'other' },
      { kind: 'other' },
      { kind: 'other' },
      { kind: 'other' },
      { kind: 'other' },
      { kind: 'web', url: 'https://example.com/' },
      { kind: 'web', url: 'https://example.com/' } // the canonical form, as main will show it
    ])
    expect(warn).not.toHaveBeenCalled() // a link without an action is left out silently
  })

  it('F025_AC2_linksFailureNotCachedAndPagesChecked', async () => {
    const failure = Object.assign(new Error('secret words'), { name: 'FormatError' })
    const { api, fake, warn } = setup({ numPages: 3, annotationErrors: { 2: failure } })
    const doc = await api.loadDocument(BYTES)
    await expect(doc.getLinks(2)).rejects.toBe(failure)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('FormatError')
    expect(warn.mock.calls[0][0]).not.toContain('secret words')
    await expect(doc.getLinks(2)).rejects.toBe(failure)
    expect(fake.annotationCalls).toEqual([2, 2])
    await expect(doc.getLinks(0)).rejects.toBeInstanceOf(RangeError)
    await expect(doc.getLinks(4)).rejects.toBeInstanceOf(RangeError)
    await expect(doc.getPageRotation(0)).rejects.toBeInstanceOf(RangeError)
    await expect(doc.getPageRotation(4)).rejects.toBeInstanceOf(RangeError)
  })

  it('F025_AC2_pageRotationNormalised', async () => {
    const { api } = setup({
      pages: [{ rotate: 0 }, { rotate: 90 }, { rotate: 450 }, { rotate: -90 }, { rotate: 180 }]
    })
    const doc = await api.loadDocument(BYTES)
    const rotations = await Promise.all([1, 2, 3, 4, 5].map((n) => doc.getPageRotation(n)))
    expect(rotations).toEqual([0, 90, 90, 270, 180])
  })
})

describe('getDirectionHint (F-022)', () => {
  const hintOf = async (viewerPreferences: FakeEngineOptions['viewerPreferences']) => {
    const { api } = setup({ viewerPreferences })
    return (await api.loadDocument(BYTES)).getDirectionHint()
  }

  it('F022_AC4_getDirectionHintMapping', async () => {
    // A Map (pdfjs-dist 6.5) and a plain object (older versions) both work.
    expect(await hintOf(new Map([['Direction', 'R2L']]))).toBe('rtl')
    expect(await hintOf({ Direction: 'R2L' })).toBe('rtl')
    expect(await hintOf(new Map([['Direction', 'L2R']]))).toBe('ltr')
    expect(await hintOf({ Direction: 'L2R' })).toBe('ltr')
    // Other keys beside Direction don't matter.
    expect(await hintOf(new Map<string, unknown>([['HideToolbar', true], ['Direction', 'R2L']]))).toBe('rtl')

    // Anything else is no hint.
    expect(await hintOf(new Map([['Direction', 'None']]))).toBeNull()
    expect(await hintOf({ Direction: 'None' })).toBeNull()
    expect(await hintOf(new Map([['Direction', 'weird']]))).toBeNull()
    expect(await hintOf({ Direction: 'r2l' })).toBeNull()
    expect(await hintOf(new Map<string, unknown>([['Direction', 7]]))).toBeNull()
    expect(await hintOf({ Direction: 7 })).toBeNull()
    expect(await hintOf({ Direction: null })).toBeNull()
    expect(await hintOf(new Map<string, unknown>())).toBeNull()
    expect(await hintOf({})).toBeNull()
    expect(await hintOf({ HideToolbar: true })).toBeNull()
    expect(await hintOf(null)).toBeNull()
  })

  it('F022_AC4_getDirectionHintRejectionIsNull', async () => {
    const { api } = setup({ viewerPreferencesError: new Error('catalog unreadable') })
    const doc = await api.loadDocument(BYTES)
    await expect(doc.getDirectionHint()).resolves.toBeNull()
  })
})

describe('F-008 page geometry and text layers', () => {
  /** A container the way renderTextLayer touches it (an HTMLElement satisfies the same shape). */
  function makeContainer() {
    const replaceChildren = vi.fn<() => void>()
    const setProperty = vi.fn<(name: string, value: string) => void>()
    const container: TextLayerContainer = { replaceChildren, style: { setProperty } }
    return { container, replaceChildren, setProperty }
  }

  it('F008_AC2_getPageGeometryFromView', async () => {
    const { api, fake } = setup({ pages: [{ view: [10, 20, 310, 420], rotate: 450, userUnit: 2 }] })
    const doc = await api.loadDocument(BYTES)
    // The unrotated view box in user-space units (userUnit not applied), /Rotate normalised.
    expect(await doc.getPageGeometry(1)).toEqual({
      width: 300,
      height: 400,
      rotation: 90,
      originX: 10,
      originY: 20
    })
    // Cached per page: a second call loads no page.
    const loads = fake.getPageCalls.length
    await doc.getPageGeometry(1)
    expect(fake.getPageCalls).toHaveLength(loads)
    // A page nothing else holds is freed again after it was read.
    expect(fake.cleanupCalls).toEqual([1])

    // Outside 1…pageCount: RangeError.
    await expect(doc.getPageGeometry(0)).rejects.toBeInstanceOf(RangeError)
    await expect(doc.getPageGeometry(2)).rejects.toBeInstanceOf(RangeError)
  })

  it('F008_AC2_getPageGeometryFailureNotCached', async () => {
    const failing = Object.assign(new Error('no such page'), { name: 'FormatError' })
    const { api, fake, warn } = setup({ numPages: 2, getPageErrors: { 2: failing } })
    const doc = await api.loadDocument(BYTES)
    await expect(doc.getPageGeometry(2)).rejects.toBe(failing)
    // Logged with the page number and the error name only.
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('2')
    expect(warn.mock.calls[0][0]).toContain('FormatError')
    // Not cached: the next call asks the engine again.
    const loads = fake.getPageCalls.length
    await expect(doc.getPageGeometry(2)).rejects.toBe(failing)
    expect(fake.getPageCalls.length).toBeGreaterThan(loads)
  })

  it('F008_AC1_textLayerUsesCachedTextContent', async () => {
    const { api, fake } = setup()
    const doc = await api.loadDocument(BYTES)
    expect(await doc.getPageKind(2)).toBe('text')
    expect(fake.textContentCalls).toEqual([2])

    // First layer: reuses the content getPageKind read; it renders when the layer does.
    const first = makeContainer()
    const handle = api.renderTextLayer(doc, 2, first.container, SIZE)
    await flush()
    expect(fake.textContentCalls).toEqual([2])
    expect(fake.textLayerCalls).toHaveLength(1)
    expect(fake.textLayerCalls[0].pageNumber).toBe(2)
    expect(fake.textLayerCalls[0].params.container).toBe(first.container)
    // The layer is sized from the page: 600 CSS px wide for a 300 unit page is a scale of 2.
    const scales = first.setProperty.mock.calls.map(([, value]) => Number(value))
    expect(scales).toContain(2)
    fake.textLayerCalls[0].layer.resolve()
    expect(await handle.done).toBe('rendered')

    // Cancelling: done is 'cancelled', the TextLayer is cancelled and the container emptied.
    const second = makeContainer()
    const cancelled = api.renderTextLayer(doc, 2, second.container, SIZE)
    await flush()
    expect(fake.textContentCalls).toEqual([2])
    expect(fake.textLayerCalls).toHaveLength(2)
    second.replaceChildren.mockClear()
    cancelled.cancel()
    expect(await cancelled.done).toBe('cancelled')
    expect(fake.textLayerCalls[1].layer.cancel).toHaveBeenCalled()
    expect(second.replaceChildren).toHaveBeenCalled()
    // Safe to cancel again.
    expect(() => cancelled.cancel()).not.toThrow()

    // A released page's content is dropped: the next layer reads it again. The kind stays cached.
    api.releasePage(doc, 2)
    const third = makeContainer()
    api.renderTextLayer(doc, 2, third.container, SIZE)
    await flush()
    expect(fake.textContentCalls).toEqual([2, 2])
    expect(await doc.getPageKind(2)).toBe('text')
    expect(fake.textContentCalls).toEqual([2, 2])
  })

  it('F008_AC1_textLayerChecksInput', async () => {
    const { api } = setup({ numPages: 3 })
    const doc = await api.loadDocument(BYTES)
    const { container } = makeContainer()
    expect(() => api.renderTextLayer(doc, 0, container, SIZE)).toThrow(RangeError)
    expect(() => api.renderTextLayer(doc, 4, container, SIZE)).toThrow(RangeError)
    expect(() => api.renderTextLayer(doc, 1, container, { cssWidth: 0, cssHeight: 800 })).toThrow(RangeError)
  })

  it('getPageKind keeps no page that was released during a document cleanup', async () => {
    // Backlog (F-024): the release counter is read before waiting for a running cleanup, so a
    // release during that wait is noticed and the page is not kept loaded.
    const { api, fake } = setup({ numPages: 30, documentCleanup: true, holdDocumentCleanup: true })
    const doc = await api.loadDocument(BYTES)
    await Promise.all(range(1, 20).map((n) => doc.getPageKind(n)))
    for (const n of range(1, 20)) api.releasePage(doc, n)
    // A render that ends while nothing else runs starts the document cleanup (held).
    const render = api.renderPage(doc, 22, makeCanvas(), SIZE)
    await flush()
    fake.renderCalls[0].task.resolve()
    expect(await render.done).toBe('rendered')
    await flush()
    expect(fake.documentCleanupSpy).toHaveBeenCalledTimes(1)

    // A kind request waits for the cleanup; the page is released meanwhile.
    const kind = doc.getPageKind(25)
    await flush()
    expect(fake.getPageCalls).not.toContain(25)
    api.releasePage(doc, 25)
    fake.settleDocumentCleanup()
    expect(await kind).toBe('text')

    // The page was not kept: releasing it again frees nothing a second time.
    const freed = fake.cleanupCalls.filter((n) => n === 25).length
    api.releasePage(doc, 25)
    expect(fake.cleanupCalls.filter((n) => n === 25)).toHaveLength(freed)
  })

  it('document cleanup waits for a running link read', async () => {
    // Backlog (F-025): readPage (getLinks, getPageRotation, getPageGeometry) counts as running work.
    const { api, fake } = setup({ numPages: 30, documentCleanup: true, holdGetPage: true })
    const doc = await api.loadDocument(BYTES)
    const kinds = range(1, 20).map((n) => doc.getPageKind(n))
    for (const n of range(1, 20)) fake.releasePage(n)
    await Promise.all(kinds)
    for (const n of range(1, 20)) api.releasePage(doc, n)
    expect(fake.documentCleanupSpy).not.toHaveBeenCalled()

    // A link read is in flight (its page is still loading) ...
    const links = doc.getLinks(25)
    await flush()
    expect(fake.getPageCalls).toContain(25)

    // ... a render ends meanwhile: with enough releases the cleanup would run now, but must not.
    const render = api.renderPage(doc, 26, makeCanvas(), SIZE)
    await flush()
    fake.releasePage(26)
    await flush()
    fake.renderCalls[0].task.resolve()
    expect(await render.done).toBe('rendered')
    await flush()
    expect(fake.documentCleanupSpy).not.toHaveBeenCalled()

    // The link read ends: now the document is idle and the cleanup runs.
    fake.releasePage(25)
    await links
    await flush()
    expect(fake.documentCleanupSpy).toHaveBeenCalledTimes(1)
  })
})

describe('renderCover (F-011)', () => {
  const BOX = { maxWidth: 320, maxHeight: 480 }
  const px = (value: string): number => Number.parseFloat(value)

  it('F011_AC2_renderCoverFitsTheBoxAndFreesCanvas', async () => {
    // portrait 300 x 400 in a 1,313 page book: only page 1 is read
    const { api, fake, canvases, snapshots, toBlobCalls } = setup({ autoRender: true, numPages: 1313 })
    const { blob } = await api.renderCover(BYTES, BOX)
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.size).toBeGreaterThan(0)
    expect(fake.getPageCalls.length).toBeGreaterThan(0)
    expect(fake.getPageCalls.every((n) => n === 1)).toBe(true)
    expect(fake.renderCalls).toHaveLength(1)
    expect(fake.renderCalls[0].pageNumber).toBe(1)
    expect(canvases).toHaveLength(1)
    expect(fake.renderCalls[0].params.canvas).toBe(canvases[0])
    expect(toBlobCalls).toEqual([['image/webp', 0.8]])

    // 300 x 400 fits 320 x 480 by width: 320 x 426.67, never over the box, the ratio kept
    const portrait = snapshots[0]
    expect(px(portrait.styleWidth)).toBeLessThanOrEqual(320)
    expect(px(portrait.styleHeight)).toBeLessThanOrEqual(480)
    expect(px(portrait.styleWidth)).toBeGreaterThan(319)
    expect(px(portrait.styleWidth) / px(portrait.styleHeight)).toBeCloseTo(0.75, 2)
    // the canvas holds a real picture while it is encoded ...
    expect(portrait.width).toBeGreaterThan(0)
    expect(portrait.height).toBeGreaterThan(0)
    // ... and is freed afterwards, the document with it
    expect(canvases[0]).toMatchObject({ width: 0, height: 0 })
    expect(fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
    expect(api.coverStats()).toEqual({ made: 1, maxLoadedAtOnce: 1 })
  })

  it('F011_AC2_renderCoverFitsLandscapeAndTallPagesAndHighDpr', async () => {
    const landscape = setup({ autoRender: true, pages: [{ view: [0, 0, 600, 300] }] })
    await landscape.api.renderCover(BYTES, BOX)
    const wide = landscape.snapshots[0]
    expect(px(wide.styleWidth)).toBeCloseTo(320, 0)
    expect(px(wide.styleHeight)).toBeCloseTo(160, 0)
    expect(landscape.canvases[0]).toMatchObject({ width: 0, height: 0 })

    // a tall page is limited by the height
    const tall = setup({ autoRender: true, pages: [{ view: [0, 0, 100, 1000] }] })
    await tall.api.renderCover(BYTES, BOX)
    expect(px(tall.snapshots[0].styleHeight)).toBeCloseTo(480, 0)
    expect(px(tall.snapshots[0].styleWidth)).toBeCloseTo(48, 0)

    // a high devicePixelRatio can't push the canvas over the box in device pixels
    const dense = setup({ autoRender: true }, 3)
    await dense.api.renderCover(BYTES, BOX)
    expect(dense.snapshots[0].width).toBeLessThanOrEqual(320)
    expect(dense.snapshots[0].height).toBeLessThanOrEqual(480)
    expect(dense.snapshots[0].width).toBeGreaterThan(0)
  })

  it('F011_AC2_renderCoverDestroysDocumentOnFailure', async () => {
    // the page can't be drawn
    const broken = setup({ autoRender: true, renderErrors: { 1: new Error('boom') } })
    const failure = await broken.api.renderCover(BYTES, BOX).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(PageRenderError)
    expect(failure).toMatchObject({ pageNumber: 1 })
    expect(broken.canvases[0]).toMatchObject({ width: 0, height: 0 })
    expect(broken.fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
    expect(broken.toBlobCalls).toHaveLength(0)
    expect(broken.api.coverStats().made).toBe(0)

    // the browser can't encode WebP: a null blob
    const nullBlob = setup({ autoRender: true }, 1, null)
    const nullFailure = await nullBlob.api.renderCover(BYTES, BOX).catch((error: unknown) => error)
    expect(nullFailure).toBeInstanceOf(PageRenderError)
    expect(nullBlob.canvases[0]).toMatchObject({ width: 0, height: 0 })
    expect(nullBlob.fake.loadingTask.destroy).toHaveBeenCalledTimes(1)

    // the file can't be loaded
    const damaged = setup({ loadError: invalidPdfException() })
    await expect(damaged.api.renderCover(BYTES, BOX)).rejects.toBeInstanceOf(PdfLoadError)
    await expect(damaged.api.renderCover(BYTES, BOX)).rejects.toMatchObject({ reason: 'damaged' })
    const locked = setup({ loadError: passwordException() })
    await expect(locked.api.renderCover(BYTES, BOX)).rejects.toMatchObject({ reason: 'password' })
    // a load failure never counts as a loaded document
    expect(locked.api.coverStats()).toEqual({ made: 0, maxLoadedAtOnce: 0 })
  })

  it('F011_AC2_renderCoverAbortAndLoadedCount', async () => {
    // abort while the page is rendering
    const { api, fake, canvases, warn } = setup()
    const controller = new AbortController()
    const running = api.renderCover(BYTES, { ...BOX, signal: controller.signal })
    const settled = running.catch((error: unknown) => error)
    await flush()
    expect(fake.renderCalls).toHaveLength(1)
    controller.abort()
    const failure = await settled
    expect(failure).toBeInstanceOf(Error)
    expect((failure as Error).name).toBe('AbortError')
    expect(fake.renderCalls[0].task.cancel).toHaveBeenCalled()
    expect(fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
    expect(canvases[0]).toMatchObject({ width: 0, height: 0 })
    // an abort is not a failure: nothing is logged
    expect(warn).not.toHaveBeenCalled()
    expect(api.coverStats().made).toBe(0)

    // a signal that is already aborted: rejects, and every document that was loaded is destroyed
    const early = setup({ autoRender: true })
    const gone = new AbortController()
    gone.abort()
    const earlyFailure = await early.api
      .renderCover(BYTES, { ...BOX, signal: gone.signal })
      .catch((error: unknown) => error)
    expect((earlyFailure as Error).name).toBe('AbortError')
    expect(early.fake.loadingTask.destroy).toHaveBeenCalledTimes(early.fake.getDocumentCalls.length)

    // sequential covers: never more than one document loaded
    const sequential = setup({ autoRender: true })
    await sequential.api.renderCover(BYTES, BOX)
    await sequential.api.renderCover(BYTES, BOX)
    await sequential.api.renderCover(BYTES, BOX)
    expect(sequential.api.coverStats()).toEqual({ made: 3, maxLoadedAtOnce: 1 })
    expect(sequential.fake.loadingTask.destroy).toHaveBeenCalledTimes(3)

    // two overlapping covers: the peak is 2 (the number the e2e test must see as 1)
    const overlapping = setup()
    const first = overlapping.api.renderCover(BYTES, BOX)
    const second = overlapping.api.renderCover(BYTES, BOX)
    await flush()
    expect(overlapping.fake.renderCalls).toHaveLength(2)
    for (const call of overlapping.fake.renderCalls) call.task.resolve()
    await Promise.all([first, second])
    expect(overlapping.api.coverStats()).toEqual({ made: 2, maxLoadedAtOnce: 2 })
  })
})

describe('book titles (F-027)', () => {
  const BOX = { maxWidth: 320, maxHeight: 480 }

  it('F027_AC1_readTitlePrefersXmpThenInfo', async () => {
    const titleOf = async (engine: FakeEngineOptions): Promise<string | null> => {
      const { api } = setup(engine)
      return (await api.loadDocument(BYTES)).getMetadataTitle()
    }
    // XMP dc:title first, then the Info Title
    expect(await titleOf({ metaXmpTitle: 'From XMP', metaInfoTitle: 'From Info' })).toBe('From XMP')
    expect(await titleOf({ metaInfoTitle: 'From Info' })).toBe('From Info')
    expect(await titleOf({ metaXmpTitle: 'ספר בדיקה' })).toBe('ספר בדיקה')
    // the raw string as PDF.js gives it: the rule runs later, in the renderer
    expect(await titleOf({ metaInfoTitle: 'Microsoft Word - report.docx' })).toBe('Microsoft Word - report.docx')
    // no title anywhere, or a value that is not a string: null
    expect(await titleOf({})).toBeNull()
    expect(await titleOf({ metaInfoTitle: 42 })).toBeNull()
    expect(await titleOf({ metaInfoTitle: { Name: 'x' } })).toBeNull()
    expect(await titleOf({ metaInfoTitle: null })).toBeNull()
    // an engine without getMetadata: null
    expect(await titleOf({ noGetMetadata: true, metaInfoTitle: 'Never read' })).toBeNull()
  })

  it('F027_AC5_aFailedMetadataReadGivesNullAndLogsOnlyTheErrorName', async () => {
    const failure = Object.assign(new Error('Secret Title Text inside'), { name: 'FormatError' })
    const { api, warn } = setup({ metadataFailure: failure })
    const doc = await api.loadDocument(BYTES)
    expect(await doc.getMetadataTitle()).toBeNull()
    // the document is still usable
    expect(doc.pageCount).toBeGreaterThan(0)
    const lines = warn.mock.calls.map((call) => call[0])
    expect(lines.length).toBeGreaterThanOrEqual(1)
    expect(lines.join('\n')).toContain('FormatError')
    expect(lines.join('\n')).not.toContain('Secret')
  })

  it('F027_AC9_readTitleNeverRejects', async () => {
    const { readTitle } = await import('./read-title')
    const { api } = setup({ metaInfoTitle: 'Open title' })
    expect(await readTitle(await api.loadDocument(BYTES))).toBe('Open title')
    const broken = setup({ metadataFailure: new Error('boom') })
    expect(await readTitle(await broken.api.loadDocument(BYTES))).toBeNull()
    // a document whose getMetadataTitle itself rejects
    const doc = { getMetadataTitle: () => Promise.reject(new Error('boom')) } as never
    expect(await readTitle(doc)).toBeNull()
  })

  it('F027_AC1_renderCoverReturnsBlobAndTitleAndReadCoverTitleDestroys', async () => {
    const withTitle = setup({ autoRender: true, metaInfoTitle: 'Cover title' })
    const made = await withTitle.api.renderCover(BYTES, BOX)
    expect(made.blob).toBeInstanceOf(Blob)
    expect(made.title).toBe('Cover title')
    // one document load gives both, and it is destroyed
    expect(withTitle.fake.getDocumentCalls).toHaveLength(1)
    expect(withTitle.fake.loadingTask.destroy).toHaveBeenCalledTimes(1)

    const untitled = setup({ autoRender: true })
    expect((await untitled.api.renderCover(BYTES, BOX)).title).toBeNull()

    // a title-only read: loads, reads, destroys; no page is rendered, no canvas made
    const only = setup({ metaXmpTitle: 'Only the title' })
    expect(await only.api.readCoverTitle(BYTES)).toBe('Only the title')
    expect(only.fake.renderCalls).toHaveLength(0)
    expect(only.canvases).toHaveLength(0)
    expect(only.fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
    expect(only.api.coverStats().maxLoadedAtOnce).toBe(1)

    // a damaged book: rejects as renderCover does, and the document is destroyed
    const damaged = setup({ loadError: invalidPdfException() })
    await expect(damaged.api.readCoverTitle(BYTES)).rejects.toBeInstanceOf(PdfLoadError)

    // an aborted signal: AbortError, not a failure
    const gone = new AbortController()
    gone.abort()
    const early = setup({ metaInfoTitle: 'x' })
    const aborted = await early.api.readCoverTitle(BYTES, gone.signal).catch((error: unknown) => error)
    expect((aborted as Error).name).toBe('AbortError')
    expect(early.fake.loadingTask.destroy).toHaveBeenCalledTimes(early.fake.getDocumentCalls.length)
  })
})

describe('renderBookPages (F-070)', () => {
  const PART_ONE = [{ title: 'Part One', dest: [{ num: 9, gen: 0 }, { name: 'Fit' }], url: null, items: [] }]
  const ENGINE: FakeEngineOptions = { autoRender: true, numPages: 10, outline: PART_ONE, pageIndexes: { 9: 3 } }
  const WANTED = [4, 5].map((page) => ({ page, maxWidth: 352, maxHeight: 496 }))
  const run = (api: ReturnType<typeof setup>['api'], signal = new AbortController().signal) => {
    const onOutline = vi.fn()
    const asked: unknown[] = []
    const result = api.renderBookPages(BYTES, {
      signal,
      onOutline,
      choose: async (pageCount, sizeOf) => {
        asked.push(pageCount, await sizeOf(4), await sizeOf(5))
        return WANTED
      }
    })
    return { result, onOutline, asked }
  }

  // Catches: a load each for the chapter and the pages, a document or canvas left open after a
  // failure or an abort, the render not cancelled, pictures at the cover's size, no pictures when
  // only the table of contents can't be read.
  it('F070_AC6_oneLoadAlwaysDestroyed', async () => {
    const good = setup(ENGINE)
    const { result, onOutline, asked } = run(good.api)
    const pages = await result
    expect(pages.map((p) => p.page)).toEqual([4, 5])
    expect(pages.every((p) => p.blob instanceof Blob)).toBe(true)
    expect(asked).toEqual([10, { width: 300, height: 400 }, { width: 300, height: 400 }])
    expect(onOutline).toHaveBeenCalledTimes(1)
    expect(onOutline.mock.calls[0]?.[0]).toMatchObject([{ title: 'Part One' }])
    expect(onOutline.mock.calls[0]?.[1]).toBe(10)
    expect(good.fake.getDocumentCalls).toHaveLength(1)
    expect(good.fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
    expect(good.fake.renderCalls.map((call) => call.pageNumber).sort()).toEqual([4, 5])
    // 300 x 400 into 352 x 496: by width
    for (const shot of good.snapshots) {
      expect(shot.width).toBeGreaterThanOrEqual(350)
      expect(shot.width).toBeLessThanOrEqual(352)
    }
    for (const canvas of good.canvases) expect(canvas).toMatchObject({ width: 0, height: 0 })
    // not a cover, and never more than one document
    expect(good.api.coverStats()).toEqual({ made: 0, maxLoadedAtOnce: 1 })

    // a page that can't be drawn
    const broken = setup({ ...ENGINE, renderErrors: { 5: new Error('boom') } })
    await expect(run(broken.api).result).rejects.toBeInstanceOf(PageRenderError)
    expect(broken.fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
    for (const canvas of broken.canvases) expect(canvas).toMatchObject({ width: 0, height: 0 })

    // cancelled while a page is being drawn
    const held = setup({ ...ENGINE, autoRender: false })
    const controller = new AbortController()
    const settled = run(held.api, controller.signal).result.catch((error: unknown) => error)
    await flush()
    expect(held.fake.renderCalls.length).toBeGreaterThan(0)
    controller.abort()
    expect(((await settled) as Error).name).toBe('AbortError')
    expect(held.fake.renderCalls[0]?.task.cancel).toHaveBeenCalled()
    expect(held.fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
    for (const canvas of held.canvases) expect(canvas).toMatchObject({ width: 0, height: 0 })
    expect(held.warn).not.toHaveBeenCalled()

    // the table of contents can't be read: the pages are still drawn, and no chapter is reported
    const noOutline = setup({ ...ENGINE, outlineFailures: [new Error('boom')] })
    const without = run(noOutline.api)
    expect((await without.result).map((p) => p.page)).toEqual([4, 5])
    expect(without.onOutline).not.toHaveBeenCalled()
    expect(noOutline.fake.loadingTask.destroy).toHaveBeenCalledTimes(1)
  })
})
