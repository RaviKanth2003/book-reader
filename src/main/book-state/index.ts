// The app's book-state module (F-012): a third F-000 storage on `<storage dir>\books`, whose
// notices are reworded to name the book, then passed to the app's notice sink.
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { BookIdentity, StorageNotice } from '../../shared/ipc'
import type { BookAccess } from '../book-access'
import type { Log } from '../log'
import type { Session } from '../saved/app-files'
import type { SavedFile } from '../saved/saved-file'
import { createStorage, type Storage } from '../storage/storage'
import type { StorageFs } from '../storage/storage-fs'
import { createBookStates, type BookStates } from './book-state'
import { wrapBookStateNotices } from './book-state-notices'

export type { BookStates } from './book-state'

export function createAppBookStates(deps: {
  dir: string
  notify: (notice: StorageNotice) => void
  access: BookAccess
  session: SavedFile<Session>
  log: Log
  /** F-019: main's record of the books loaded this session. */
  onLoaded?(key: string, book: BookIdentity): void
  /** F-031: the saved-data fs (frozen after a restore is confirmed). */
  fs?: StorageFs
}): { states: BookStates; storage: Storage } {
  const bookNames = new Map<string, string>()
  const storage = createStorage({
    dir: deps.dir,
    notify: wrapBookStateNotices(deps.notify, (key) => bookNames.get(key)),
    ...(deps.fs === undefined ? {} : { fs: deps.fs })
  })
  const states = createBookStates({
    storage,
    access: deps.access,
    session: deps.session,
    log: deps.log,
    bookNames,
    onLoaded: deps.onLoaded,
    storedKeys: async () =>
      (await readdir(deps.dir)).filter((file) => /^[0-9a-f]{32}\.json$/.test(file)).map((file) => file.slice(0, 32)),
    hasFile: async (key) => {
      try {
        await stat(join(deps.dir, `${key}.json`))
        return true
      } catch (error) {
        return (error as NodeJS.ErrnoException).code !== 'ENOENT'
      }
    },
    exists: async (path) => {
      try {
        return (await stat(path)).isFile()
      } catch {
        return false
      }
    }
  })
  // F-030: relocate writes through this same storage (one storage per folder: same queues and state).
  return { states, storage }
}
