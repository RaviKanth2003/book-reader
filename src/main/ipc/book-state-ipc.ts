// The `book-state:load` / `recent:remove` channels (F-012). The book-state module checks every
// argument; this file only makes sure the call comes from the app's own page.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel } from '../../shared/ipc'
import type { BookStates } from '../book-state'

/**
 * Registers the three handlers for `win`'s page only (any other sender is refused, as in
 * highlights-ipc). Returns the function that removes them; index.ts runs it from the window's one
 * `closed` listener.
 */
export function registerBookStateIpc(win: BrowserWindow, states: BookStates): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  const notFromPage = (channel: string): Promise<never> =>
    Promise.reject(new Error(`${channel}: not from the app window.`))

  ipcMain.handle(IpcChannel.bookStateLoad, (event, book: unknown) =>
    fromPage(event.sender) ? states.load(book) : notFromPage(IpcChannel.bookStateLoad)
  )
  ipcMain.handle(IpcChannel.recentRemove, (event, path: unknown) =>
    fromPage(event.sender) ? states.remove(path) : notFromPage(IpcChannel.recentRemove)
  )
  ipcMain.handle(IpcChannel.bookStateSetDirection, (event, bookKey: unknown, direction: unknown) =>
    fromPage(event.sender)
      ? states.setDirection(bookKey, direction)
      : notFromPage(IpcChannel.bookStateSetDirection)
  )
  return () => {
    ipcMain.removeHandler(IpcChannel.bookStateSetDirection)
    ipcMain.removeHandler(IpcChannel.bookStateLoad)
    ipcMain.removeHandler(IpcChannel.recentRemove)
  }
}
