// The nine `library:*` channels (F-011; ADV-04 adds restore-folder). The library service checks every argument; this file
// only makes sure the call comes from the app's own page.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel } from '../../shared/ipc'
import type { Library } from '../library'

/**
 * Registers the handlers for `win`'s page only (any other sender is refused). Returns the function
 * that removes them; index.ts runs it from the window's one `closed` listener.
 */
export function registerLibraryIpc(win: BrowserWindow, library: Library): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  const notFromPage = (channel: string): Promise<never> =>
    Promise.reject(new Error(`${channel}: not from the app window.`))

  ipcMain.handle(IpcChannel.libraryScan, (event) =>
    fromPage(event.sender) ? library.scan() : notFromPage(IpcChannel.libraryScan)
  )
  ipcMain.handle(IpcChannel.libraryAddFolder, (event) =>
    fromPage(event.sender) ? library.addFolder() : notFromPage(IpcChannel.libraryAddFolder)
  )
  ipcMain.handle(IpcChannel.libraryRemoveFolder, (event, path: unknown) =>
    fromPage(event.sender) ? library.removeFolder(path) : notFromPage(IpcChannel.libraryRemoveFolder)
  )
  ipcMain.handle(IpcChannel.libraryRestoreFolder, (event, path: unknown) =>
    fromPage(event.sender) ? library.restoreFolder(path) : notFromPage(IpcChannel.libraryRestoreFolder)
  )
  ipcMain.handle(IpcChannel.libraryRead, (event, path: unknown) =>
    fromPage(event.sender) ? library.read(path) : notFromPage(IpcChannel.libraryRead)
  )
  // library.open throws a refusal synchronously; inside a handler that becomes a rejection.
  ipcMain.handle(IpcChannel.libraryOpen, (event, path: unknown) =>
    fromPage(event.sender) ? library.open(path) : notFromPage(IpcChannel.libraryOpen)
  )
  ipcMain.handle(IpcChannel.libraryGetCover, (event, path: unknown) =>
    fromPage(event.sender) ? library.getCover(path) : notFromPage(IpcChannel.libraryGetCover)
  )
  ipcMain.handle(IpcChannel.librarySaveCover, (event, path: unknown, bytes: unknown) =>
    fromPage(event.sender) ? library.saveCover(path, bytes) : notFromPage(IpcChannel.librarySaveCover)
  )
  ipcMain.handle(IpcChannel.librarySaveTitle, (event, path: unknown, title: unknown) =>
    fromPage(event.sender) ? library.saveTitle(path, title) : notFromPage(IpcChannel.librarySaveTitle)
  )
  return () => {
    ipcMain.removeHandler(IpcChannel.libraryScan)
    ipcMain.removeHandler(IpcChannel.libraryAddFolder)
    ipcMain.removeHandler(IpcChannel.libraryRemoveFolder)
    ipcMain.removeHandler(IpcChannel.libraryRestoreFolder)
    ipcMain.removeHandler(IpcChannel.libraryRead)
    ipcMain.removeHandler(IpcChannel.libraryOpen)
    ipcMain.removeHandler(IpcChannel.libraryGetCover)
    ipcMain.removeHandler(IpcChannel.librarySaveCover)
    ipcMain.removeHandler(IpcChannel.librarySaveTitle)
  }
}
