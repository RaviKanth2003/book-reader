import { describe, expect, it, vi } from 'vitest'
import { stored } from '../../../../../test-utils/highlights'
import type { HighlightsLoadResult } from '../../../../shared/ipc'
import { groupHighlights } from '../../lib/highlight-groups'
import type { PdfDocument } from '../../pdf/types'
import { createHighlightsStore, type HighlightsStore, type OpenedBookRef } from '../../stores/highlights-store'
import { createNoticesStore } from '../../stores/notices-store'
import { createOpenBookStore } from '../../stores/open-book-store'
import { createHighlightStepper } from './step-highlight'

const BOOK: OpenedBookRef = {
  path: 'D:\\Books\\effective.pdf',
  fileName: 'effective.pdf',
  fingerprint: 'fp-effective',
  pageCount: 60,
  fileSize: 100
}
const A = stored(1, 5, 'The first on page five.')
const B = stored(2, 5, 'The second on page five.')

async function setup() {
  const api = {
    loadHighlights: vi.fn<(book: unknown) => Promise<HighlightsLoadResult>>().mockResolvedValue({
      bookKey: 'c'.repeat(32),
      status: 'ok',
      highlights: [A, B],
      hiddenCount: 0,
      readOnly: false
    }),
    addHighlight: vi.fn(),
    addHighlightPair: vi.fn(),
    removeHighlight: vi.fn(),
    restoreHighlights: vi.fn(),
    updateHighlight: vi.fn()
  }
  const highlights: HighlightsStore = createHighlightsStore({ api, notices: createNoticesStore(), warn: vi.fn() })
  await highlights.getState().load(BOOK)
  const books = createOpenBookStore()
  books.getState().setOpen({ ...BOOK, pageCount: 60 }, { pageCount: 60 } as unknown as PdfDocument, 5)
  /** What the note editor was doing each time the jump ran. */
  const atJump: Array<{ id: string; editingNoteId: string | null }> = []
  const jump = vi.fn((id: string): void => {
    atJump.push({ id, editingNoteId: highlights.getState().editingNoteId })
    highlights.getState().select(id)
  })
  const toast = vi.fn<(message: string) => void>()
  const step = createHighlightStepper({
    books,
    highlights,
    rows: () => groupHighlights([A, B]),
    shownPages: () => [5],
    jump,
    toast
  })
  return { highlights, jump, toast, step, atJump }
}

describe('stepping through highlights', () => {
  // Catches: a step on the same page that leaves A's note editor open over B (no page change closes
  // it), closing it after the jump, or closing it at an end where nothing moves.
  it('F047_edge_stepClosesTheNoteEditor', async () => {
    const { highlights, jump, toast, step, atJump } = await setup()
    highlights.getState().select(A.id)
    highlights.getState().openNoteEditor(A.id)

    step(1)
    expect(jump).toHaveBeenCalledTimes(1)
    expect(atJump, 'the editor is closed by the time of the jump').toEqual([{ id: B.id, editingNoteId: null }])
    expect(highlights.getState().editingNoteId).toBeNull()
    expect(toast).not.toHaveBeenCalled()

    // At the end nothing moves: the editor and its draft stay.
    highlights.getState().openNoteEditor(B.id)
    step(1)
    expect(toast).toHaveBeenCalledWith('This is the last highlight.')
    expect(jump).toHaveBeenCalledTimes(1)
    expect(highlights.getState().editingNoteId).toBe(B.id)
  })
})
