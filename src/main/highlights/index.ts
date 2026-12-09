// The app's highlights module (F-007): a second F-000 storage on `<storage dir>\highlights`, whose
// notices are reworded to name the book, then passed to the app's notice sink.
import type { BookIdentity, StorageNotice } from '../../shared/ipc'
import type { BookAccess } from '../book-access'
import type { Log } from '../log'
import { createStorage, type Storage } from '../storage/storage'
import type { StorageFs } from '../storage/storage-fs'
import { wrapHighlightNotices } from './highlight-notices'
import { createHighlights, type Highlights } from './highlights'

export type { Highlights } from './highlights'

export function createAppHighlights(deps: {
  dir: string
  notify: (notice: StorageNotice) => void
  access: BookAccess
  log: Log
  /** F-019: main's record of the books loaded this session. */
  onLoaded?(key: string, book: BookIdentity): void
  /** F-031: the saved-data fs (frozen after a restore is confirmed). */
  fs?: StorageFs
}): { highlights: Highlights; storage: Storage } {
  const bookNames = new Map<string, string>()
  const storage = createStorage({
    dir: deps.dir,
    notify: wrapHighlightNotices(deps.notify, (key) => bookNames.get(key)),
    ...(deps.fs === undefined ? {} : { fs: deps.fs })
  })
  const highlights = createHighlights({ storage, access: deps.access, log: deps.log, bookNames, onLoaded: deps.onLoaded })
  // F-030: relocate writes through this same storage (one storage per folder: same queues and state).
  return { highlights, storage }
}
