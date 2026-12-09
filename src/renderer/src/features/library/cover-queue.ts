// The cover queue (F-011): makes covers strictly one at a time, so at most one cover document is
// loaded (spec AC-2; the memory budget, plan R1).
//
//   enqueue(path) ─► waiting ─► library:read ─► renderCover(bytes, signal) ─► library:save-cover
//                                    │ any failure ─► setState({ error }) and on to the next one
//   F-027: the cover render also gives the book's title: save cover ─► library:save-title ─► setTitle.
//   A book whose cover is cached but whose title isn't is a title-only item: read ─► readTitle ─►
//   save-title ─► setTitle (no cover, no state change; a failure sets nothing).
//   cancel() ─► waiting dropped, the running item's signal aborted (no state set for it)
//
// Each item waits for the one before it to settle, also after a cancel, so an aborted cover's
// document is destroyed before the next one loads.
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
  setState(path: string, state: CoverState): void
  /** Gets the file name and the error's name only (D10). */
  warn(message: string): void
}

export interface CoverQueue {
  /** Ignored for a path already waiting, running or done since the queue was made. */
  enqueue(path: string): void
  /** Drops the waiting items and aborts the running one; they may be enqueued again later. */
  cancel(): void
  /** Resolves once nothing is waiting or running. */
  idle(): Promise<void>
}

const fileNameOf = (path: string): string => path.split(/[\\/]/).pop() ?? ''
const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')
const isAbortError = (error: unknown): boolean => error instanceof Error && error.name === 'AbortError'

export function createCoverQueue(deps: CoverQueueDeps): CoverQueue {
  let waiting: string[] = []
  const seen = new Set<string>()
  let running: { path: string; controller: AbortController } | null = null
  let active = false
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

  /** A title-only item: any failure leaves the card as it is. */
  async function makeTitle(path: string, signal: AbortSignal): Promise<void> {
    try {
      const result = await deps.read(path)
      if (signal.aborted || !result.ok) return
      const title = await deps.readTitle(result.bytes, signal)
      if (signal.aborted) return
      await giveTitle(path, title)
    } catch (error) {
      if (signal.aborted || isAbortError(error)) return
      deps.warn(`[library] the title of ${fileNameOf(path)} couldn't be read: ${errorName(error)}`)
    }
  }

  async function make(path: string, signal: AbortSignal): Promise<void> {
    if (deps.needs(path) === 'title') return makeTitle(path, signal)
    try {
      const result = await deps.read(path)
      if (signal.aborted) return
      const failure = coverFailureOfRead(result)
      if (!result.ok) {
        deps.setState(path, { error: failure ?? 'unreadable' })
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

  async function run(): Promise<void> {
    try {
      for (let path = waiting.shift(); path !== undefined; path = waiting.shift()) {
        const controller = new AbortController()
        running = { path, controller }
        await make(path, controller.signal)
        running = null
      }
    } finally {
      active = false
    }
  }

  return {
    enqueue(path) {
      if (seen.has(path)) return
      seen.add(path)
      waiting.push(path)
      if (!active) {
        active = true
        drained = run()
      }
    },
    cancel() {
      for (const path of waiting) seen.delete(path)
      waiting = []
      if (running !== null) {
        seen.delete(running.path)
        running.controller.abort()
      }
    },
    idle: () => drained
  }
}
