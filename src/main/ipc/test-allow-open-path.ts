// Test mode only (BOOK_READER_E2E=1): lets the F-001 test hook's openPath(path) allow a book, as
// if the user had chosen it. Only a .pdf inside test-fixtures/ or the temp folder can be allowed,
// so even in test mode the page can't read other files. A normal run never registers this.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel } from '../../shared/ipc'
import type { BookAccess } from '../book-access'
import { validateTestPdfPath } from './test-read-pdf'

/** True, and the path allowed, when `input` is a .pdf path inside one of `roots`. */
export function allowTestPath(input: unknown, roots: readonly string[], access: BookAccess): boolean {
  if (typeof input !== 'string') return false
  if (!roots.some((root) => validateTestPdfPath(input, root) !== null)) return false
  access.allow(input)
  return true
}

/** Registers `test:allow-open-path` for this window's page only; returns its cleanup. */
export function registerTestAllowOpenPath(
  win: BrowserWindow,
  access: BookAccess,
  roots: readonly string[]
): () => void {
  const contents = win.webContents
  ipcMain.handle(IpcChannel.testAllowOpenPath, (event, input: unknown): boolean =>
    event.sender === contents ? allowTestPath(input, roots, access) : false
  )
  return () => ipcMain.removeHandler(IpcChannel.testAllowOpenPath)
}
