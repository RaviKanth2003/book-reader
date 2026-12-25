// F-039: the open book's bookmarks. It changes only after main has saved, the newest book wins, and
// presses are chained: each one is decided from the state the save before it left.
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { Bookmark, BookReaderApi } from '../../../shared/ipc'
import { bookmarkTarget, isSpreadBookmarked } from '../lib/bookmarks'

export interface BookmarksState {
  status: 'none' | 'loading' | 'ok'
  readOnly: boolean
  bookmarkPages: readonly number[]
  /** null closes. Newest call wins. */
  show(loaded: { bookKey: string; bookmarks: Bookmark[]; readOnly: boolean } | null): void
  /** Bookmarks the shown spread's first page, or removes every shown page's. */
  toggle(shownPages: readonly number[]): Promise<void>
  remove(page: number): Promise<void>
}

export interface BookmarksStoreDeps {
  setBookmarks: BookReaderApi['setBookmarks']
  warn(message: string): void
  /** Test mode: awaited before adopting a load. */
  delay?(): Promise<void> | null
}

type Change = { pages: readonly number[]; on: boolean }

export function createBookmarksStore(deps: BookmarksStoreDeps): StoreApi<BookmarksState> {
  /** Counts `show` calls: a load or a save of an earlier one changes nothing. */
  let shows = 0
  let bookKey: string | null = null
  let chain: Promise<void> = Promise.resolve()

  return createStore<BookmarksState>()((set, get) => {
    /** `decide` reads the pages when the press's turn comes. */
    const change = (decide: (bookmarked: readonly number[]) => Change): Promise<void> => {
      const { status, readOnly } = get()
      const key = bookKey
      if (status !== 'ok' || readOnly || key === null) return Promise.resolve()
      const mine = shows
      chain = chain.then(async () => {
        if (mine !== shows) return
        const { pages, on } = decide(get().bookmarkPages)
        try {
          const saved = await deps.setBookmarks(key, pages, on)
          if (mine !== shows) return
          set({ bookmarkPages: saved.bookmarks.map((item) => item.page), readOnly: saved.readOnly })
        } catch (error) {
          deps.warn(`[bookmarks] couldn't save: ${error instanceof Error ? error.name : 'unknown'}`)
        }
      })
      return chain
    }

    return {
      status: 'none',
      readOnly: false,
      bookmarkPages: [],
      show: (loaded) => {
        const mine = ++shows
        bookKey = loaded?.bookKey ?? null
        if (loaded === null) {
          set({ status: 'none', readOnly: false, bookmarkPages: [] })
          return
        }
        set({ status: 'loading', readOnly: false, bookmarkPages: [] })
        const adopt = (): void => {
          if (mine !== shows) return
          set({ status: 'ok', readOnly: loaded.readOnly, bookmarkPages: loaded.bookmarks.map((item) => item.page) })
        }
        const wait = deps.delay?.() ?? null
        if (wait === null) adopt()
        else void wait.then(adopt)
      },
      toggle: (shownPages) => {
        const shown = [...shownPages]
        return change((bookmarked) =>
          isSpreadBookmarked(shown, bookmarked)
            ? { pages: shown, on: false }
            : { pages: [bookmarkTarget(shown)], on: true }
        )
      },
      remove: (page) => change(() => ({ pages: [page], on: false }))
    }
  })
}
