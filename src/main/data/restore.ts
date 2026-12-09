// F-031: a restore. The confirm writes `restore-pending.json` (the checked backup, the set-aside
// folder's name and the saved files on disk then); the next start applies it in main, before any
// saved file is loaded and before the window exists.
//
//   1 check restore-pending.json ── bad ──► keep it aside as .corrupt-, normal start, toast
//   2 set aside: originals ──move──► before-restore-<stamp>\        ┐ a failure here or in 3:
//   3 write each backup entry (atomic, whole file)                   ┘ rollback (below)
//   4 remove restore-pending.json
//
// Every step skips what is already done, so a crash anywhere is finished by the next start. The
// rollback uses only `originals` and the set-aside folder, and removes restore-pending.json last,
// so a crash during it is finished by the next start too (the restore then goes forward, P5).
// A rollback that itself fails keeps restore-pending.json with `failedStarts` + 1 and tries again
// at the next start; at 3 (or when the count can't be written) it stops (LD1).
//
// Writing whole files here is the spec's one exception to the `patch` rule (decision 5).
import { dirname, join } from 'node:path'
import { withFileRetry, writeFileAtomic } from '../storage/atomic-write'
import { errorCode } from '../storage/storage-fs'
import { formatLocalTimestamp } from '../storage/stored-file'
import type { Log } from '../log'
import { listOriginals } from './backup'
import {
  MAX_BACKUP_BYTES,
  MAX_BACKUP_ENTRIES,
  SET_ASIDE_PATTERN,
  checkBackup,
  diskPath,
  isPlainObject,
  kindOf,
  setAsideName,
  type Backup
} from './backup-rules'
import type { DataFs } from './data-fs'

export const RESTORE_PENDING = 'restore-pending.json'
/** LD1: the failed rollbacks after which a restore stops trying. */
export const MAX_FAILED_STARTS = 3

export interface RestorePending {
  schemaVersion: 1
  fileName: string
  setAside: string
  originals: string[]
  /** LD1: the starts whose rollback failed (missing = 0). */
  failedStarts?: number
  backup: Backup
}

/**
 * The pending file, or null unless: a JSON object, schemaVersion 1, fileName 1–255 characters
 * without `\`, `/` or NUL, setAside matching SET_ASIDE_PATTERN, originals unique allowed names (at
 * most MAX_BACKUP_ENTRIES), failedStarts missing or an integer ≥ 0, and a backup that passes AC-3.
 */
export function checkRestorePending(text: string): RestorePending | null {
  if (text.length > 2 * MAX_BACKUP_BYTES) return null
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (!isPlainObject(value) || value['schemaVersion'] !== 1) return null
  const { fileName, setAside, originals, failedStarts, backup } = value
  if (typeof fileName !== 'string' || fileName.length === 0 || fileName.length > 255 || /[\\/\0]/.test(fileName)) {
    return null
  }
  if (typeof setAside !== 'string' || !SET_ASIDE_PATTERN.test(setAside)) return null
  if (!Array.isArray(originals) || originals.length > MAX_BACKUP_ENTRIES) return null
  const seen = new Set<string>()
  for (const name of originals as unknown[]) {
    if (typeof name !== 'string' || kindOf(name) === null || seen.has(name)) return null
    seen.add(name)
  }
  if (
    failedStarts !== undefined &&
    (typeof failedStarts !== 'number' || !Number.isInteger(failedStarts) || failedStarts < 0)
  ) {
    return null
  }
  const check = checkBackup(backup)
  if (!check.ok) return null
  return {
    schemaVersion: 1,
    fileName,
    setAside,
    originals: [...seen],
    ...(failedStarts === undefined ? {} : { failedStarts }),
    backup: check.backup
  }
}

/** Picks a free set-aside name, lists the originals, writes the pending file (compact JSON). */
export async function writeRestorePending(
  deps: { dir: string; fs: DataFs; now(): Date },
  fileName: string,
  backup: Backup
): Promise<RestorePending> {
  const now = deps.now()
  let setAside = setAsideName(now, 1)
  for (let n = 2; await deps.fs.exists(join(deps.dir, setAside)); n += 1) setAside = setAsideName(now, n)
  const pending: RestorePending = {
    schemaVersion: 1,
    fileName,
    setAside,
    originals: await listOriginals(deps.dir, deps.fs),
    backup
  }
  await deps.fs.mkdir(deps.dir)
  await writeFileAtomic(join(deps.dir, RESTORE_PENDING), JSON.stringify(pending), deps.fs)
  return pending
}

