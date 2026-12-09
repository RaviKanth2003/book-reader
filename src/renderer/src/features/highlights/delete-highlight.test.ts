import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stored } from '../../../../../test-utils/highlights'
import type { Highlight, HighlightChanges, HighlightsLoadResult, NewHighlight } from '../../../../shared/ipc'
import { createHighlightsStore, type HighlightsStore, type OpenedBookRef } from '../../stores/highlights-store'
import { createNoticesStore } from '../../stores/notices-store'
import { createOpenBookStore } from '../../stores/open-book-store'
import type { PdfDocument } from '../../pdf/types'
import { createHighlightDeleter } from './delete-highlight'

const BOOK: OpenedBookRef = {
  path: 'D:\\Books\\highlight-text.pdf',
  fileName: 'highlight-text.pdf',
  fingerprint: 'fp-highlight-text',
  pageCount: 4,
  fileSize: 2534
}
const KEY = 'b'.repeat(32)
const documentStub = (): PdfDocument => ({ pageCount: 4 }) as unknown as PdfDocument
const BOOK_FOR_STORE = { path: BOOK.path, fileName: BOOK.fileName, pageCount: 4, fingerprint: 'fp', fileSize: 1 }

const H1 = stored(1, 2, 'The quick brown fox jumps over the lazy dog quietly')
const H2 = stored(2, 2, 'Two lines of text make this sentence wrap')

async function setup() {
  const api = {
    loadHighlights: vi.fn<(book: unknown) => Promise<HighlightsLoadResult>>(),
    addHighlight: vi.fn<(key: string, input: NewHighlight) => Promise<Highlight>>(),
    addHighlightPair: vi.fn<(key: string, inputs: readonly [NewHighlight, NewHighlight]) => Promise<Highlight[]>>(),
    removeHighlight: vi
      .fn<(key: string, id: string) => Promise<Highlight[]>>()
      .mockImplementation((_key, id) => Promise.resolve([H1, H2].filter((h) => h.id === id))),
    restoreHighlights: vi
      .fn<(key: string, items: readonly Highlight[]) => Promise<Highlight[]>>()
      .mockImplementation((_key, items) => Promise.resolve([...items])),
    updateHighlight: vi.fn<(key: string, id: string, changes: HighlightChanges) => Promise<Highlight[]>>(),
  }
  api.loadHighlights.mockResolvedValue({ bookKey: KEY, status: 'ok', highlights: [H1, H2], hiddenCount: 0, readOnly: false })
  const notices = createNoticesStore()
  const store: HighlightsStore = createHighlightsStore({ api, notices, warn: vi.fn() })
  await store.getState().load(BOOK)
  const books = createOpenBookStore()
  books.getState().setOpen(BOOK_FOR_STORE, documentStub())
  const deleter = createHighlightDeleter({ store, notices, books })
  const toasts = () => notices.getState().notices
  return { api, store, notices, books, deleter, toasts }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('deleting a highlight', () => {
  it('F008_AC4_undoToastFor10s', async () => {
    const { api, store, deleter, toasts } = await setup()

    // Delete: the toast comes once the removal is saved.
    await deleter.deleteHighlight(H1.id)
    expect(api.removeHighlight).toHaveBeenCalledWith(KEY, H1.id)
    expect(store.getState().highlights.map((h) => h.id)).toEqual([H2.id])
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0]).toMatchObject({ tone: 'info', message: 'Highlight deleted.' })
    expect(toasts()[0].action?.label).toBe('Undo')

    // Undo within 10 s: restore gets the very object that was deleted; the toast closes.
    toasts()[0].action?.run()
    await vi.advanceTimersByTimeAsync(0)
    expect(api.restoreHighlights).toHaveBeenCalledTimes(1)
    expect(api.restoreHighlights.mock.calls[0][0]).toBe(KEY)
    expect(api.restoreHighlights.mock.calls[0][1]).toEqual([H1])
    expect(api.restoreHighlights.mock.calls[0][1][0]).toBe(H1)
    expect(store.getState().highlights.map((h) => h.id).sort()).toEqual([H1.id, H2.id].sort())
    expect(toasts()).toEqual([])

    // A second delete: the toast is there at 9,999 ms and gone at 10,000 ms; then nothing can be undone.
    await deleter.deleteHighlight(H2.id)
    expect(toasts()).toHaveLength(1)
    const undo = toasts()[0].action
    await vi.advanceTimersByTimeAsync(9_999)
    expect(toasts()).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(toasts()).toEqual([])
    undo?.run()
    await vi.advanceTimersByTimeAsync(0)
    expect(api.restoreHighlights).toHaveBeenCalledTimes(1)
    expect(store.getState().highlights.map((h) => h.id)).toEqual([H1.id])
  })

  it('F008_AC4_secondDeleteReplacesToast', async () => {
    const { api, books, deleter, toasts } = await setup()

    await deleter.deleteHighlight(H1.id)
    await vi.advanceTimersByTimeAsync(9_000)
    await deleter.deleteHighlight(H2.id)
    // One toast, the latest; its Undo is for the second highlight.
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0].message).toBe('Highlight deleted.')

    // The first toast's timer must not close the second one early (10 s counted from its own start).
    await vi.advanceTimersByTimeAsync(5_000)
    expect(toasts()).toHaveLength(1)
    toasts()[0].action?.run()
    await vi.advanceTimersByTimeAsync(0)
    expect(api.restoreHighlights).toHaveBeenCalledTimes(1)
    expect(api.restoreHighlights.mock.calls[0][1]).toEqual([H2])

    // A new document in the open-book store closes the toast too.
    await deleter.deleteHighlight(H2.id)
    expect(toasts()).toHaveLength(1)
    books.getState().setOpen({ ...BOOK_FOR_STORE, path: 'D:\\Books\\other.pdf', fileName: 'other.pdf' }, documentStub())
    expect(toasts()).toEqual([])
  })

  it('F008_AC4_failedRemoveShowsNoUndoToast', async () => {
    const { api, store, deleter, toasts } = await setup()
    api.removeHighlight.mockRejectedValueOnce(new Error('could not save'))

    await deleter.deleteHighlight(H1.id).catch(() => undefined)
    await vi.advanceTimersByTimeAsync(0)
    // Nothing was removed, so nothing can be undone: no "Highlight deleted." toast.
    expect(store.getState().highlights.map((h) => h.id)).toEqual([H1.id, H2.id])
    expect(toasts().map((t) => t.message)).not.toContain('Highlight deleted.')
  })
})

describe('deleting a highlight (F-009 backlog)', () => {
  it('F009_backlog_secondDeleteWhileRemovingIsIgnored', async () => {
    const { api, store, deleter, toasts } = await setup()
    let finish!: () => void
    api.removeHighlight.mockImplementation(() => new Promise<Highlight[]>((resolve) => (finish = () => resolve([H1]))))

    const first = deleter.deleteHighlight(H1.id)
    await vi.advanceTimersByTimeAsync(0)
    // The removal is still pending: a second Delete of the same id removes nothing more.
    const second = deleter.deleteHighlight(H1.id)
    await vi.advanceTimersByTimeAsync(0)
    expect(api.removeHighlight).toHaveBeenCalledTimes(1)

    finish()
    await Promise.all([first, second])
    expect(api.removeHighlight).toHaveBeenCalledTimes(1)
    expect(store.getState().highlights.map((h) => h.id)).toEqual([H2.id])
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0].message).toBe('Highlight deleted.')
  })
})
