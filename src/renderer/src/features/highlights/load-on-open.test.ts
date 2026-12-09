import { describe, expect, it, vi } from 'vitest'
import type { PdfDocument } from '../../pdf'
import { createOpenBookStore } from '../../stores/open-book-store'
import { watchOpenBook } from './load-on-open'

const fakeDoc = (pageCount: number): PdfDocument =>
  ({ pageCount, fingerprint: `fp-${pageCount}`, destroy: vi.fn() }) as unknown as PdfDocument

const info = (name: string, pageCount: number) => ({
  path: `D:\\Books\\${name}`,
  fileName: name,
  pageCount,
  fingerprint: `fp-${name}`,
  fileSize: 1000 + pageCount
})

describe('load highlights on open', () => {
  it('F007_AC1_everyNewDocumentLoadsHighlights', () => {
    const books = createOpenBookStore()
    const load = vi.fn<(book: unknown) => Promise<void>>(() => Promise.resolve())
    watchOpenBook(books, { load })
    expect(load).not.toHaveBeenCalled()

    books.getState().setOpen(info('a.pdf', 65), fakeDoc(65))
    expect(load).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenLastCalledWith({
      path: 'D:\\Books\\a.pdf',
      fileName: 'a.pdf',
      fingerprint: 'fp-a.pdf',
      pageCount: 65,
      fileSize: 1065
    })

    // a page change is not a new document
    books.getState().setCurrentPage(30)
    books.getState().setCurrentPage(31)
    books.getState().setLoading({ fileName: 'x.pdf' })
    expect(load).toHaveBeenCalledTimes(1)

    // every new document loads, whichever route opened it
    books.getState().setOpen(info('b.pdf', 106), fakeDoc(106), 5)
    expect(load).toHaveBeenCalledTimes(2)
    expect(load).toHaveBeenLastCalledWith({
      path: 'D:\\Books\\b.pdf',
      fileName: 'b.pdf',
      fingerprint: 'fp-b.pdf',
      pageCount: 106,
      fileSize: 1106
    })
  })
})
