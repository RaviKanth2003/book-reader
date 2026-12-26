// Wires the Notebook's reader (F-050) to the real file system and the app's storages.
import { readdir, stat } from 'node:fs/promises'
import type { BookStates } from '../book-state'
import type { Highlights } from '../highlights'
import type { Log } from '../log'
import type { Storage } from '../storage/storage'
import { createNotebook, type Notebook } from './notebook'

export type { Notebook } from './notebook'

export function createAppNotebook(deps: {
  highlightsDir: string
  highlightsStorage: Pick<Storage, 'peek'>
  booksStorage: Pick<Storage, 'peek'>
  titlesStorage: Pick<Storage, 'peek'>
  highlights: Pick<Highlights, 'snapshot'>
  bookStates: Pick<BookStates, 'offsetOf'>
  isKnownPath(path: string): boolean
  keyOf(path: string): string
  /** F-051: the Notebook's part of the Library's allow-list. */
  offerPaths(paths: string[]): void
  log: Log
}): Notebook {
  return createNotebook({
    fs: {
      readdir: (dir) => readdir(dir),
      stat: async (path) => {
        const info = await stat(path)
        return { size: info.size, mtimeMs: info.mtimeMs }
      }
    },
    dir: deps.highlightsDir,
    peek: (name, version) => deps.highlightsStorage.peek(name, version),
    peekBook: (name, version) => deps.booksStorage.peek(name, version),
    peekTitles: () => deps.titlesStorage.peek('titles', 1),
    loaded: {
      snapshot: (key) => deps.highlights.snapshot(key),
      offsetOf: (key) => deps.bookStates.offsetOf(key)
    },
    exists: async (path) => (await stat(path)).isFile(),
    isKnownPath: deps.isKnownPath,
    keyOf: deps.keyOf,
    offerPaths: deps.offerPaths,
    log: deps.log
  })
}
