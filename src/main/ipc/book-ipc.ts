// The F-001 open-book channels: the file dialog, reading a book, and the preload's drop report.
// Every argument is validated here; the page only ever gets the bytes of a file the user chose.
import { dialog, ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import { IpcChannel, type ReadBookResult } from '../../shared/ipc'
import type { BookAccess } from '../book-access'
import { checkBookPath, chooseBookPath, openDialogOptions, readBook } from '../book-files'
import { getLog } from '../log'

/** Open failures go to the log file (F-023) and its console copy. */
const warn = (line: string): void => getLog().warn(line)

/** The text rules of checkBookPath only (absolute, .pdf, no NUL, length), no allow-list. */
const anyPath: BookAccess = { allow: () => undefined, isAllowed: () => true }

/**
 * Registers the handlers for `win`'s page. A message from any other sender is ignored (the
 * dialog answers null, a read 'unreadable', a drop report nothing). Returns the function that
 * removes the handlers; index.ts runs it from the window's one `closed` listener.
 */
export function registerBookIpc(
  win: BrowserWindow,
  access: BookAccess,
  options: {
    readDelayMs(): number
    /** F-028: after every successful read (another book opens): the link question is cancelled. */
    onBookRead?(): void
  }
): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents

  ipcMain.handle(IpcChannel.bookOpenDialog, (event): Promise<string | null> | null => {
    if (!fromPage(event.sender)) return null
    // `dialog.showOpenDialog` is looked up on the module object at call time, so an e2e stub of
    // it works.
    return chooseBookPath(() => dialog.showOpenDialog(win, openDialogOptions()), access, warn)
  })

  ipcMain.handle(IpcChannel.bookRead, (event, input: unknown): Promise<ReadBookResult> => {
    if (!fromPage(event.sender)) {
      return Promise.resolve({ ok: false, path: '', fileName: '', reason: 'unreadable' })
    }
    // The delay is captured when the read starts (test mode only; always 0 in a normal run).
    return readBook(input, access, { log: warn, delayMs: options.readDelayMs() }).then((result) => {
      if (result.ok) options.onBookRead?.()
      return result
    })
  })

  // Sent by the preload (never the page itself) for a dropped file it found a path for. The
  // read request that follows travels on the same IPC pipe, so it arrives after this.
  const onAllowDropped = (event: IpcMainEvent, input: unknown): void => {
    if (!fromPage(event.sender)) return
    const check = checkBookPath(input, anyPath)
    if (check.ok) access.allow(check.path)
  }
  ipcMain.on(IpcChannel.bookAllowDropped, onAllowDropped)

  return () => {
    ipcMain.removeHandler(IpcChannel.bookOpenDialog)
    ipcMain.removeHandler(IpcChannel.bookRead)
    ipcMain.removeListener(IpcChannel.bookAllowDropped, onAllowDropped)
  }
}
