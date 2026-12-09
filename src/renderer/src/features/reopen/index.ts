// F-026 wired to the preload API, the app's stores, the open flow, setTimeout and the log.
import { warn } from '../../app-log'
import { openBookStore } from '../../stores/open-book-store'
import { startLastBookSaver, type LastBookSaver } from './last-book-saver'
import { startReopen } from './start-reopen'

/**
 * Call once per page, before anything can open a book: starts the saver, flushes a pending page
 * save when the page unloads (the window closing) through the synchronous saved:patch-sync, so
 * main has applied it before the window can close (plan risk R1), then reopens the last book once
 * session.json's view has arrived.
 */
export function startLastBook(): LastBookSaver {
  const saver = startLastBookSaver({
    books: openBookStore,
    patchSession: (changes) => window.bookReader.patchSaved('session', changes),
    patchSessionSync: (changes) => window.bookReader.patchSavedSync('session', changes),
    setTimer: (callback, ms) => {
      const timer = window.setTimeout(callback, ms)
      return () => window.clearTimeout(timer)
    },
    warn
  })
  window.addEventListener('beforeunload', () => saver.flush())
  void startReopen({
    getSession: () => window.bookReader.getSaved('session'),
    books: openBookStore,
    warn
  })
  return saver
}
