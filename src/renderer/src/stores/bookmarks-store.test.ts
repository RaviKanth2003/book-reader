// F-039: the renderer's bookmarks store: chained presses, loading, and the newest book winning.
import { describe, expect, it, vi } from 'vitest'
import type { Bookmark, BookmarksResult } from '../../../shared/ipc'
import { createBookmarksStore } from './bookmarks-store'

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const mark = (page: number): Bookmark => ({ page, createdAt: '2026-12-25T10:00:00.000Z' })
const result = (...pages: number[]): BookmarksResult => ({ bookmarks: pages.map(mark), readOnly: false })
const loaded = (bookKey: string, pages: number[] = [], readOnly = false) => ({
  bookKey,
  bookmarks: pages.map(mark),
  readOnly
})
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

interface Call {
  bookKey: string
  pages: number[]
  on: boolean
  resolve(value: BookmarksResult): void
  reject(error: Error): void
}

function make(delay?: () => Promise<void> | null) {
  const calls: Call[] = []
  const warn = vi.fn<(message: string) => void>()
  const store = createBookmarksStore({
    setBookmarks: (bookKey, pages, on) =>
      new Promise<BookmarksResult>((resolve, reject) => {
        calls.push({ bookKey, pages: [...pages], on, resolve, reject })
      }),
    warn,
    ...(delay === undefined ? {} : { delay })
  })
  const sent = (): Array<[string, number[], boolean]> => calls.map((c) => [c.bookKey, c.pages, c.on])
  return { store, calls, sent, warn }
}

describe('F-039 bookmarks store', () => {
  // Catches: both presses reading the state from before the first save (add twice); removing only
  // one page of the spread; an optimistic change before main answers; a failed save breaking the
  // chain; a read-only book that still sends.
  it('F039_AC1_quickTogglesEndEmpty', async () => {
    const w = make()
    w.store.getState().show(loaded(A))
    await tick()
    expect(w.store.getState().status).toBe('ok')

    const first = w.store.getState().toggle([4, 5])
    const second = w.store.getState().toggle([4, 5])
    await tick()
    expect(w.sent()).toEqual([[A, [4], true]])
    expect(w.store.getState().bookmarkPages, 'nothing changes before main answers').toEqual([])
    w.calls[0]!.resolve(result(4))
    await tick()
    expect(w.sent()).toEqual([
      [A, [4], true],
      [A, [4, 5], false]
    ])
    expect(w.store.getState().bookmarkPages).toEqual([4])
    w.calls[1]!.resolve(result())
    await Promise.all([first, second])
    expect(w.store.getState().bookmarkPages).toEqual([])

    // a rejected save: warns, changes nothing, and the next press still goes out
    const failed = w.store.getState().toggle([4, 5])
    await tick()
    w.calls[2]!.reject(new Error('disk'))
    await failed
    expect(w.warn).toHaveBeenCalled()
    expect(w.store.getState().bookmarkPages).toEqual([])
    const again = w.store.getState().toggle([4, 5])
    await tick()
    expect(w.sent()[3]).toEqual([A, [4], true])
    w.calls[3]!.resolve(result(4))
    await again

    // a row's delete
    const removed = w.store.getState().remove(4)
    await tick()
    expect(w.sent()[4]).toEqual([A, [4], false])
    w.calls[4]!.resolve(result())
    await removed
    expect(w.store.getState().bookmarkPages).toEqual([])

    // read-only: shown, never sent
    w.store.getState().show(loaded(B, [2], true))
    await tick()
    expect(w.store.getState()).toMatchObject({ status: 'ok', readOnly: true, bookmarkPages: [2] })
    await w.store.getState().toggle([2])
    await w.store.getState().remove(2)
    expect(w.calls).toHaveLength(5)
  })

  // Catches: a press queued while loading and sent afterwards; a late load or save of the previous
  // book overwriting the new one; a queued press saving the old book's page into the new book.
  it('F039_AC3_loadingAndNewestBook', async () => {
    const releases: Array<() => void> = []
    let delayed = true
    const w = make(() => (delayed ? new Promise<void>((resolve) => releases.push(resolve)) : null))

    w.store.getState().show(loaded(A, [3]))
    expect(w.store.getState()).toMatchObject({ status: 'loading', bookmarkPages: [] })
    await w.store.getState().toggle([1])
    await w.store.getState().remove(3)
    releases[0]!()
    await tick()
    expect(w.store.getState()).toMatchObject({ status: 'ok', bookmarkPages: [3] })
    expect(w.calls, 'nothing was queued while loading').toHaveLength(0)

    // a late load of an older book is ignored
    w.store.getState().show(loaded(A, [3]))
    delayed = false
    w.store.getState().show(loaded(B, [2]))
    releases[1]!()
    await tick()
    expect(w.store.getState()).toMatchObject({ status: 'ok', bookmarkPages: [2] })

    // a late save of an older book is ignored, and its queued press never reaches the new one
    w.store.getState().show(loaded(A))
    await tick()
    const first = w.store.getState().toggle([6])
    const second = w.store.getState().toggle([6])
    await tick()
    w.store.getState().show(loaded(B, [2]))
    await tick()
    w.calls[0]!.resolve(result(6))
    await tick()
    w.calls[1]?.resolve(result())
    await Promise.all([first, second])
    expect(w.sent().filter(([key]) => key === B)).toEqual([])
    expect(w.store.getState().bookmarkPages).toEqual([2])

    // closing the book empties the store
    w.store.getState().show(null)
    expect(w.store.getState()).toMatchObject({ status: 'none', bookmarkPages: [] })
    await w.store.getState().toggle([1])
    expect(w.sent().filter(([, pages]) => pages.includes(1))).toEqual([])
  })
})
