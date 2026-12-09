// F-016: the note editor's draft, without any DOM. The text box feeds it with `setText`; it saves
// 1 s after the last keystroke and when it closes.
//
//   setText ─► timer (reset on every key) ─► save { note: text | null } to the book the editor
//                                            was opened for
//   close() ─► saves now (and retries a failed save), waits for a save in flight
//
// One save is in flight at a time and the newest text wins: a keystroke during a save is sent
// after it. A text equal to the last saved one sends nothing. A rejected save keeps the text and
// sets `notSaved`; the next keystroke (or close) tries again.
import type { HighlightChanges } from '../../../../shared/ipc'

export const NOTE_SAVE_DELAY_MS = 1000

export interface NoteDraftDeps {
  bookKey: string
  id: string
  /** The note as saved when the editor opened. */
  initial: string | null
  save(bookKey: string, id: string, changes: HighlightChanges): Promise<unknown>
  /** Optional: a synchronous save for `flushSync` (the page is unloading); true when main took it. */
  saveSync?(bookKey: string, id: string, changes: HighlightChanges): boolean
  setTimer(fn: () => void, ms: number): unknown
  clearTimer(handle: unknown): void
  onChange(state: { text: string; notSaved: boolean }): void
}

export interface NoteDraft {
  setText(text: string): void
  /** Saves what is not saved yet, then resolves; rejects (keeping the text) when that save fails. */
  close(): Promise<void>
  /** The page is unloading: sends what is not saved yet now, synchronously (no waiting, no retry). */
  flushSync(): void
  readonly text: string
  readonly notSaved: boolean
}

export function createNoteDraft(deps: NoteDraftDeps): NoteDraft {
  let text = deps.initial ?? ''
  /** The text the file holds ('' = no note). */
  let saved = text
  let notSaved = false
  /** The text whose save was rejected last, so a timer doesn't retry the same text by itself. */
  let failedText: string | null = null
  let timer: unknown = null
  let running: Promise<void> | null = null

  const emit = (): void => deps.onChange({ text, notSaved })

  const send = (): Promise<void> => {
    const sending = text
    const call = deps.save(deps.bookKey, deps.id, { note: sending === '' ? null : sending })
    running = call.then(
      () => {
        saved = sending
        notSaved = false
        failedText = null
      },
      () => {
        notSaved = true
        failedText = sending
      }
    )
    const done = running
    return done.then(() => {
      if (running === done) running = null
      emit()
    })
  }

  /** Saves until nothing differs from the file. `force`: also retries a text that failed. */
  async function flush(force: boolean): Promise<void> {
    let retry = force
    for (;;) {
      while (running !== null) await running
      const differs = text !== saved
      if (!differs && !(retry && notSaved)) {
        if (!differs && notSaved) {
          notSaved = false
          emit()
        }
        return
      }
      if (!retry && failedText === text) return
      retry = false
      await send()
      if (notSaved) return
    }
  }

  return {
    setText(next) {
      text = next
      if (timer !== null) deps.clearTimer(timer)
      timer = deps.setTimer(() => {
        timer = null
        void flush(false)
      }, NOTE_SAVE_DELAY_MS)
      emit()
    },
    flushSync() {
      if (timer !== null) {
        deps.clearTimer(timer)
        timer = null
      }
      if (text === saved || deps.saveSync === undefined) return
      try {
        // A save in flight for an older text reached main first; main orders this one after it.
        if (deps.saveSync(deps.bookKey, deps.id, { note: text === '' ? null : text })) saved = text
      } catch {
        // the page is going away: nothing more can be done
      }
    },
    async close() {
      if (timer !== null) {
        deps.clearTimer(timer)
        timer = null
      }
      await flush(true)
      if (notSaved) throw new Error('The note was not saved.')
    },
    get text() {
      return text
    },
    get notSaved() {
      return notSaved
    }
  }
}
