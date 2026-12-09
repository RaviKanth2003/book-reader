// F-031: the three `data:*` channels. None takes an argument: every path comes from main's own
// dialogs, and main keeps the one checked backup between the pick and the confirm.
//
//   data:backup          flush ─► collect ─► limits (too-big: nothing written) ─► save dialog ─► atomic write
//   data:restore-pick    open dialog ─► size (over 25 MB: refused unread) ─► read ─► AC-3 checks ─► keep it
//   data:restore-cancel  forget the checked backup (Cancel, Escape)
//   data:restore-confirm take the checked backup ─► flush ─► freeze saves ─► restore-pending.json ─► restart
//
// A refusal (another sender, an argument, a confirm with nothing checked) throws and logs one line
// with the channel and the reason. No log line holds a path, a file name or any content (D10).
import { ipcMain, type BrowserWindow, type OpenDialogOptions, type SaveDialogOptions } from 'electron'
import { basename, dirname, join } from 'node:path'
import {
  IpcChannel,
  type DataBackupReply,
  type DataRestorePickResult,
  type ExportReason
} from '../../shared/ipc'
import { reasonOf } from '../export/write-export-file'
import type { Log } from '../log'
import { writeFileAtomic } from '../storage/atomic-write'
import { collectBackup } from '../data/backup'
import { MAX_BACKUP_BYTES, MAX_BACKUP_ENTRIES, backupFileName, checkBackupText, type Backup } from '../data/backup-rules'
import type { DataFs } from '../data/data-fs'
import { writeRestorePending } from '../data/restore'

export interface DataIpcDeps {
  /** The storage folder (`%APPDATA%\BookReader`). */
  dir: string
  /** Not the frozen fs: the pending file is written after saves are frozen. */
  fs: DataFs
  log: Pick<Log, 'info' | 'warn'>
  now(): Date
  appVersion: string
  /** The user's Documents folder, the first dialog's folder. */
  documentsPath: string
  showSaveDialog(win: BrowserWindow, options: SaveDialogOptions): Promise<{ canceled: boolean; filePath?: string }>
  showOpenDialog(win: BrowserWindow, options: OpenDialogOptions): Promise<{ canceled: boolean; filePaths: string[] }>
  /** Every saved file's pending saves on disk (F-026's quit flush); never rejects. */
  flushAll(): Promise<void>
  /** From now on page saves are dropped (the data is about to be replaced). */
  freezeSaves(): void
  /** Page saves are written again (a confirm that failed replaces nothing). */
  thawSaves(): void
  /** Normal: release D11's lock, relaunch, quit. Test mode: quit. */
  restart(): void
}

const BACKUP_FILTERS = [{ name: 'Book Reader backup', extensions: ['json'] }]

class RefusedError extends Error {
  constructor(channel: string, reason: string) {
    super(`${channel}: refused (${reason})`)
    this.name = 'RefusedError'
  }
}

