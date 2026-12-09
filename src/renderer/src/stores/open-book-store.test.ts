import { describe, expect, it, vi } from 'vitest'
import type { PdfDocument } from '../pdf'
import { createOpenBookStore } from './open-book-store'

const fakeDoc = (pageCount: number): PdfDocument =>
  ({ pageCount, fingerprint: `fp-${pageCount}`, destroy: vi.fn() }) as unknown as PdfDocument

const info = (name: string, pageCount: number) => ({
  path: `C:\\Books\\${name}`,
  fileName: name,
  pageCount,
  fingerprint: `fp-${name}`,
  fileSize: 1000 + pageCount
})

describe('open-book store', () => {
  it('F001_AC2_setOpenStartsAtPage1', () => {
    const store = createOpenBookStore()
    expect(store.getState().book).toBeNull()
    expect(store.getState().document).toBeNull()
    expect(store.getState().loading).toBeNull()

    const first = fakeDoc(65)
    store.getState().setOpen(info('a.pdf', 65), first)
    expect(store.getState().book).toEqual({ ...info('a.pdf', 65), currentPage: 1 })
    expect(store.getState().document).toBe(first)

    store.getState().setCurrentPage(40)
    expect(store.getState().book?.currentPage).toBe(40) // control: the page really moved

    const second = fakeDoc(106)
    store.getState().setOpen(info('b.pdf', 106), second)
    expect(store.getState().book).toEqual({ ...info('b.pdf', 106), currentPage: 1 })
    expect(store.getState().document).toBe(second)
  })

  it('openBookStore_setCurrentPageValidates', () => {
    const store = createOpenBookStore()

    let noBook: unknown
    try {
      store.getState().setCurrentPage(1)
    } catch (error) {
      noBook = error
    }
    expect(noBook).toBeInstanceOf(Error)
    expect(noBook).not.toBeInstanceOf(RangeError)

    store.getState().setOpen(info('a.pdf', 65), fakeDoc(65))
    for (const page of [0, 66, 1.5, Number.NaN, -3]) {
      expect(() => store.getState().setCurrentPage(page), String(page)).toThrow(RangeError)
      expect(store.getState().book?.currentPage, String(page)).toBe(1)
    }

    store.getState().setCurrentPage(40)
    expect(store.getState().book?.currentPage).toBe(40)
    store.getState().setCurrentPage(65)
    expect(store.getState().book?.currentPage).toBe(65)
  })

  it('openBookStore_setLoading', () => {
    const store = createOpenBookStore()
    store.getState().setLoading({ fileName: 'a.pdf' })
    expect(store.getState().loading).toEqual({ fileName: 'a.pdf' })
    store.getState().setLoading(null)
    expect(store.getState().loading).toBeNull()
  })

  it('F026_AC1_setOpenAtGivenPage', () => {
    const store = createOpenBookStore()
    const doc = fakeDoc(190)

    store.getState().setOpen(info('a.pdf', 190), doc, 120)
    expect(store.getState().book).toEqual({ ...info('a.pdf', 190), currentPage: 120 })
    expect(store.getState().document).toBe(doc)

    // The default is page 1 (F-001).
    store.getState().setOpen(info('b.pdf', 106), fakeDoc(106))
    expect(store.getState().book?.currentPage).toBe(1)
  })

  it('F026_AC1_setOpenRejectsBadPageChangesNothing', () => {
    const store = createOpenBookStore()
    const first = fakeDoc(65)
    store.getState().setOpen(info('a.pdf', 65), first, 7)
    const bookBefore = store.getState().book

    for (const page of [0, 66, 1.5, Number.NaN, -3]) {
      expect(() => store.getState().setOpen(info('b.pdf', 65), fakeDoc(65), page), String(page)).toThrow(
        RangeError
      )
      expect(store.getState().book, String(page)).toBe(bookBefore)
      expect(store.getState().document, String(page)).toBe(first)
    }
  })

  it('F026_AC2_startingFlag', () => {
    expect(createOpenBookStore().getState().starting).toBe(false)
    expect(createOpenBookStore({}).getState().starting).toBe(false)

    const store = createOpenBookStore({ starting: true })
    expect(store.getState().starting).toBe(true)
    store.getState().setStarting(false)
    expect(store.getState().starting).toBe(false)
    store.getState().setStarting(true)
    expect(store.getState().starting).toBe(true)
  })
})

describe('open-book store: metaTitle (F-027)', () => {
  it('F027_AC9_metaTitleDefaultsToNullAndFollowsSetOpen', () => {
    const store = createOpenBookStore()
    expect(store.getState().metaTitle).toBeNull()

    store.getState().setOpen(info('a.pdf', 5), fakeDoc(5), 1, 'key', 'ספר בדיקה')
    expect(store.getState().metaTitle).toBe('ספר בדיקה')
    // a book opened without a title has none (the last book's title is not kept)
    store.getState().setOpen(info('b.pdf', 5), fakeDoc(5))
    expect(store.getState().metaTitle).toBeNull()
    store.getState().setOpen(info('c.pdf', 5), fakeDoc(5), 2, null, 'Third')
    expect(store.getState().metaTitle).toBe('Third')
    expect(store.getState().book?.currentPage).toBe(2)
    // a bad page changes nothing, the title included
    expect(() => store.getState().setOpen(info('d.pdf', 5), fakeDoc(5), 99, null, 'Fourth')).toThrow(RangeError)
    expect(store.getState().metaTitle).toBe('Third')
  })
})
