import { describe, expect, it, vi } from 'vitest'
import type { PdfDocument } from '../../pdf'
import { createOpenBookStore } from '../../stores/open-book-store'
import { createZoomStore } from '../../stores/zoom-store'
import type { DefaultZoom } from '../../../../shared/zoom'
import { startZoomReset } from './reset-on-open'

const fakeDoc = (pageCount: number): PdfDocument =>
  ({ pageCount, fingerprint: `fp-${pageCount}`, destroy: vi.fn() }) as unknown as PdfDocument

const info = (name: string, pageCount: number) => ({
  path: `C:\\Books\\${name}`,
  fileName: name,
  pageCount,
  fingerprint: `fp-${name}`,
  fileSize: 1000 + pageCount
})

function setup(initial: DefaultZoom = 'fit-width') {
  const books = createOpenBookStore()
  const zoom = createZoomStore()
  const state = { defaultZoom: initial }
  startZoomReset(books, zoom, () => state.defaultZoom)
  return { books, zoom, state }
}

describe('zoom reset on open (F-006)', () => {
  it('F006_AC6_resetOnOpenUsesDefaultZoom', () => {
    const { books, zoom, state } = setup('fit-width')
    // Nothing opened yet: the store starts in fit spread.
    expect(zoom.getState().zoom).toEqual({ mode: 'fit-spread' })

    // A new document → the default from the getter, even after the reader zoomed to 150 %.
    zoom.getState().setZoom({ mode: 'percent', percent: 150 })
    books.getState().setOpen(info('a.pdf', 10), fakeDoc(10))
    expect(zoom.getState().zoom).toEqual({ mode: 'fit-width' })

    // The same document, another page: no reset.
    zoom.getState().setZoom({ mode: 'percent', percent: 150 })
    books.getState().setCurrentPage(5)
    expect(zoom.getState().zoom).toEqual({ mode: 'percent', percent: 150 })

    // Another book → the default again (this is "open another book" of the spec).
    books.getState().setOpen(info('b.pdf', 20), fakeDoc(20))
    expect(zoom.getState().zoom).toEqual({ mode: 'fit-width' })

    // The getter is read when the book opens, so a changed setting counts for the next book.
    state.defaultZoom = 'fit-spread'
    zoom.getState().setZoom({ mode: 'percent', percent: 200 })
    books.getState().setOpen(info('c.pdf', 30), fakeDoc(30))
    expect(zoom.getState().zoom).toEqual({ mode: 'fit-spread' })
  })

  it('F006_AC6_resetHappensInsideTheStoreUpdate', () => {
    // A listener added after startZoomReset runs after it (zustand notifies in order). When it
    // runs, the zoom must already be reset: React's first render of the spread sees the reset.
    const { books, zoom } = setup('fit-width')
    zoom.getState().setZoom({ mode: 'percent', percent: 150 })
    const seen: Array<{ mode: string; document: boolean }> = []
    books.subscribe((state) => {
      seen.push({ mode: zoom.getState().zoom.mode, document: state.document !== null })
    })
    books.getState().setOpen(info('a.pdf', 10), fakeDoc(10))
    expect(seen).toEqual([{ mode: 'fit-width', document: true }])
    // Synchronous: right after setOpen returns, with no await.
    expect(zoom.getState().zoom).toEqual({ mode: 'fit-width' })
  })
})