/** Registers the handlers for `win`'s page only. Returns the function that removes them. */
export function registerDataIpc(win: BrowserWindow, deps: DataIpcDeps): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  /** The one backup that passed the checks, waiting for the confirm. */
  let checked: { fileName: string; backup: Backup } | null = null
  /** A backup or pick is running: a second one answers `canceled`. */
  let busy = false
  /** The folder of the last backup saved or picked; in memory only. */
  let lastFolder: string | null = null

  const refuse = (channel: string, reason: string): never => {
    deps.log.warn(`[data] refused: ${channel} (${reason})`)
    throw new RefusedError(channel, reason)
  }
  const accept = (channel: string, sender: unknown, args: unknown[]): void => {
    if (!fromPage(sender)) refuse(channel, 'sender')
    if (args.length > 0) refuse(channel, 'argument')
  }

  async function backup(): Promise<DataBackupReply> {
    await deps.flushAll()
    const collected = await collectBackup({ dir: deps.dir, fs: deps.fs, now: deps.now, appVersion: deps.appVersion })
    const entries = Object.keys(collected.backup.files).length
    const text = JSON.stringify(collected.backup, null, 2)
    // Decision 9 (c): never write a backup that "Restore…" would refuse.
    if (entries > MAX_BACKUP_ENTRIES || Buffer.byteLength(text, 'utf8') > MAX_BACKUP_BYTES) {
      deps.log.warn(`[data] backup: too big (${entries} files)`)
      return { ok: true, value: { status: 'too-big' } }
    }
    const chosen = await deps.showSaveDialog(win, {
      defaultPath: join(lastFolder ?? deps.documentsPath, backupFileName(deps.now())),
      filters: BACKUP_FILTERS
    })
    if (chosen.canceled || chosen.filePath === undefined || chosen.filePath === '') {
      return { ok: true, value: { status: 'canceled' } }
    }
    const fileName = basename(chosen.filePath)
    try {
      await writeFileAtomic(chosen.filePath, text, deps.fs)
    } catch (error) {
      const reason: ExportReason = reasonOf(error)
      deps.log.warn(`[data] backup: failed (${reason})`)
      return { ok: false, reason, fileName }
    }
    lastFolder = dirname(chosen.filePath)
    deps.log.info(`[data] backup: ${entries} files, ${collected.damaged} damaged, ${collected.newer} newer left out`)
    return {
      ok: true,
      value: {
        status: 'saved',
        fileName,
        bookCount: collected.bookCount,
        highlightCount: collected.highlightCount,
        damaged: collected.damaged,
        newer: collected.newer
      }
    }
  }

  async function pick(): Promise<DataRestorePickResult> {
    const chosen = await deps.showOpenDialog(win, {
      defaultPath: lastFolder ?? deps.documentsPath,
      properties: ['openFile'],
      filters: BACKUP_FILTERS
    })
    const path = chosen.filePaths[0]
    if (chosen.canceled || path === undefined || path === '') return { status: 'canceled' }
    const fileName = basename(path)
    lastFolder = dirname(path)
    // S1: the size first, so a file over the cap is never read into memory.
    const size = await deps.fs.size(path)
    if (size === null) return { status: 'invalid', fileName, reason: 'unreadable' }
    if (size > MAX_BACKUP_BYTES) return { status: 'invalid', fileName, reason: 'too-big' }
    let text: string
    try {
      text = await deps.fs.readFile(path)
    } catch {
      return { status: 'invalid', fileName, reason: 'unreadable' }
    }
    const check = checkBackupText(text)
    if (!check.ok) {
      deps.log.info(`[data] restore: ${check.status === 'newer' ? 'newer' : `invalid ${check.reason}`} (0 files)`)
      return check.status === 'newer'
        ? { status: 'newer', fileName, reason: 'newer' }
        : { status: 'invalid', fileName, reason: check.reason }
    }
    checked = { fileName, backup: check.backup }
    return {
      status: 'ok',
      fileName,
      createdAt: check.backup.createdAt,
      bookCount: check.bookCount,
      highlightCount: check.highlightCount
    }
  }

  ipcMain.handle(IpcChannel.dataBackup, async (event, ...args: unknown[]): Promise<DataBackupReply> => {
    accept(IpcChannel.dataBackup, event.sender, args)
    if (busy) return { ok: true, value: { status: 'canceled' } }
    busy = true
    try {
      return await backup()
    } catch {
      deps.log.warn('[data] backup: failed (other)')
      return { ok: false, reason: 'other' }
    } finally {
      busy = false
    }
  })

  ipcMain.handle(IpcChannel.dataRestorePick, async (event, ...args: unknown[]): Promise<DataRestorePickResult> => {
    accept(IpcChannel.dataRestorePick, event.sender, args)
    if (busy) return { status: 'canceled' }
    busy = true
    // Any answer but `ok` leaves nothing checked.
    checked = null
    try {
      return await pick()
    } finally {
      busy = false
    }
  })

  ipcMain.handle(IpcChannel.dataRestoreConfirm, async (event, ...args: unknown[]): Promise<void> => {
    accept(IpcChannel.dataRestoreConfirm, event.sender, args)
    const taken = checked
    checked = null
    if (taken === null) return refuse(IpcChannel.dataRestoreConfirm, 'nothing checked')
    const count = Object.keys(taken.backup.files).length
    await deps.flushAll()
    deps.freezeSaves()
    try {
      await writeRestorePending({ dir: deps.dir, fs: deps.fs, now: deps.now }, taken.fileName, taken.backup)
    } catch {
      // Nothing is replaced, so later saves must be written again: the page says the data is as
      // it was. The error's own message names the path, so the page gets a plain one.
      deps.thawSaves()
      deps.log.warn(`[data] restore: failed (${count} files)`)
      throw new Error('restore-failed')
    }
    deps.log.info(`[data] restore: confirmed (${count} files)`)
    deps.restart()
  })

  ipcMain.handle(IpcChannel.dataRestoreCancel, async (event, ...args: unknown[]): Promise<void> => {
    accept(IpcChannel.dataRestoreCancel, event.sender, args)
    checked = null
  })

  return () => {
    ipcMain.removeHandler(IpcChannel.dataRestoreCancel)
    ipcMain.removeHandler(IpcChannel.dataBackup)
    ipcMain.removeHandler(IpcChannel.dataRestorePick)
    ipcMain.removeHandler(IpcChannel.dataRestoreConfirm)
  }
}
