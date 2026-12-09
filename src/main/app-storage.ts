import type { AppNotice, StorageNotice } from '../shared/ipc'
import { IpcChannel } from '../shared/ipc'
import { appStorageDir } from './app-paths'
import { createFreezableFs } from './data/data-fs'
import { createOutbox, type Outbox } from './ipc/outbox'
import { getLog } from './log'
import { createNoticeSink } from './storage/notices'
import { createStorage, type Storage } from './storage/storage'
import { nodeStorageFs } from './storage/storage-fs'

export { storageDir } from './app-paths'

/** Storage notices wait here until the page subscribes (F-001 shows them). */
export const storageNotices: Outbox<StorageNotice> = createOutbox<StorageNotice>(
  IpcChannel.storageNotice
)

/** App notices (F-023: "the window was reloaded") wait here until the new page subscribes. */
export const appNotices: Outbox<AppNotice> = createOutbox<AppNotice>(IpcChannel.appNotice)

/**
 * Every storage notice goes through here: one `[storage] <kind>: <message>` log line (warn, not
 * error: a notice is a recovered situation), then the renderer's outbox. The test hook's
 * pushStorageNotice uses it too, so a pushed notice is logged like a real one.
 */
export const storageNoticeSink: (notice: StorageNotice) => void = createNoticeSink({
  outbox: storageNotices,
  log: (line) => getLog().warn(line)
})

/**
 * F-031: the file system of the four saved-data storages (settings and session, highlights, books,
 * titles). A confirmed restore freezes it: the data is about to be replaced, so later saves are
 * dropped instead of written.
 */
export const savedDataFs = createFreezableFs(nodeStorageFs)

let appStorage: Storage | undefined

/** The app's one storage instance, created on first use (after `app` is ready). */
export function getAppStorage(): Storage {
  appStorage ??= createStorage({ dir: appStorageDir(), notify: storageNoticeSink, fs: savedDataFs.fs })
  return appStorage
}
