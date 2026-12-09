// F-017: writes the export file atomically: `<path>.tmp` (fsync), then a rename over the target,
// retried like F-000's while Windows holds the file briefly. Never creates folders; a failure
// removes the tmp and throws an ExportWriteError with a reason code the page turns into a sentence.
// The write itself is `writeFileAtomic` (F-031 shares it for the backup file).
import type { ExportReason } from '../../shared/ipc'
import { writeFileAtomic } from '../storage/atomic-write'
import { errorCode, nodeStorageFs, type StorageFs } from '../storage/storage-fs'

/** The longest file name Windows allows (one path component). */
export const MAX_FILE_NAME = 255

export class ExportWriteError extends Error {
  constructor(readonly reason: ExportReason) {
    super(reason)
    this.name = 'ExportWriteError'
  }
}

/** The reason code for a Node file-system error. */
export function reasonOf(error: unknown): ExportReason {
  switch (errorCode(error)) {
    case 'ENOENT':
    case 'ENOTDIR':
    case 'EACCES':
    case 'EISDIR':
      return 'folder-not-writable'
    case 'EBUSY':
    case 'EPERM':
      return 'file-locked'
    case 'ENOSPC':
      return 'disk-full'
    default:
      return 'other'
  }
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

export async function writeExportFile(
  path: string,
  text: string,
  fs: StorageFs = nodeStorageFs,
  sleep: (ms: number) => Promise<void> = defaultSleep
): Promise<void> {
  try {
    await writeFileAtomic(path, text, fs, sleep)
  } catch (error) {
    throw new ExportWriteError(reasonOf(error))
  }
}
