import { describe, expect, it } from 'vitest'
import type { BookTitle, LibraryScan, RecentBook } from '../../../shared/ipc'
import { shelfKey } from '../lib/shelf-rows'
import { createLibraryStore } from './library-store'

const scan = (names: string[]): LibraryScan => ({
  folders: [{ path: 'D:\\Books', status: 'ok' }],
  books: names.map((name) => ({
    path: `D:\\Books\\${name}.pdf`,
    fileName: `${name}.pdf`,
    cover: 'missing' as const,
    title: { state: 'unread' } as const
  })),
  truncated: false
})

describe('library store', () => {
  it('F011_AC3_libraryShownWithNoBookAndToggledOverABook', () => {
    const store = createLibraryStore()
    // with no book open the library is shown, and nothing is scanned yet
    expect(store.getState()).toMatchObject({ shown: true, scan: null, scanning: false, covers: {} })

    store.getState().hide()
    expect(store.getState().shown).toBe(false)
    store.getState().hide()
    expect(store.getState().shown).toBe(false)
    store.getState().show()
    expect(store.getState().shown).toBe(true)
    store.getState().show()
    expect(store.getState().shown).toBe(true)
  })

  it('F011_AC3_setScanKeepsTheResultAndResetsCovers', () => {
    const store = createLibraryStore()
    const first = scan(['a', 'b'])
    store.getState().setScan(first)
    expect(store.getState().scan).toEqual(first)

    store.getState().setCover('D:\\Books\\a.pdf', 'loading')
    store.getState().setCover('D:\\Books\\b.pdf', { error: 'damaged' })
    store.getState().setCover('D:\\Books\\a.pdf', 'shown')
    expect(store.getState().covers).toEqual({
      'D:\\Books\\a.pdf': 'shown',
      'D:\\Books\\b.pdf': { error: 'damaged' }
    })

    // a new scan resets the covers: error covers are tried again per scan
    const second = scan(['a', 'b', 'c'])
    store.getState().setScan(second)
    expect(store.getState().scan).toEqual(second)
    expect(store.getState().covers).toEqual({})
  })

  it('F011_AC3_scanningFlagAndShownAreIndependent', () => {
    const store = createLibraryStore()
    store.getState().setScanning(true)
    expect(store.getState().scanning).toBe(true)
    store.getState().hide()
    expect(store.getState().scanning).toBe(true)
    store.getState().setScan(scan(['a']))
    // the scan result doesn't end the scanning flag by itself, nor change what is shown
    expect(store.getState().shown).toBe(false)
    store.getState().setScanning(false)
    expect(store.getState().scanning).toBe(false)
  })

  it('F011_AC3_eachStoreIsItsOwn', () => {
    const one = createLibraryStore()
    const two = createLibraryStore()
    one.getState().hide()
    one.getState().setScan(scan(['a']))
    expect(two.getState().shown).toBe(true)
    expect(two.getState().scan).toBeNull()
  })
})

describe('library store: Recent (F-012)', () => {
  const recentBook = (name: string, page: number): RecentBook => ({
    path: `D:\\Books\\${name}.pdf`,
    fileName: `${name}.pdf`,
    page,
    pageCount: 100,
    exists: true
  })

  it('F012_AC2_setScanFillsRecentSetRecentKeepsScan', () => {
    const store = createLibraryStore()
    expect(store.getState().recent).toEqual([])

    const recent = [recentBook('a', 5), recentBook('b', 1)]
    store.getState().setScan({ ...scan(['a', 'b']), recent })
    expect(store.getState().recent).toEqual(recent)

    // a scan without `recent` means none
    store.getState().setScan(scan(['a']))
    expect(store.getState().recent).toEqual([])

    // setRecent changes the list only: the scan and the covers are the same objects
    store.getState().setScan({ ...scan(['a', 'b']), recent })
    store.getState().setCover('D:\\Books\\a.pdf', 'shown')
    const before = store.getState()
    const next = [recentBook('b', 1)]
    store.getState().setRecent(next)
    expect(store.getState().recent).toEqual(next)
    expect(store.getState().scan).toBe(before.scan)
    expect(store.getState().covers).toBe(before.covers)
    store.getState().setRecent([])
    expect(store.getState().recent).toEqual([])
    expect(store.getState().scan?.books).toHaveLength(2)
  })
})

