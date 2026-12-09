import { constants } from 'node:fs'
import { copyFile, mkdir, open, readFile, rename, stat, unlink } from 'node:fs/promises'

/**
 * The small file-system port storage uses. A plain object, so tests build fakes with
 * `{ ...nodeStorageFs, rename: … }` and simulate crashes, locked files or a full disk.
 */
export interface StorageFs {
  /** UTF-8; rejects with code 'ENOENT' if the file is missing. */
  readFile(path: string): Promise<string>
  /** Writes the whole file and flushes it to disk (fsync) before resolving. */
  writeFileDurable(path: string, text: string): Promise<void>
  rename(from: string, to: string): Promise<void>
  /**
   * Copies to a new file and flushes the copy to disk (fsync) before resolving. Rejects with
   * code 'EEXIST' if `to` already exists: an existing file is never replaced.
   */
  copyFile(from: string, to: string): Promise<void>
  exists(path: string): Promise<boolean>
  unlink(path: string): Promise<void>
  /** Creates the folder and any missing parents. */
  mkdir(path: string): Promise<void>
}

export const nodeStorageFs: StorageFs = {
  readFile: (path) => readFile(path, 'utf8'),
  async writeFileDurable(path, text) {
    const handle = await open(path, 'w')
    try {
      await handle.writeFile(text, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
  },
  rename: (from, to) => rename(from, to),
  async copyFile(from, to) {
    await copyFile(from, to, constants.COPYFILE_EXCL)
    try {
      // 'r+', not 'r': on Windows the flush (FlushFileBuffers) needs write access.
      const handle = await open(to, 'r+')
      try {
        await handle.sync()
      } finally {
        await handle.close()
      }
    } catch (error) {
      // The copy is ours (exclusive create) but may not be on disk: don't leave it looking valid.
      await unlink(to).catch(() => undefined)
      throw error
    }
  },
  async exists(path) {
    try {
      await stat(path)
      return true
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return false
      throw error
    }
  },
  unlink: (path) => unlink(path),
  async mkdir(path) {
    await mkdir(path, { recursive: true })
  }
}

/** The `code` of a Node file-system error, if it has one. */
export function errorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown }
    return typeof code === 'string' ? code : undefined
  }
  return undefined
}
