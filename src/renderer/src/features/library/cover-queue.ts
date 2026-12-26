// The cover queue (F-011): makes covers strictly one at a time, so at most one cover document is
// loaded (spec AC-2; the memory budget, plan R1).
//
//   enqueue(path) ─► waiting ─► library:read ─► renderCover(bytes, signal) ─► library:save-cover
//                                    │ any failure ─► setState({ error }) and on to the next one
//   A share book not opened in this session isn't read (`notOpened`): 'plain', not an error.
//   F-027: the cover render also gives the book's title: save cover ─► library:save-title ─► setTitle.
//   A book whose cover is cached but whose title isn't is a title-only item: read ─► readTitle ─►
//   save-title ─► setTitle (no cover, no state change; a failure sets nothing).
//   cancel() ─► waiting dropped, the running item's signal aborted (no state set for it)
//
// Each item waits for the one before it to settle, also after a cancel, so an aborted cover's
// document is destroyed before the next one loads. A new queue waits the same way for `after`, the
// cancelled queue before it; the open book's 15 s start only once that wait is over.
import type { ReadBookResult } from '../../../../shared/ipc'
import { coverFailureOf, coverFailureOfRead } from '../../lib/cover-failure'
import type { CoverState } from '../../stores/library-store'

export interface CoverQueueDeps {
  read(path: string): Promise<ReadBookResult>
  render(bytes: Uint8Array, signal: AbortSignal): Promise<{ blob: Blob; title: string | null }>
  /** F-027: a title-only item: the book's title without a cover. */
  readTitle(bytes: Uint8Array, signal: AbortSignal): Promise<string | null>
  save(path: string, bytes: Uint8Array): Promise<void>
  /** F-027: library:save-title; a rejection is a warning (file name and error name only). */
  saveTitle(path: string, title: string | null): Promise<void>
  /** F-027: the title shows on the card for this session. */
  setTitle(path: string, title: string | null): void
  /** F-027: asked when an item starts: 'cover' when the cover is missing, else 'title'. */
  needs(path: string): 'cover' | 'title'
  /** F-060: true in the Margin look, where a title that can't be read marks the book (no cover is made). */
  titleFailureShows?(): boolean
  setState(path: string, state: CoverState): void
  /** Gets the file name and the error's name only (D10). */
  warn(message: string): void
}

/** F-070: how long the open book's pictures may take before they are given up. */
export const OPEN_PAGES_TIMEOUT_MS = 15_000

/** F-070: the pictures of the book being read: one more item of the queue, one document load. */
export interface OpenJob {
  /** The book and page; the same key already running or waiting is left alone. */
  key: string
  run(signal: AbortSignal): Promise<void>
  /** 15 s after its start: the signal is aborted. */
  timedOut(): void
  failed(error: unknown): void
}

export interface CoverQueue {
  /** Ignored for a path already waiting, running or done since the queue was made. */
  enqueue(path: string): void
  /** F-062: a cover asked for by name: first in line, also for a path already done. */
  request(path: string): void
  /** F-070: runs after a requested cover and before everything else; null or another key aborts it. */
  setOpenJob(job: OpenJob | null): void
  /** Drops the waiting items and aborts the running one; they may be enqueued again later. */
  cancel(): void
  /** Resolves once nothing is waiting or running. */
  idle(): Promise<void>
}

const fileNameOf = (path: string): string => path.split(/[\\/]/).pop() ?? ''
const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')
const isAbortError = (error: unknown): boolean => error instanceof Error && error.name === 'AbortError'

