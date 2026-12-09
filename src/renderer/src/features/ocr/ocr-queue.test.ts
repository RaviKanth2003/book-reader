import { describe, expect, it, vi } from 'vitest'
import type { OcrSaveInput } from '../../../../shared/ipc'
import type { PageGeometry } from '../../pdf/types'
import { createEngineGate, createEngineLifecycle, createOcrQueue, type OcrEngine, type OcrQueueDeps } from './ocr-queue'

const GEOMETRY: PageGeometry = { width: 300, height: 400, rotation: 0, originX: 0, originY: 0 }
const SHOWN = { width: 1200, height: 1600 }
const HELLO = {
  confidence: 90,
  blocks: [
    {
      paragraphs: [
        { lines: [{ words: [{ text: 'Hello', confidence: 90, bbox: { x0: 120, y0: 160, x1: 400, y1: 240 } }] }] }
      ]
    }
  ]
}

/** Lets promise callbacks run (real timers: the queue's own timers are the fake clock's). */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise<void>((resolve) => setImmediate(resolve))
}

function makeClock() {
  let now = 0
  let nextId = 1
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    now: () => now,
    setTimeout: (fn: () => void, ms: number): unknown => {
      const id = nextId++
      timers.set(id, { at: now + ms, fn })
      return id
    },
    clearTimeout: (id: unknown): void => {
      timers.delete(id as number)
    },
    /** Moves time forward, running the timers that fall due in order, letting promises run after each. */
    async advance(ms: number): Promise<void> {
      const target = now + ms
      await settle()
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0]
        if (due === undefined) break
        timers.delete(due[0])
        now = Math.max(now, due[1].at)
        due[1].fn()
        await settle()
      }
      now = target
      await settle()
    }
  }
}

interface Options {
  pageCount?: number
  holdRender?: boolean
  holdRecognize?: boolean
}

function setup(options: Options = {}) {
  const clock = makeClock()
  const pageCount = options.pageCount ?? 6
  const window = { busy: false, since: 0 }
  const shown = { pages: [1], currentPage: 1 }
  const renders: Array<{ page: number; signal: AbortSignal; resolve(): void; reject(error: Error): void }> = []
  const recognitions: Array<{ resolve(): void }> = []
  const saves: Array<{ key: string; page: number; input: OcrSaveInput }> = []
  const results: number[] = []
  const terminate = vi.fn(() => Promise.resolve())
  const engine: OcrEngine = {
    recognize: () =>
      options.holdRecognize === true
        ? new Promise((resolve) => recognitions.push({ resolve: () => resolve(HELLO) }))
        : Promise.resolve(HELLO),
    terminate
  }
  const deps: OcrQueueDeps = {
    doc: {
      pageCount,
      readPageKind: () => Promise.resolve('scanned'),
      getPageGeometry: () => Promise.resolve(GEOMETRY)
    },
    bookKey: 'k'.repeat(32),
    shown: () => shown,
    renderWindow: () => window,
    renderForOcr: (page, signal) =>
      new Promise((resolve, reject) => {
        const image = { image: new Blob(['png']), scale: 4, shown: SHOWN }
        const entry = { page, signal, resolve: () => resolve(image), reject }
        renders.push(entry)
        if (options.holdRender !== true) entry.resolve()
      }),
    startEngine: () => Promise.resolve(engine),
    ipc: {
      pages: () => Promise.resolve([]),
      get: () => Promise.resolve(null),
      save: (key, page, input) => {
        saves.push({ key, page, input })
        return Promise.resolve()
      }
    },
    now: clock.now,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    log: () => undefined,
    onEngineFailure: () => undefined,
    onResult: (page: number) => {
      results.push(page)
    },
    onStatus: () => undefined
  }
  return { clock, window, shown, deps, renders, recognitions, saves, results, terminate }
}