export type RestoreOutcome = 'none' | 'restored' | 'rolled-back' | 'rollback-failed' | 'corrupt'

export interface RestoreDeps {
  dir: string
  fs: DataFs
  now(): Date
  log: Pick<Log, 'info' | 'warn'>
  /** A toast for the page (appNotices.push). */
  notify(message: string): void
  /** Test mode only: the n-th write of step 3 throws (code 'EIO') without touching the disk. */
  failOnWrite?: number
  sleep?(ms: number): Promise<void>
}

/** BOOK_READER_E2E_RESTORE_FAIL as a positive integer, only in test mode; else undefined. */
export function restoreFailWrite(env: NodeJS.ProcessEnv, testMode: boolean): number | undefined {
  if (!testMode) return undefined
  const text = env['BOOK_READER_E2E_RESTORE_FAIL']
  if (text === undefined || !/^[1-9]\d{0,5}$/.test(text)) return undefined
  return Number(text)
}

/** P3: AC-4's `<reason>`, from a file-system error's code. */
export function restoreReason(error: unknown): string {
  switch (errorCode(error)) {
    case 'EBUSY':
    case 'EPERM':
      return 'a file was in use by another program'
    case 'ENOSPC':
      return 'the disk is full'
    default:
      return "a file couldn't be written"
  }
}

/** AC-4: the restore was rolled back (also the confirm's failure on the page side). */
export function restoreFailedMessage(fileName: string, error: unknown): string {
  return `Couldn't restore from "${fileName}": ${restoreReason(error)}. Your data is as it was before.`
}

export function restoreRetryMessage(fileName: string, error: unknown): string {
  return `Couldn't restore from "${fileName}": ${restoreReason(error)}. Book Reader will try again at the next start.`
}

export function restoreStoppedMessage(fileName: string, error: unknown, setAside: string): string {
  return (
    `Couldn't restore from "${fileName}": ${restoreReason(error)}. Book Reader has stopped trying. ` +
    `Some of your earlier data is in the folder "${setAside}".`
  )
}

export const PENDING_UNREADABLE_MESSAGE =
  "A restore that was waiting couldn't be read, so it didn't run. Your data is as it was."

/** The text step 3 writes (and compares with what is in place): F-000's format. */
const entryText = (entry: unknown): string => JSON.stringify(entry, null, 2)

function simulatedWriteFailure(): NodeJS.ErrnoException {
  return Object.assign(new Error('EIO: test hook (BOOK_READER_E2E_RESTORE_FAIL)'), { code: 'EIO' })
}

