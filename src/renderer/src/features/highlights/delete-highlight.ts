// F-008: deleting a highlight, with the "Highlight deleted." toast and its Undo (learner decision
// 2026-11-21). F-009 and F-010 use the same function.
//
//   deleteHighlight(id) ─► store.remove (saved) ─► toast "Highlight deleted." [Undo], 10 s
//        Undo ─► store.restore(the items remove returned) ─► toast closed
//   F-029: a linked pair is removed and restored whole (main decides; one toast, one Undo)
//   one toast at a time: another delete replaces it; a new book closes it; after 10 s it is gone
//   and its Undo does nothing.
import { partsOf } from '../../../../shared/highlight-pairs'
import type { HighlightsStore } from '../../stores/highlights-store'
import type { NoticesStore } from '../../stores/notices-store'
import type { OpenBookStore } from '../../stores/open-book-store'
import type { Highlight } from '../../../../shared/ipc'

export const DELETED_MESSAGE = 'Highlight deleted.'
export const UNDO_LABEL = 'Undo'
/** How long the Undo toast stays. */
export const UNDO_TIMEOUT_MS = 10_000

export interface HighlightDeleter {
  /** Rejects (after the store's toast or log line) when the removal can't be saved; then no Undo toast. */
  deleteHighlight(id: string): Promise<void>
  /** Stops watching the open-book store. */
  dispose(): void
}

export function createHighlightDeleter(deps: {
  store: HighlightsStore
  notices: NoticesStore
  books: OpenBookStore
}): HighlightDeleter {
  const { store, notices, books } = deps
  /** The Undo toast now shown, if any. */
  let current: number | null = null
  /** Ids whose removal is still being saved: a second Delete of the same id does nothing. */
  const removing = new Set<string>()

  const closeToast = (): void => {
    if (current === null) return
    notices.getState().dismiss(current)
    current = null
  }
  const isShown = (id: number): boolean => notices.getState().notices.some((notice) => notice.id === id)

  // Another book opens: the toast belongs to the previous one.
  const unsubscribe = books.subscribe((state, previous) => {
    if (state.document !== previous.document) closeToast()
  })

  return {
    async deleteHighlight(id) {
      const { highlights } = store.getState()
      const highlight = highlights.find((h) => h.id === id)
      if (highlight === undefined || removing.has(id)) return
      // Every part of the highlight: a Delete on the other half while this one is saving does nothing.
      const ids = partsOf(highlight, highlights).map((part) => part.id)
      for (const part of ids) removing.add(part)
      let removed: Highlight[]
      try {
        removed = await store.getState().remove(id)
      } finally {
        for (const part of ids) removing.delete(part)
      }
      // Nothing was removed (a changed book): nothing to undo.
      if (removed.length === 0) return
      closeToast()
      let noticeId = 0
      noticeId = notices.getState().push('info', DELETED_MESSAGE, {
        timeoutMs: UNDO_TIMEOUT_MS,
        action: {
          label: UNDO_LABEL,
          run: () => {
            // Gone (timed out, replaced, another book): nothing can be undone any more.
            if (current !== noticeId || !isShown(noticeId)) return
            closeToast()
            // A failed restore explains itself (the store's toast); the highlight stays deleted.
            store.getState().restore(removed).catch(() => undefined)
          }
        }
      })
      current = noticeId
    },
    dispose() {
      unsubscribe()
    }
  }
}
