import { describe, expect, it, vi } from 'vitest'
import { stored } from '../../../../../test-utils/highlights'
import type { Highlight, HighlightChanges, HighlightsLoadResult, NewHighlight } from '../../../../shared/ipc'
import type { PdfDocument } from '../../pdf/types'
import { createHighlightsStore, type HighlightsStore, type OpenedBookRef } from '../../stores/highlights-store'
import { createNoticesStore } from '../../stores/notices-store'
import { createOpenBookStore } from '../../stores/open-book-store'
import { createHighlightJumper } from './jump-to-highlight'

const BOOK: OpenedBookRef = {
  path: 'D:\\Books\\effective.pdf',
  fileName: 'effective.pdf',
  fingerprint: 'fp-effective',
  pageCount: 60,
  fileSize: 100
}
const KEY = 'c'.repeat(32)
const documentStub = (): PdfDocument => ({ pageCount: 60 }) as unknown as PdfDocument
const H5 = stored(1, 5, 'On page five.')
const H30 = stored(2, 30, 'On page thirty.')

async function setup(readOnly = false) {
  const api = {
    loadHighlights: vi.fn<(book: unknown) => Promise<HighlightsLoadResult>>().mockResolvedValue({
      bookKey: KEY,
      status: 'ok',
      highlights: [H5, H30],
      hiddenCount: 0,
      readOnly
    }),
    addHighlight: vi.fn<(key: string, input: NewHighlight) => Promise<Highlight>>(),
    addHighlightPair: vi.fn<(key: string, inputs: readonly [NewHighlight, NewHighlight]) => Promise<Highlight[]>>(),
    removeHighlight: vi.fn<(key: string, id: string) => Promise<Highlight[]>>(),
    restoreHighlights: vi.fn<(key: string, items: readonly Highlight[]) => Promise<Highlight[]>>(),
    updateHighlight: vi.fn<(key: string, id: string, changes: HighlightChanges) => Promise<Highlight[]>>(),
  }
  const highlights: HighlightsStore = createHighlightsStore({ api, notices: createNoticesStore(), warn: vi.fn() })
  await highlights.getState().load(BOOK)
  const books = createOpenBookStore()
  books.getState().setOpen({ ...BOOK, pageCount: 60 }, documentStub(), 2)
  // F-008's watch: any page change deselects the highlight (app-highlights.ts startSelectionWatch).
  books.subscribe((state, previous) => {
    if (state.book?.currentPage !== previous.book?.currentPage) highlights.getState().clearSelection()
  })
  const seenAtReveal: Array<{ page: number | undefined; selectedId: string | null }> = []
  const reveal = vi.fn((h: Highlight) => {
    seenAtReveal.push({ page: books.getState().book?.currentPage, selectedId: highlights.getState().selectedId })
    void h
  })
  const hideLibrary = vi.fn()
  // F-037: the jump goes through the one shared jump function (here a fake that moves the page)
  const jump = vi.fn((page: number): void => books.getState().setCurrentPage(page))
  const jumper = createHighlightJumper({ books, highlights, reveal, hideLibrary, jump })
  return { books, highlights, reveal, hideLibrary, jump, jumper, seenAtReveal }
}

describe('jumping to a highlight', () => {
  it('F010_AC2_jumpSetsPageThenSelects', async () => {
    const { books, highlights, reveal, hideLibrary, jump, jumper, seenAtReveal } = await setup()

    // A highlight on another page: the page changes first, then the selection survives (F-008's
    // watch cleared the old selection on the page change; the jump selects after it).
    jumper.jump(H30.id)
    expect(jump).toHaveBeenCalledTimes(1) // F-037 AC-1: one call to the shared jump per click
    expect(jump).toHaveBeenCalledWith(30)
    expect(books.getState().book?.currentPage).toBe(30)
    expect(highlights.getState().selectedId).toBe(H30.id)
    expect(highlights.getState().selection).toBeNull()
    expect(hideLibrary).toHaveBeenCalledTimes(1)
    expect(reveal).toHaveBeenCalledTimes(1)
    expect(reveal).toHaveBeenCalledWith(expect.objectContaining({ id: H30.id, page: 30 }))
    // The reveal runs after the page change and the selection.
    expect(seenAtReveal).toEqual([{ page: 30, selectedId: H30.id }])

    // A highlight on the page already shown: the page stays, the highlight is selected.
    books.getState().setCurrentPage(5)
    highlights.getState().clearSelection()
    jumper.jump(H5.id)
    expect(books.getState().book?.currentPage).toBe(5)
    expect(highlights.getState().selectedId).toBe(H5.id)
    expect(reveal).toHaveBeenCalledTimes(2)

    // An unknown id does nothing at all.
    jumper.jump('00000000-0000-4000-8000-0000000000ff')
    expect(books.getState().book?.currentPage).toBe(5)
    expect(highlights.getState().selectedId).toBe(H5.id)
    expect(reveal).toHaveBeenCalledTimes(2)
    expect(hideLibrary).toHaveBeenCalledTimes(2)
  })

  it('F010_AC2_jumpWithNoBookDoesNothing', async () => {
    const { books, highlights, reveal, hideLibrary, jumper } = await setup()
    books.setState({ book: null, document: null })
    jumper.jump(H30.id)
    expect(highlights.getState().selectedId).toBeNull()
    expect(reveal).not.toHaveBeenCalled()
    expect(hideLibrary).not.toHaveBeenCalled()
  })

  it('F010_AC3_jumpOnReadOnlyStillSelects', async () => {
    const { books, highlights, reveal, jumper } = await setup(true)
    expect(highlights.getState().readOnly).toBe(true)
    jumper.jump(H30.id)
    expect(books.getState().book?.currentPage).toBe(30)
    expect(highlights.getState().selectedId).toBe(H30.id)
    expect(reveal).toHaveBeenCalledTimes(1)
  })
})
