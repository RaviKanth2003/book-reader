// The open book's highlights (F-007): what main loaded for it, changed only after main has saved.
// A vanilla store, so code outside React (the open watcher, the test hook) uses it directly; F-008
// adds the selection state, F-010 reads it.
//
//   book opens ─► load(): status 'loading' ─► main's result ─► 'ok' or 'changed' (+ one toast)
//                         (a newer open drops an older result: newest wins, F-001 AC-6)
//   add / remove / restore / update ─► main ─► resolved: the store changes · rejected: it doesn't
//   F-029: a cross-page highlight is two items (a linked pair): addPair adds both; remove, restore
//   and update take and give every item main changed (one or two)
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { BookReaderApi, Highlight, HighlightChanges, HighlightRect, NewHighlight } from '../../../shared/ipc'
import type { Box } from '../lib/link-geometry'
import { changedHighlightsMessage, highlightLimitMessage } from '../lib/highlight-messages'
import type { NoticesStore } from './notices-store'

/** The most highlights main keeps for one book (v0.2 saved-data contract). */
export const MAX_HIGHLIGHTS_PER_BOOK = 5000

export type HighlightsStatus = 'none' | 'loading' | 'ok' | 'changed'

/** What the store needs of an opened book: its identity and its file name (for toasts). */
export interface OpenedBookRef {
  path: string
  fileName: string
  fingerprint: string
  pageCount: number
  fileSize: number
}

/** F-008: one page's part of a text selection: its line rects (PDF user space) and its text. */
export interface TextSelectionPart {
  page: number
  rects: HighlightRect[]
  text: string
}

/**
 * F-008: what the "Highlight" action would highlight. `text`: the reader's text selection, one part
 * per page; `area`: a box in CSS px relative to the page box (F-009 sets it).
 */
export type HighlightSelection =
  | { kind: 'text'; pages: TextSelectionPart[] }
  | { kind: 'area'; page: number; box: Box }

export interface HighlightsState {
  book: { path: string; bookKey: string } | null
  status: HighlightsStatus
  /** Valid highlights only, in main's order (F-010 sorts for display). */
  highlights: Highlight[]
  /** On 'changed': how many old highlights are hidden. */
  hiddenCount: number
  /** A newer version saved the file: highlights are shown, changes are refused. */
  readOnly: boolean
  /** F-008: the selection the "Highlight" action works on; never set together with `selectedId`. */
  selection: HighlightSelection | null
  /** F-008: the highlight the reader clicked (outline, "Delete highlight"). */
  selectedId: string | null
  /** F-008: sets the selection and clears `selectedId`. */
  setSelection(selection: HighlightSelection | null): void
  /** F-008: selects a highlight and clears the selection. */
  select(id: string | null): void
  /** F-008: clears both the selection and `selectedId`. */
  clearSelection(): void
  /** F-016: the highlight whose note editor is open. */
  editingNoteId: string | null
  openNoteEditor(id: string): void
  closeNoteEditor(): void
  /** Never rejects: a failed load logs one line and leaves the status 'none'. Clears the selection. */
  load(book: OpenedBookRef): Promise<void>
  /** Each rejects (after its toast or log line) when main refuses or can't save. */
  add(input: NewHighlight): Promise<Highlight>
  /** F-029: a text highlight across pages n and n+1, both parts in one call; resolves with both. */
  addPair(inputs: readonly [NewHighlight, NewHighlight]): Promise<Highlight[]>
  /** Resolves with every item main removed (one, or both parts of a linked pair). */
  remove(id: string): Promise<Highlight[]>
  /** Puts back what `remove` returned (Undo), all or none. */
  restore(items: readonly Highlight[]): Promise<Highlight[]>
  /**
   * F-016: recolors and/or notes a highlight; the store changes only after main resolved. `bookKey`:
   * the note editor's own book (it may outlive the open book); the store changes only if that book
   * is still the open one.
   */
  update(id: string, changes: HighlightChanges, bookKey?: string): Promise<Highlight[]>
}

export type HighlightsStore = StoreApi<HighlightsState>

