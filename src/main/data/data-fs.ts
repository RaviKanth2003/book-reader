// F-031: the file-system port of backup and restore (F-000's StorageFs plus listing a folder,
// removing an empty one and a file's size), and the freezable fs the four saved-data storages
// write through: after a restore is confirmed, the data is about to be replaced, so later page
// saves are dropped instead of written over what the restore set aside (and written again if the
// confirm fails).
import { readdir, rmdir, stat } from 'node:fs/promises'
import { errorCode, nodeStorageFs, type StorageFs } from '../storage/storage-fs'

export interface DataFs extends StorageFs {
  /** The names directly inside a folder; [] when it doesn't exist. */
  readdir(path: string): Promise<string[]>
  /** Removes an empty folder. */
  rmdir(path: string): Promise<void>
  /** A file's size in bytes; null when it is missing or not a file. */
  size(path: string): Promise<number | null>
}

export const nodeDataFs: DataFs = {
  ...nodeStorageFs,
  async readdir(path) {
    try {
      return await readdir(path)
    } catch (error) {
      const code = errorCode(error)
      if (code === 'ENOENT' || code === 'ENOTDIR') return []
      throw error
    }
  },
  rmdir: (path) => rmdir(path),
  async size(path) {
    try {
      const info = await stat(path)
      return info.isFile() ? info.size : null
    } catch {
      return null
    }
  }
}

/**
 * While frozen: writeFileDurable, rename, copyFile, unlink and mkdir resolve without touching the
 * disk; reads pass through. `thaw` lets writes through again: a confirm whose pending write failed
 * replaces nothing, so later saves must reach the disk (code review F-031 round 1).
 */
export function createFreezableFs(base: StorageFs): {
  fs: StorageFs
  freeze(): void
  thaw(): void
  isFrozen(): boolean
} {
  let frozen = false
  const unlessFrozen =
    <A extends unknown[]>(operation: (...args: A) => Promise<void>) =>
    (...args: A): Promise<void> =>
      frozen ? Promise.resolve() : operation(...args)
  const fs: StorageFs = {
    readFile: (path) => base.readFile(path),
    exists: (path) => base.exists(path),
    writeFileDurable: unlessFrozen((path: string, text: string) => base.writeFileDurable(path, text)),
    rename: unlessFrozen((from: string, to: string) => base.rename(from, to)),
    copyFile: unlessFrozen((from: string, to: string) => base.copyFile(from, to)),
    unlink: unlessFrozen((path: string) => base.unlink(path)),
    mkdir: unlessFrozen((path: string) => base.mkdir(path))
  }
  return {
    fs,
    freeze: () => {
      frozen = true
    },
    thaw: () => {
      frozen = false
    },
    isFrozen: () => frozen
  }
}
