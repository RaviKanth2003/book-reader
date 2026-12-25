// The `book-state:load` / `recent:remove` channels (F-012). The book-state module checks every
// argument; this file only makes sure the call comes from the app's own page.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel } from '../../shared/ipc'
import type { BookStates } from '../book-state'
import type { Log } from '../log'

/**
 * Registers the handlers for `win`'s page only (any other sender is refused, as in
 * highlights-ipc). Returns the function that removes them; index.ts runs it from the window's one
 * `closed` listener.
 */
export function registerBookStateIpc(win: BrowserWindow, states: BookStates, log: Pick<Log, 'warn'>): () => void {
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
  ipcMain.handle(IpcChannel.bookStateSetPageOffset, (event, ...args: unknown[]) => {
    if (!fromPage(event.sender)) return notFromPage(IpcChannel.bookStateSetPageOffset)
    // The preload sends exactly two arguments; any other count is not from the app's own code.
    if (args.length !== 2) {
      return Promise.reject(new Error(`${IpcChannel.bookStateSetPageOffset}: expected 2 arguments.`))
    }
    return states.setPageOffset(args[0], args[1])
  })
  ipcMain.handle(IpcChannel.bookStateSetBookmarks, (event, ...args: unknown[]) => {
    const channel = IpcChannel.bookStateSetBookmarks
    // F-039 AC-7: every refused call writes one line; no argument is ever in it.
    const refuse = (field: string, reason: string): Promise<never> => {
      log.warn(`[book-state] refused ${channel}: "${field}" (${reason})`)
      return Promise.reject(new Error(`${channel} was refused: "${field}" (${reason}).`))
    }
    if (!fromPage(event.sender)) return refuse('sender', 'not-the-app-window')
    if (args.length !== 3) return refuse('arguments', 'not-exactly-3')
    return states.setBookmarks(args[0], args[1], args[2])
  })
  return () => {
    ipcMain.removeHandler(IpcChannel.bookStateSetBookmarks)
    ipcMain.removeHandler(IpcChannel.bookStateSetPageOffset)
    ipcMain.removeHandler(IpcChannel.bookStateSetDirection)
    ipcMain.removeHandler(IpcChannel.bookStateLoad)
    ipcMain.removeHandler(IpcChannel.recentRemove)
  }
}
