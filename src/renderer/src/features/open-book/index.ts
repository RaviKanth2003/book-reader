// The app's open flow, wired to the preload API, PDF.js and the app's stores.
import { warn } from '../../app-log'
import { directionForBook } from '../../lib/direction'
import { loadDocument, readTitle } from '../../pdf'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { readingDirectionStore } from '../../stores/reading-direction-store'
import { bookmarksStore } from '../bookmarks'
import { settingsStore } from '../themes'
import { createBookOpener, type BookOpener } from './book-opener'

export const bookOpener: BookOpener = createBookOpener({
  readBook: (path) => window.bookReader.readBook(path),
  openBookDialog: () => window.bookReader.openBookDialog(),
  loadBookState: (book) => window.bookReader.loadBookState(book),
  loadDocument,
  readTitle,
  saveBookTitle: (path, title) => window.bookReader.saveBookTitle(path, title),
  books: openBookStore,
  notices: noticesStore,
  showBookmarks: (loaded) =>
    bookmarksStore.getState().show(loaded === null ? null : { ...loaded, bookmarks: loaded.bookmarks ?? [] }),
  setTimer: (callback, ms) => {
    const timer = window.setTimeout(callback, ms)
    return () => window.clearTimeout(timer)
  },
  // F-022: the book's own hint, else settings.json's defaultDirection.
  // F-021: the reader's saved choice for this book comes first.
  applyDirection: (hint, saved = null, bookKey = null) =>
    readingDirectionStore
      .getState()
      .setBook(directionForBook(saved, hint, settingsStore.getState().settings.defaultDirection), bookKey),
  warn
})
