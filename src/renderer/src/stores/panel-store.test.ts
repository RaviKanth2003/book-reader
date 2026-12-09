import { describe, expect, it } from 'vitest'
import type { PdfDocument } from '../pdf/types'
import { createOpenBookStore } from './open-book-store'
import { createPanelStore } from './panel-store'

const documentStub = (): PdfDocument => ({ pageCount: 10 }) as unknown as PdfDocument
const BOOK = { path: 'D:\\Books\\one.pdf', fileName: 'one.pdf', pageCount: 10, fingerprint: 'fp-1', fileSize: 1 }
const OTHER = { path: 'D:\\Books\\two.pdf', fileName: 'two.pdf', pageCount: 20, fingerprint: 'fp-2', fileSize: 2 }

describe('panel store', () => {
  // F-013 changed F-010's `open: boolean` into `sidePanel`; this keeps F-010's rules for 'highlights'.
  it('F010_AC4_panelClosedWithNoBook', () => {
    const books = createOpenBookStore()
    const panel = createPanelStore(books)

    // Starts closed; with no book a toggle does nothing.
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().toggle('highlights')
    expect(panel.getState().sidePanel).toBe('none')

    // With a book, toggle opens and closes.
    books.getState().setOpen(BOOK, documentStub())
    panel.getState().toggle('highlights')
    expect(panel.getState().sidePanel).toBe('highlights')
    panel.getState().toggle('highlights')
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().setSidePanel('highlights')
    expect(panel.getState().sidePanel).toBe('highlights')
    panel.getState().setSidePanel('none')
    expect(panel.getState().sidePanel).toBe('none')

    // Opening another book while the panel is open keeps it open.
    panel.getState().toggle('highlights')
    books.getState().setOpen(OTHER, documentStub())
    expect(panel.getState().sidePanel).toBe('highlights')
    // A page change keeps it open too.
    books.getState().setCurrentPage(5)
    expect(panel.getState().sidePanel).toBe('highlights')

    // Closing the book (no book any more) resets it; it stays closed for a toggle with no book.
    books.setState({ book: null, document: null })
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().toggle('highlights')
    expect(panel.getState().sidePanel).toBe('none')

    // A book opened afterwards starts with the panel closed.
    books.getState().setOpen(BOOK, documentStub())
    expect(panel.getState().sidePanel).toBe('none')
  })

  it('F013_AC1_sidePanelSwitchOneAtATime', () => {
    const books = createOpenBookStore()
    const panel = createPanelStore(books)

    // Starts 'none'; with no book neither toggle nor set opens anything.
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().toggle('contents')
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().toggle('highlights')
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().setSidePanel('contents')
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().setSidePanel('highlights')
    expect(panel.getState().sidePanel).toBe('none')

    books.getState().setOpen(BOOK, documentStub())

    // One panel at a time: the other one switches, the same one again closes.
    panel.getState().toggle('highlights')
    expect(panel.getState().sidePanel).toBe('highlights')
    panel.getState().toggle('contents')
    expect(panel.getState().sidePanel).toBe('contents')
    panel.getState().toggle('highlights')
    expect(panel.getState().sidePanel).toBe('highlights')
    panel.getState().toggle('highlights')
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().toggle('contents')
    expect(panel.getState().sidePanel).toBe('contents')
    panel.getState().toggle('contents')
    expect(panel.getState().sidePanel).toBe('none')

    // setSidePanel names the panel; 'none' always works.
    panel.getState().setSidePanel('contents')
    expect(panel.getState().sidePanel).toBe('contents')
    panel.getState().setSidePanel('highlights')
    expect(panel.getState().sidePanel).toBe('highlights')
    panel.getState().setSidePanel('none')
    expect(panel.getState().sidePanel).toBe('none')

    // Another book opening keeps the open panel; a page change too.
    panel.getState().toggle('contents')
    books.getState().setOpen(OTHER, documentStub())
    expect(panel.getState().sidePanel).toBe('contents')
    books.getState().setCurrentPage(5)
    expect(panel.getState().sidePanel).toBe('contents')

    // Closing the book resets it to 'none', and a book opened afterwards starts with none.
    books.setState({ book: null, document: null })
    expect(panel.getState().sidePanel).toBe('none')
    panel.getState().setSidePanel('none')
    expect(panel.getState().sidePanel).toBe('none')
    books.getState().setOpen(BOOK, documentStub())
    expect(panel.getState().sidePanel).toBe('none')
  })
})