/** `after`: the cancelled queue's `idle()`; nothing is started until it resolves. */
export function createCoverQueue(deps: CoverQueueDeps, after?: Promise<void>): CoverQueue {
  let waiting: string[] = []
  const seen = new Set<string>()
  let running: { path: string; kind: 'cover' | 'title'; controller: AbortController } | null = null
  let active = false
  /** F-062: waiting paths asked for by name; they go before the open book's job. */
  const urgent = new Set<string>()
  let openWaiting: OpenJob | null = null
  let openRunning: { key: string; controller: AbortController } | null = null
  let drained: Promise<void> = Promise.resolve()

  /** Saves the title in main (a failure only warns), then shows it. Never logs the title. */
  async function giveTitle(path: string, title: string | null): Promise<void> {
    try {
      await deps.saveTitle(path, title)
    } catch (error) {
      deps.warn(`[library] the title of ${fileNameOf(path)} couldn't be saved: ${errorName(error)}`)
    }
    deps.setTitle(path, title)
  }

  /** A title-only item: a failure leaves the card as it is, unless `titleFailureShows`. */
  async function makeTitle(path: string, signal: AbortSignal): Promise<void> {
    try {
      const result = await deps.read(path)
      if (signal.aborted) return
      if (!result.ok) {
        if (result.notOpened) deps.setState(path, 'plain')
        else if (deps.titleFailureShows?.()) deps.setState(path, { error: coverFailureOfRead(result) ?? 'unreadable' })
        return
      }
      const title = await deps.readTitle(result.bytes, signal)
      if (signal.aborted) return
      await giveTitle(path, title)
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return
      deps.warn(`[library] the title of ${fileNameOf(path)} couldn't be read: ${errorName(error)}`)
      if (deps.titleFailureShows?.()) deps.setState(path, { error: coverFailureOf(error) })
    }
  }

  async function make(path: string, kind: 'cover' | 'title', signal: AbortSignal): Promise<void> {
    if (kind === 'title') return makeTitle(path, signal)
    try {
      const result = await deps.read(path)
      if (signal.aborted) return
      const failure = coverFailureOfRead(result)
      if (!result.ok) {
        deps.setState(path, result.notOpened ? 'plain' : { error: failure ?? 'unreadable' })
        return
      }
      const { blob, title } = await deps.render(result.bytes, signal)
      if (signal.aborted) return
      const bytes = new Uint8Array(await blob.arrayBuffer())
      if (signal.aborted) return
      await deps.save(path, bytes)
      if (signal.aborted) return
      await giveTitle(path, title)
      if (signal.aborted) return
      deps.setState(path, 'shown')
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return
      deps.warn(`[library] the cover of ${fileNameOf(path)} couldn't be made: ${errorName(error)}`)
      deps.setState(path, { error: coverFailureOf(error) })
    }
  }

  async function runOpenJob(job: OpenJob): Promise<void> {
    const controller = new AbortController()
    openRunning = { key: job.key, controller }
    const timer = setTimeout(() => {
      if (controller.signal.aborted) return
      controller.abort()
      job.timedOut()
    }, OPEN_PAGES_TIMEOUT_MS)
    try {
      await job.run(controller.signal)
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) job.failed(error)
    } finally {
      clearTimeout(timer)
      openRunning = null
    }
  }

  async function run(): Promise<void> {
    try {
      if (after !== undefined) await after
      for (;;) {
        const job = openWaiting
        if (job !== null && !(waiting[0] !== undefined && urgent.has(waiting[0]))) {
          openWaiting = null
          await runOpenJob(job)
          continue
        }
        const path = waiting.shift()
        if (path === undefined) break
        urgent.delete(path)
        const controller = new AbortController()
        const kind = deps.needs(path)
        running = { path, kind, controller }
        await make(path, kind, controller.signal)
        running = null
      }
    } finally {
      active = false
    }
  }

  function start(): void {
    if (active) return
    active = true
    drained = run()
  }

  return {
    enqueue(path) {
      if (seen.has(path)) return
      seen.add(path)
      waiting.push(path)
      start()
    },
    request(path) {
      // Its cover is being made right now: nothing to add.
      if (running?.path === path && running.kind === 'cover' && !running.controller.signal.aborted) return
      seen.add(path)
      urgent.add(path)
      waiting = [path, ...waiting.filter((other) => other !== path)]
      start()
    },
    setOpenJob(job) {
      if (job !== null && openRunning?.key === job.key && !openRunning.controller.signal.aborted) {
        openWaiting = null
        return
      }
      openRunning?.controller.abort()
      openWaiting = job
      if (job !== null) start()
    },
    cancel() {
      for (const path of waiting) seen.delete(path)
      waiting = []
      urgent.clear()
      openWaiting = null
      openRunning?.controller.abort()
      if (running !== null) {
        seen.delete(running.path)
        running.controller.abort()
      }
    },
    idle: () => drained
  }
}