describe('library store: titles (F-027)', () => {
  const A = 'D:\\Books\\a.pdf'
  const B = 'D:\\Books\\b.pdf'
  const recentBook = (path: string, title?: BookTitle): RecentBook => ({
    path,
    fileName: path.split('\\').pop() ?? '',
    page: 3,
    pageCount: 9,
    exists: true,
    ...(title === undefined ? {} : { title })
  })

  it('F027_AC1_storeKeepsTitles', () => {
    const store = createLibraryStore()
    expect(store.getState().titles).toEqual({})

    // setTitle shows a read title ("read, none" is a title state too)
    store.getState().setScan(scan(['a', 'b']))
    store.getState().setTitle(A, 'Title of A')
    store.getState().setTitle(B, null)
    expect(store.getState().titles).toEqual({
      [A]: { state: 'read', title: 'Title of A' },
      [B]: { state: 'read', title: null }
    })
    // a later title for the same path replaces it
    store.getState().setTitle(A, 'Other')
    expect(store.getState().titles[A]).toEqual({ state: 'read', title: 'Other' })

    // setScan clears the titles read in the session: the scan carries main's cache
    store.getState().setScan(scan(['a', 'b', 'c']))
    expect(store.getState().titles).toEqual({})
  })

  it('F027_AC1_setRecentKeepsEachPathsTitle', () => {
    const store = createLibraryStore()
    const read: BookTitle = { state: 'read', title: 'Kept title' }
    store.getState().setScan({ ...scan(['a', 'b']), recent: [recentBook(A, read), recentBook(B)] })
    // "Remove from recent" returns the list without titles: the title of each path stays
    store.getState().setRecent([recentBook(A), recentBook(B)])
    expect(store.getState().recent.find((r) => r.path === A)?.title).toEqual(read)
    // a title that comes with the new entry wins
    const newer: BookTitle = { state: 'read', title: 'Newer' }
    store.getState().setRecent([recentBook(A, newer)])
    expect(store.getState().recent[0]?.title).toEqual(newer)
    // a path never seen before stays without a title
    store.getState().setRecent([recentBook('D:\\Books\\new.pdf')])
    expect(store.getState().recent[0]?.title).toBeUndefined()
  })

  // Catches: a Library that reopens on the Notebook, and a showNotebook that doesn't show it.
  it('F061_AC5_tabResetsOnShowAndHide', () => {
    const store = createLibraryStore()
    expect(store.getState().tab).toBe('books')

    store.getState().hide()
    store.getState().showNotebook()
    expect(store.getState()).toMatchObject({ shown: true, tab: 'notebook' })
    store.getState().hide()
    expect(store.getState()).toMatchObject({ shown: false, tab: 'books' })

    store.getState().setTab('notebook')
    expect(store.getState().tab).toBe('notebook')
    store.getState().show()
    expect(store.getState()).toMatchObject({ shown: true, tab: 'books' })
    store.getState().setTab('notebook')
    store.getState().setTab('books')
    expect(store.getState().tab).toBe('books')
  })
})

describe('library store: shelves (F-057)', () => {
  const J = { id: '00000000-0000-4000-8000-000000000001', name: 'Java' }
  const R = { id: '00000000-0000-4000-8000-000000000002', name: 'Reference' }
  const A = 'D:\\Books\\a.pdf'
  const withShelves = (shelfIds: string[], shelves = [J, R]): LibraryScan => {
    const base = scan(['a'])
    return { ...base, books: base.books.map((b) => ({ ...b, shelfIds })), shelves } as LibraryScan
  }
  interface Shelving {
    shelves: unknown[]
    bookShelves: Record<string, string[]>
    selected: { path: string; place: string } | null
    select(selection: { path: string; place: string }): void
    setShelves(shelves: unknown[]): void
    setBookShelves(path: string, shelfIds: string[]): void
  }
  const state = (store: ReturnType<typeof createLibraryStore>): Shelving => store.getState() as unknown as Shelving

  // Catches: the ring lost or left on a copy that is gone, a slow scan showing the state from before
  // a change (the book jumps back), the change held over a scan that started after it.
  it('F057_AC3_selectionAndLateScan', () => {
    const store = createLibraryStore()
    const ids = (): string[] | undefined => state(store).bookShelves[shelfKey(A)]
    store.getState().setScan(withShelves([J.id, R.id]))
    expect(state(store).shelves).toEqual([J, R])
    expect(ids()).toEqual([J.id, R.id])

    // the ring stays on the clicked copy while the book stands there
    state(store).select({ path: A, place: `shelf ${R.id}` })
    state(store).setBookShelves(A, [R.id])
    expect(state(store).selected).toEqual({ path: A, place: `shelf ${R.id}` })
    // it falls back to the first place the book still stands: a shelf of mine, then its folder
    state(store).setBookShelves(A, [J.id])
    expect(state(store).selected).toEqual({ path: A, place: `shelf ${J.id}` })
    state(store).setBookShelves(A, [])
    expect(state(store).selected).toEqual({ path: A, place: 'folder' })
    // Recent stands first
    store.getState().setRecent([{ path: A, fileName: 'a.pdf', exists: true }])
    state(store).select({ path: A, place: `shelf ${J.id}` })
    state(store).setBookShelves(A, [])
    expect(state(store).selected).toEqual({ path: A, place: 'recent' })

    // answered while a scan runs: it wins over that scan's older result
    store.getState().setScan(withShelves([J.id], [J]))
    store.getState().setScanning(true)
    state(store).setShelves([J, R])
    state(store).setBookShelves(A, [R.id])
    store.getState().setScan(withShelves([J.id], [J]))
    store.getState().setScanning(false)
    expect(state(store).shelves).toEqual([J, R])
    expect(ids()).toEqual([R.id])
    // a scan that starts afterwards is the truth again
    store.getState().setScanning(true)
    store.getState().setScan(withShelves([J.id], [J]))
    store.getState().setScanning(false)
    expect(state(store).shelves).toEqual([J])
    expect(ids()).toEqual([J.id])
  })
})