export async function restoreAtStart(deps: RestoreDeps): Promise<RestoreOutcome> {
  const { dir, fs, log } = deps
  const pendingPath = join(dir, RESTORE_PENDING)
  const retry = <T>(operation: () => Promise<T>): Promise<T> => withFileRetry(operation, deps.sleep)
  const stamp = (): string => formatLocalTimestamp(deps.now())

  try {
    if (!(await fs.exists(pendingPath))) return 'none'
  } catch {
    log.warn('[data] restore: pending unreadable (0 files)')
    return 'none'
  }

  /** Renames the pending file to `restore-pending.<label>-<stamp>.json`; removes it if that fails. */
  async function keepPendingAside(label: 'corrupt' | 'failed'): Promise<void> {
    let target = join(dir, `restore-pending.${label}-${stamp()}.json`)
    for (let n = 2; await fs.exists(target).catch(() => false); n += 1) {
      target = join(dir, `restore-pending.${label}-${stamp()}-${n}.json`)
    }
    try {
      await fs.rename(pendingPath, target)
    } catch {
      await fs.unlink(pendingPath).catch(() => undefined)
    }
  }

  // 1. Check the pending file.
  let pending: RestorePending | null = null
  try {
    const size = await fs.size(pendingPath)
    if (size !== null && size <= 2 * MAX_BACKUP_BYTES) pending = checkRestorePending(await fs.readFile(pendingPath))
  } catch {
    pending = null
  }
  if (pending === null) {
    await keepPendingAside('corrupt')
    log.warn('[data] restore: pending unreadable (0 files)')
    deps.notify(PENDING_UNREADABLE_MESSAGE)
    return 'corrupt'
  }

  const ready: RestorePending = pending
  const { setAside, originals, backup, fileName } = ready
  const asideDir = join(dir, setAside)
  const entryNames = Object.keys(backup.files).sort()
  const count = entryNames.length

  async function ensureFolder(folder: string): Promise<void> {
    if (!(await fs.exists(folder))) await fs.mkdir(folder)
  }

  /** Puts the data from before the restore back after a failure in step 2 or 3. */
  const rollback = async (cause: unknown): Promise<RestoreOutcome> => {
    const originalSet = new Set(originals)
    let notPutBack = 0
    let firstError: unknown = undefined
    const failed = (error: unknown): void => {
      notPutBack += 1
      firstError ??= error
    }
    // Remove each saved file in place that wasn't there before the restore.
    let inPlaceNow: string[] = []
    try {
      inPlaceNow = await listOriginals(dir, fs)
    } catch (error) {
      failed(error)
    }
    for (const name of inPlaceNow) {
      if (originalSet.has(name)) continue
      try {
        await retry(() => fs.unlink(diskPath(dir, name)))
      } catch (error) {
        failed(error)
      }
    }
    // Put each set-aside original back.
    for (const name of originals) {
      const inPlace = diskPath(dir, name)
      const aside = diskPath(asideDir, name)
      try {
        if (!(await fs.exists(aside))) continue
        if (await fs.exists(inPlace)) await retry(() => fs.unlink(inPlace))
        await retry(() => fs.rename(aside, inPlace))
      } catch (error) {
        failed(error)
      }
    }

    if (notPutBack === 0) {
      // The set-aside folder is empty now (only its subfolders): remove them, then it.
      for (const child of await fs.readdir(asideDir).catch((): string[] => [])) {
        await fs.rmdir(join(asideDir, child)).catch(() => undefined)
      }
      await fs.rmdir(asideDir).catch(() => undefined)
      try {
        await retry(() => fs.unlink(pendingPath))
      } catch {
        await keepPendingAside('failed')
      }
      log.warn(`[data] restore: rolled-back (${count} files)`)
      deps.notify(restoreFailedMessage(fileName, cause))
      return 'rolled-back'
    }

    // LD1: the rollback itself failed. Count it in the pending file; stop at 3 or when the count
    // can't be written.
    const failedStarts = (ready.failedStarts ?? 0) + 1
    const counted = await writeFileAtomic(pendingPath, JSON.stringify({ ...ready, failedStarts }), fs, deps.sleep).then(
      () => true,
      () => false
    )
    if (counted && failedStarts < MAX_FAILED_STARTS) {
      log.warn(`[data] restore: rollback failed (${notPutBack} files)`)
      deps.notify(restoreRetryMessage(fileName, firstError))
      return 'rollback-failed'
    }
    await keepPendingAside('failed')
    log.warn(`[data] restore: gave up (${notPutBack} files)`)
    deps.notify(restoreStoppedMessage(fileName, firstError, setAside))
    return 'rollback-failed'
  }

  try {
    // 2. Set aside: each original in place and not yet set aside. (One in place that is already
    // set aside was written by step 3.)
    for (const name of originals) {
      const inPlace = diskPath(dir, name)
      const aside = diskPath(asideDir, name)
      if (!(await fs.exists(inPlace)) || (await fs.exists(aside))) continue
      await ensureFolder(dirname(aside))
      await retry(() => fs.rename(inPlace, aside))
    }
    // 3. Write each entry whose file in place isn't already the same.
    let writes = 0
    for (const name of entryNames) {
      const target = diskPath(dir, name)
      const text = entryText(backup.files[name])
      const current = await fs.readFile(target).catch(() => null)
      if (current === text) continue
      writes += 1
      if (deps.failOnWrite === writes) throw simulatedWriteFailure()
      await ensureFolder(dirname(target))
      await writeFileAtomic(target, text, fs, deps.sleep)
    }
  } catch (error) {
    return rollback(error)
  }

  // 4. Done.
  try {
    await retry(() => fs.unlink(pendingPath))
  } catch {
    // The data is restored; a pending file left behind would run it again over newer changes.
    await keepPendingAside('failed')
  }
  log.info(`[data] restore: restored (${count} files)`)
  return 'restored'
}
