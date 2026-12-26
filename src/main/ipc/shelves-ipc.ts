// The five `shelves:*` channels (F-057). The shelves service checks every argument; this file only
// makes sure the call comes from the app's own page.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel } from '../../shared/ipc'
import type { Shelves } from '../shelves/shelves'

/**
 * Registers the handlers for `win`'s page only (any other sender is refused). Returns the function
 * that removes them; index.ts runs it from the window's one `closed` listener.
 */
export function registerShelvesIpc(win: BrowserWindow, shelves: Omit<Shelves, 'exclusive'>): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  const notFromPage = (channel: string): Promise<never> =>
    Promise.reject(new Error(`${channel}: not from the app window.`))

  ipcMain.handle(IpcChannel.shelvesCreate, (event, name: unknown, path: unknown) =>
    fromPage(event.sender) ? shelves.create(name, path) : notFromPage(IpcChannel.shelvesCreate)
  )
  ipcMain.handle(IpcChannel.shelvesRename, (event, id: unknown, name: unknown) =>
    fromPage(event.sender) ? shelves.rename(id, name) : notFromPage(IpcChannel.shelvesRename)
  )
  ipcMain.handle(IpcChannel.shelvesDelete, (event, id: unknown) =>
    fromPage(event.sender) ? shelves.remove(id) : notFromPage(IpcChannel.shelvesDelete)
  )
  ipcMain.handle(IpcChannel.shelvesRestore, (event, id: unknown) =>
    fromPage(event.sender) ? shelves.restore(id) : notFromPage(IpcChannel.shelvesRestore)
  )
  ipcMain.handle(IpcChannel.shelvesSetBook, (event, path: unknown, change: unknown) =>
    fromPage(event.sender) ? shelves.setBook(path, change) : notFromPage(IpcChannel.shelvesSetBook)
  )
  return () => {
    ipcMain.removeHandler(IpcChannel.shelvesCreate)
    ipcMain.removeHandler(IpcChannel.shelvesRename)
    ipcMain.removeHandler(IpcChannel.shelvesDelete)
    ipcMain.removeHandler(IpcChannel.shelvesRestore)
    ipcMain.removeHandler(IpcChannel.shelvesSetBook)
  }
}
