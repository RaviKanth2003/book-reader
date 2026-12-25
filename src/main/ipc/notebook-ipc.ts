// F-050: the `notebook:load` channel. It takes no argument (main alone decides what to read).
// F-062: `notebook:book` takes one listed path. Both answer only the app window's page; a refusal
// reads no file.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel, type BookNotesResult, type NotebookLoadResult } from '../../shared/ipc'
import type { Notebook } from '../notebook/notebook'

/** Registers the handler for `win`'s page only. Returns the function that removes it. */
export function registerNotebookIpc(win: BrowserWindow, notebook: Pick<Notebook, 'load' | 'bookNotes'>): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  const channel = IpcChannel.notebookLoad

  ipcMain.handle(channel, (event, ...args: unknown[]): Promise<NotebookLoadResult> => {
    if (!fromPage(event.sender)) return Promise.reject(new Error(`${channel}: not from the app window.`))
    if (args.length > 0) return Promise.reject(new Error(`${channel}: takes no arguments.`))
    return notebook.load()
  })

  const bookChannel = IpcChannel.notebookBook
  ipcMain.handle(bookChannel, (event, ...args: unknown[]): Promise<BookNotesResult> => {
    if (!fromPage(event.sender)) return Promise.reject(new Error(`${bookChannel}: not from the app window.`))
    if (args.length !== 1) return Promise.reject(new Error(`${bookChannel}: takes one argument.`))
    return notebook.bookNotes(args[0])
  })

  return () => {
    ipcMain.removeHandler(bookChannel)
    ipcMain.removeHandler(channel)
  }
}