export interface HighlightsStoreDeps {
  api: Pick<
    BookReaderApi,
    'loadHighlights' | 'addHighlight' | 'addHighlightPair' | 'removeHighlight' | 'restoreHighlights' | 'updateHighlight'
  >
  notices: NoticesStore
  /** Gets the error's name only; never highlight text or a path (D10). */
  warn(message: string): void
  /** Awaited when a load result arrives, before it is used (test mode: setHighlightsLoadDelay). */
  beforeLoadResult?: () => Promise<void>
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

/** No book's highlights: before the first load, while loading, after a failed load. */
const empty = (): Pick<HighlightsState, 'book' | 'highlights' | 'hiddenCount' | 'readOnly'> => ({
  book: null,
  highlights: [],
  hiddenCount: 0,
  readOnly: false
})

export function createHighlightsStore(deps: HighlightsStoreDeps): HighlightsStore {
  const { api, notices, warn } = deps
  /** Each load takes a new token; a result whose token is stale is dropped. */
  let loadToken = 0
  /** The file name of the book whose highlights are (being) loaded, for the limit toast. */
  let fileName = ''

  return createStore<HighlightsState>()((set, get) => {
    /** The loaded book's key, or an Error (no book loaded, or still loading). */
    const currentKey = (op: string): string => {
      const { book } = get()
      if (book === null) {
        warn(`[highlights] couldn't ${op}: no book's highlights are loaded`)
        throw new Error(`No book's highlights are loaded.`)
      }
      return book.bookKey
    }
    /** The limit toast and an Error when `count` more items would pass the most highlights (main isn't asked). */
    const checkLimit = (count: number): void => {
      if (get().highlights.length + count > MAX_HIGHLIGHTS_PER_BOOK) {
        notices.getState().push('error', highlightLimitMessage(fileName))
        throw new Error('The book already has the most highlights Book Reader keeps.')
      }
    }
    /** Main's answer, or one warn line (the error's name) and the same rejection. */
    const ask = async <T>(op: string, call: () => Promise<T>): Promise<T> => {
      try {
        return await call()
      } catch (error) {
        warn(`[highlights] couldn't ${op}: ${errorName(error)}`)
        throw error
      }
    }
    const stillOpen = (key: string): boolean => get().book?.bookKey === key
    /** New items from main; the first highlight on a changed book starts its fresh list (main kept the old aside). */
    const appendAdded = (added: readonly Highlight[]): void => {
      if (get().status === 'changed') set({ status: 'ok', hiddenCount: 0, highlights: [...added] })
      else set({ highlights: [...get().highlights, ...added] })
    }

    return {
      ...empty(),
      status: 'none',
      selection: null,
      selectedId: null,
      editingNoteId: null,

      setSelection: (selection) => set({ selection, selectedId: null }),
      select: (id) => set({ selectedId: id, selection: null }),
      clearSelection: () => set({ selection: null, selectedId: null }),
      openNoteEditor: (id) => set({ editingNoteId: id }),
      closeNoteEditor: () => set({ editingNoteId: null }),

      async load(book) {
        loadToken += 1
        const token = loadToken
        fileName = book.fileName
        set({ ...empty(), status: 'loading', selection: null, selectedId: null, editingNoteId: null })

        const { path, fingerprint, pageCount, fileSize } = book
        let outcome: { ok: true; result: Awaited<ReturnType<typeof api.loadHighlights>> } | { ok: false; error: unknown }
        try {
          outcome = { ok: true, result: await api.loadHighlights({ path, fingerprint, pageCount, fileSize }) }
        } catch (error) {
          outcome = { ok: false, error }
        }
        await deps.beforeLoadResult?.()
        if (token !== loadToken) return

        if (!outcome.ok) {
          // Learner decision 3: one line, the error's name only; no highlights for this book.
          warn(`[highlights] couldn't load the highlights: ${errorName(outcome.error)}`)
          set({ ...empty(), status: 'none' })
          return
        }
        const { result } = outcome
        set({
          book: { path, bookKey: result.bookKey },
          status: result.status,
          highlights: result.highlights,
          hiddenCount: result.hiddenCount,
          readOnly: result.readOnly
        })
        if (result.status === 'changed') {
          notices.getState().push('storage', changedHighlightsMessage(book.fileName, result.hiddenCount))
        }
      },

      async add(input) {
        const key = currentKey('add a highlight')
        checkLimit(1)
        const added = await ask('add a highlight', () => api.addHighlight(key, input))
        if (stillOpen(key)) appendAdded([added])
        return added
      },

      async addPair(inputs) {
        const key = currentKey('add a highlight')
        checkLimit(inputs.length)
        const added = await ask('add a highlight', () => api.addHighlightPair(key, inputs))
        if (stillOpen(key)) appendAdded(added)
        return added
      },

      async remove(id) {
        const key = currentKey('remove a highlight')
        const removed = await ask('remove a highlight', () => api.removeHighlight(key, id))
        if (stillOpen(key)) {
          const gone = new Set([id, ...removed.map((item) => item.id)])
          const { selectedId, editingNoteId } = get()
          set({
            highlights: get().highlights.filter((highlight) => !gone.has(highlight.id)),
            // F-008: a deleted highlight can't stay selected.
            selectedId: selectedId !== null && gone.has(selectedId) ? null : selectedId,
            // F-016: a deleted highlight's note editor doesn't come back with an Undo.
            editingNoteId: editingNoteId !== null && gone.has(editingNoteId) ? null : editingNoteId
          })
        }
        return removed
      },

      async restore(items) {
        const key = currentKey('restore a highlight')
        checkLimit(items.length)
        const restored = await ask('restore a highlight', () => api.restoreHighlights(key, items))
        if (stillOpen(key)) {
          const back = new Set(restored.map((item) => item.id))
          set({ highlights: [...get().highlights.filter((h) => !back.has(h.id)), ...restored] })
        }
        return restored
      },

      async update(id, changes, bookKey) {
        const key = bookKey ?? currentKey('update a highlight')
        // A load that started meanwhile replaced the list (even for the same book): leave it alone.
        const token = loadToken
        const updated = await ask('update a highlight', () => api.updateHighlight(key, id, changes))
        if (token === loadToken && stillOpen(key)) {
          const byId = new Map(updated.map((item) => [item.id, item]))
          set({ highlights: get().highlights.map((h) => byId.get(h.id) ?? h) })
        }
        return updated
      }
    }
  })
}
