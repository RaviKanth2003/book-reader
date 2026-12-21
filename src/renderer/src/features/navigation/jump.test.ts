// F-037: the jump module with fake stores (no DOM, no PDF.js). The contract these tests fix for
// the builder (the plan left the return shape of createJump open):
//   createJump({ books, modal, library, warn }) returns
//     { jumpToPage(page, source): boolean, goBack(): boolean, setShownSpreads(spreads): void,
//       resetJumps(): void, startJump(): void, store }
//   where store is a zustand vanilla store whose state holds { stack: number[] }.
//   `setShownSpreads` gives it ALL the book's spreads; the shown one is the spread that holds the
//   open book's current page.
import { describe, expect, it, vi } from 'vitest'
import type { PdfDocument } from '../../pdf/types'
import { computeSpreads } from '../../lib/spreads'
import { createLibraryStore } from '../../stores/library-store'
import { createModalStore } from '../../stores/modal-store'
import { createOpenBookStore } from '../../stores/open-book-store'
import { createJump } from './jump'

const portrait = (count: number) => Array.from({ length: count }, () => ({ width: 432, height: 648 }))
const documentStub = (): PdfDocument => ({ pageCount: 100 }) as unknown as PdfDocument
const bookOf = (pageCount: number, name = 'book.pdf') => ({
  path: `D:\\Books\\${name}`,
  fileName: name,
  fingerprint: `fp-${name}`,
  pageCount,
  fileSize: 100
})

function setup(pageCount = 100, mode: 'single' | 'spread' = 'single', page = 1) {
  const books = createOpenBookStore()
  books.getState().setOpen(bookOf(pageCount), documentStub(), page)
  const warn = vi.fn<(message: string) => void>()
  const jump = createJump({ books, modal: createModalStore(), library: createLibraryStore(), warn })
  jump.setShownSpreads(computeSpreads(portrait(pageCount), 'ltr', mode))
  const stack = (): number[] => [...jump.store.getState().stack]
  const current = (): number | undefined => books.getState().book?.currentPage
  return { books, jump, warn, stack, current }
}

describe('jump module', () => {
  // wrong implementation caught: no cap / a cap that keeps the OLDEST 50 / a Back that records
  // itself / a Back that keeps the entry it used / a crash or silent page for a vanished page
  it('F037_AC6_capKeepsFiftyAndClampsBadPage', () => {
    const { jump, stack, current, warn } = setup(100)

    // 60 jumps: 1 -> 2 -> ... -> 61; the 50 most recent origins (11..60) are kept
    for (let n = 1; n <= 60; n++) expect(jump.jumpToPage(n + 1, 'goto'), `jump ${n}`).toBe(true)
    expect(current()).toBe(61)
    expect(stack()).toEqual(Array.from({ length: 50 }, (_, i) => i + 11))

    // 50 Backs walk the whole trail (60, 59, ... 11) and empty the history; Back never records
    for (let n = 60; n >= 11; n--) {
      expect(jump.goBack(), `back to ${n}`).toBe(true)
      expect(current()).toBe(n)
      expect(stack()).toEqual(Array.from({ length: n - 11 }, (_, i) => i + 11))
    }
    expect(stack()).toEqual([])
    expect(jump.goBack()).toBe(false) // nothing left: nothing changes
    expect(current()).toBe(11)
    expect(warn).not.toHaveBeenCalled()

    // a page that no longer exists (never for an unchanged book, but guarded): clamp, log, no crash
    const bad = setup(30)
    expect(bad.jump.jumpToPage(25, 'link')).toBe(true) // origin 1
    expect(bad.jump.jumpToPage(2, 'link')).toBe(true) // origin 25
    expect(bad.stack()).toEqual([1, 25])
    // the book shrinks under the history (its document is the same object, so nothing resets)
    const book = bad.books.getState().book!
    bad.books.setState({ book: { ...book, pageCount: 10, currentPage: 3 } })
    bad.jump.setShownSpreads(computeSpreads(portrait(10), 'ltr', 'single'))
    expect(() => bad.jump.goBack()).not.toThrow()
    expect(bad.current()).toBe(10) // clamped to the last page
    expect(bad.warn).toHaveBeenCalledTimes(1)
    expect(bad.warn).toHaveBeenCalledWith('[jump] origin clamped') // exactly this line: no page, title or label (D10)
    expect(bad.stack()).toEqual([1]) // the entry used is gone
  })

  // wrong implementation caught (rules a pure test can't see): a jump with no book that throws or
  // records, a history that survives another book or a closed one, one that is cleared by turning
  // pages (a reset on every store change), or a jump to the shown spread that records
  it('F037_AC5_resetOnBookChangeAndNoBookNoJump', () => {
    // no book: nothing recorded, nothing thrown, false
    const none = createOpenBookStore()
    const idle = createJump({ books: none, modal: createModalStore(), library: createLibraryStore(), warn: vi.fn() })
    expect(() => idle.jumpToPage(3, 'link')).not.toThrow()
    expect(idle.jumpToPage(3, 'link')).toBe(false)
    expect(idle.store.getState().stack).toEqual([])
    expect(idle.goBack()).toBe(false)

    const { books, jump, stack, current } = setup(8, 'spread', 2)
    jump.startJump()
    expect(jump.jumpToPage(6, 'search')).toBe(true)
    expect(stack()).toEqual([2])
    // a jump to the shown spread records nothing (page 7 is in [6, 7]) but still moves the page
    expect(jump.jumpToPage(7, 'goto')).toBe(false)
    expect(current()).toBe(7)
    expect(stack()).toEqual([2])
    // turning pages (not a jump) leaves the history alone, and so does the same document
    books.getState().setCurrentPage(8)
    books.getState().setCurrentPage(4)
    expect(stack()).toEqual([2])

    // another book: cleared
    books.getState().setOpen(bookOf(8, 'other.pdf'), documentStub(), 1)
    expect(stack()).toEqual([])

    // closed book: cleared too
    books.getState().setOpen(bookOf(8, 'third.pdf'), documentStub(), 2)
    jump.setShownSpreads(computeSpreads(portrait(8), 'ltr', 'spread'))
    expect(jump.jumpToPage(6, 'link')).toBe(true)
    expect(stack()).toEqual([2])
    books.getState().close()
    expect(stack()).toEqual([])
    expect(jump.goBack()).toBe(false)
  })
})
