// The `book:relocate-dialog` / `book:relocate` channels (F-030). The relocate module checks every
// argument; this file only makes sure the call comes from the app's own page.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel } from '../../shared/ipc'
import type { Relocate } from '../relocate/relocate'

/**
 * Registers the two handlers for `win`'s page only (any other sender is refused, as in
 * book-state-ipc). Returns the function that removes them; index.ts runs it from the window's one
 * `closed` listener.
 */
export function registerRelocateIpc(win: BrowserWindow, relocate: Relocate): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  const notFromPage = (channel: string): Promise<never> =>
    Promise.reject(new Error(`${channel}: not from the app window.`))

  ipcMain.handle(IpcChannel.bookRelocateDialog, (event, oldPath: unknown) =>
    fromPage(event.sender) ? relocate.dialog(oldPath) : notFromPage(IpcChannel.bookRelocateDialog)
  )
  ipcMain.handle(IpcChannel.bookRelocate, (event, oldPath: unknown, identity: unknown) =>
    fromPage(event.sender) ? relocate.relocate(oldPath, identity) : notFromPage(IpcChannel.bookRelocate)
  )
  return () => {
    ipcMain.removeHandler(IpcChannel.bookRelocateDialog)
    ipcMain.removeHandler(IpcChannel.bookRelocate)
  }
}
