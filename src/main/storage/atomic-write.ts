// A whole-file atomic write outside F-000's storage: `<path>.tmp` (fsync), then a rename over the
// target, retried like F-000's while Windows holds the file briefly. Never creates folders. On any
// failure the tmp is removed and the raw file-system error is thrown (callers map its code).
// Used by F-017's export file and F-031's backup, restore-pending.json and restore-at-start writes.
import { RENAME_RETRY_DELAYS_MS } from './storage'
import { errorCode, nodeStorageFs, type StorageFs } from './storage-fs'

const RETRYABLE = new Set(['EPERM', 'EBUSY'])

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

/** Runs `operation`, again after each RENAME_RETRY_DELAYS_MS delay while it fails with EPERM or EBUSY. */
export async function withFileRetry<T>(
  operation: () => Promise<T>,
  sleep: (ms: number) => Promise<void> = defaultSleep
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation()
    } catch (error) {
      const code = errorCode(error)
      const delay = RENAME_RETRY_DELAYS_MS[attempt]
      if (code === undefined || !RETRYABLE.has(code) || delay === undefined) throw error
      await sleep(delay)
    }
  }
}

export async function writeFileAtomic(
  path: string,
  text: string,
  fs: StorageFs = nodeStorageFs,
  sleep: (ms: number) => Promise<void> = defaultSleep
): Promise<void> {
  const tmp = `${path}.tmp`
  try {
    await fs.writeFileDurable(tmp, text)
    await withFileRetry(() => fs.rename(tmp, path), sleep)
  } catch (error) {
    await fs.unlink(tmp).catch(() => undefined)
    throw error
  }
}
