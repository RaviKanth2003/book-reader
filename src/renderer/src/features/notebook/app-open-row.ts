// F-051: the app's row opener: the Library's way into a book, then F-010's jump.
import { isSameBookPath } from '../../lib/book-file'
import { highlightsStore } from '../highlights'
import { libraryStore } from '../library'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { rowsOf } from '../highlights/highlight-rows'
import { highlightJumper } from '../highlights-panel'
import { bookOpener } from '../open-book'
import { createRowOpener } from './open-row'

/** Resolves once no highlights are loading; true when the loaded ones are `path`'s. */
function highlightsReady(path: string): Promise<boolean> {
  return new Promise((resolve) => {
    let stop: (() => void) | null = null
    const check = (): boolean => {
      const { status, book } = highlightsStore.getState()
      if (status === 'loading') return false
      stop?.()
      resolve(book !== null && isSameBookPath(path, book.path))
      return true
    }
    if (!check()) stop = highlightsStore.subscribe(() => void check())
  })
}

/** A toast about a row fades after this long. */
const TOAST_MS = 8_000

export const rowOpener = createRowOpener({
  openBookPath: () => openBookStore.getState().book?.path ?? null,
  allow: (path) => window.bookReader.libraryOpen(path),
  open: (path) => bookOpener.open(path),
  highlightsReady,
  has: (id) => rowsOf(highlightsStore.getState().highlights).byId.has(id),
  jump: (id) => highlightJumper.jump(id),
  hideLibrary: () => {
    if (libraryStore.getState().shown) libraryStore.getState().hide()
  },
  toast: (message) => {
    noticesStore.getState().push('info', message, { timeoutMs: TOAST_MS })
  }
})