describe('ocr queue', () => {
  it('F019_AC4_queueCancelsWaitsIdleEndsWorker_noRenderBeforeOneSecondOfIdle', async () => {
    // Nothing is rendered before the window has been idle for 1,000 ms.
    const idle = setup({ holdRender: true })
    createOcrQueue(idle.deps)
    await idle.clock.advance(900)
    expect(idle.renders, 'no render after 900 ms of idle').toHaveLength(0)
    await idle.clock.advance(300)
    expect(idle.renders.map((r) => r.page), 'first render after 1,000 ms of idle').toEqual([1])
    expect(idle.renders[0].signal.aborted).toBe(false)
  })

  it('F019_AC4_pageChangeAbortsRenderThenWaitsIdleThenReordersFromNewPage', async () => {
    const t = setup({ holdRender: true })
    const queue = createOcrQueue(t.deps)
    await t.clock.advance(1200)
    expect(t.renders.map((r) => r.page)).toEqual([1])

    // The reader pages to [4, 5]: the window is busy, then idle again from now.
    t.shown.pages = [4, 5]
    t.shown.currentPage = 4
    t.window.busy = true
    queue.pageChanged()
    await t.clock.advance(10)
    expect(t.renders[0].signal.aborted, 'the running OCR render is aborted by the page change').toBe(true)
    t.renders[0].reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
    t.window.busy = false
    t.window.since = t.clock.now()

    await t.clock.advance(900)
    expect(t.renders, 'no new render within 900 ms of idle').toHaveLength(1)
    await t.clock.advance(300)
    expect(t.renders.length, 'a render starts once 1,000 ms of idle have passed').toBe(2)
    expect(t.renders[1].page, 'the order restarts from the new current page').toBe(4)
    // An aborted render is not a failed page.
    expect(t.saves).toHaveLength(0)
  })

  it('F019_AC4_runningRecognitionFinishesAndIsSavedAfterPageChange', async () => {
    const t = setup({ holdRecognize: true })
    const queue = createOcrQueue(t.deps)
    await t.clock.advance(1200)
    expect(t.recognitions, 'page 1 is being recognized').toHaveLength(1)

    t.shown.pages = [4, 5]
    t.shown.currentPage = 4
    queue.pageChanged()
    await t.clock.advance(50)
    expect(t.saves, 'nothing saved while recognizing').toHaveLength(0)

    t.recognitions[0].resolve()
    await t.clock.advance(50)
    expect(t.saves.length, 'the running recognition finished and was saved').toBeGreaterThanOrEqual(1)
    expect(t.saves[0].key).toBe('k'.repeat(32))
    expect(t.saves[0].page).toBe(1)
    expect(typeof t.saves[0].input.engine).toBe('string')
    expect(t.saves[0].input.engine.length).toBeGreaterThan(0)
    expect(t.saves[0].input.lines).toEqual([
      { words: [{ text: 'Hello', rect: [30, 340, 100, 360], conf: 90 }] }
    ])
    expect(t.results[0]).toBe(1)
  })

  it('F019_AC4_workerEndsThirtySecondsAfterTheQueueEmpties', async () => {
    const t = setup({ pageCount: 2 })
    createOcrQueue(t.deps)
    await t.clock.advance(1200)
    // Both pages are read and saved; the queue is empty from here on.
    expect(t.saves.map((s) => s.page).sort()).toEqual([1, 2])
    expect(t.terminate).not.toHaveBeenCalled()

    await t.clock.advance(29_000)
    expect(t.terminate, 'the worker is still there 29 s after the queue emptied').not.toHaveBeenCalled()
    await t.clock.advance(1_500)
    expect(t.terminate, 'the worker ended 30 s after the queue emptied').toHaveBeenCalledTimes(1)
  })

  it('F019_AC4_pageTurnWhileGeometryLoadsDoesNotHangTheQueueOnATerminatedWorker', async () => {
    const t = setup({ pageCount: 2 })
    // Each started engine hangs forever once it is terminated (as tesseract.js 7 does).
    const engines: Array<{ terminated: boolean }> = []
    t.deps.startEngine = () => {
      const state = { terminated: false }
      engines.push(state)
      const engine: OcrEngine = {
        recognize: () => (state.terminated ? new Promise(() => undefined) : Promise.resolve(HELLO)),
        terminate: () => {
          state.terminated = true
          return Promise.resolve()
        }
      }
      return Promise.resolve(engine)
    }
    // The first geometry request is held open; the later ones answer at once.
    let releaseGeometry!: () => void
    let held = false
    t.deps.doc.getPageGeometry = () => {
      if (held) return Promise.resolve(GEOMETRY)
      held = true
      return new Promise((resolve) => {
        releaseGeometry = () => resolve(GEOMETRY)
      })
    }
    const queue = createOcrQueue(t.deps)
    await t.clock.advance(1100)
    expect(held, 'the queue is waiting for the first page geometry').toBe(true)

    // The reader turns the page while the geometry loads, then the geometry arrives.
    t.window.busy = true
    queue.pageChanged()
    await t.clock.advance(10)
    t.window.busy = false
    t.window.since = t.clock.now()
    releaseGeometry()
    await t.clock.advance(10)
    expect(t.renders, 'no render right after the page turn, without the 1 s of quiet').toHaveLength(0)

    await t.clock.advance(5000)
    expect(t.saves.map((s) => s.page).sort(), 'every page is still read').toEqual([1, 2])
    expect(queue.status().running, 'the queue ended, it is not stuck').toBe(false)
    expect(queue.status().failed, 'the interrupted page is not counted as failed').toBe(0)
  })
})

describe('engine gate (off, then automatically, within the grace)', () => {
  it('starts no new worker while an earlier queue is still stopping', async () => {
    const t = setup({ holdRecognize: true })
    const gate = createEngineGate()
    const first = createOcrQueue(t.deps)
    await t.clock.advance(1200)
    expect(t.recognitions, 'the first queue is recognizing').toHaveLength(1)

    // Off: the running recognition gets the grace period. The gate tracks the stop.
    gate.track(first.stop('off'))
    // Automatically again, at once: a second queue asks for its worker.
    let started = 0
    const second = createOcrQueue({
      ...t.deps,
      startEngine: () => gate.start(() => (started++, t.deps.startEngine()))
    })
    await t.clock.advance(1200)
    expect(started, 'no second worker while the first one is still in its grace').toBe(0)
    expect(t.terminate).not.toHaveBeenCalled()

    // The grace ends: the first worker is terminated, then the second one may start.
    await t.clock.advance(1500)
    expect(t.terminate, 'the first worker ended').toHaveBeenCalled()
    await t.clock.advance(1200)
    expect(started, 'one new worker after the first ended').toBe(1)
    expect(second.stats().workerAlive).toBe(true)
  })
})

describe('engine lifecycle (what the feature entry uses)', () => {
  it('F019_AC2_stopThroughLifecycleHoldsTheNextWorker', async () => {
    const t = setup({ holdRecognize: true })
    const lifecycle = createEngineLifecycle()
    const first = createOcrQueue(t.deps)
    await t.clock.advance(1200)
    expect(t.recognitions).toHaveLength(1)

    void lifecycle.stop(first, 'off')
    let started = 0
    const second = createOcrQueue({
      ...t.deps,
      startEngine: () => lifecycle.start(() => (started++, t.deps.startEngine()))
    })
    await t.clock.advance(1200)
    expect(started, 'no second worker while the first is stopping').toBe(0)
    await t.clock.advance(2700)
    expect(started, 'one worker after the first ended').toBe(1)
    expect(second.stats().workerAlive).toBe(true)
  })
})
