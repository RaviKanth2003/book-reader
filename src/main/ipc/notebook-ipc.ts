// F-050: the `notebook:load` channel. It takes no argument (main alone decides what to read) and
// answers only the app window's page; a refusal reads no file.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel, type NotebookLoadResult } from '../../shared/ipc'
import type { Notebook } from '../notebook/notebook'

/** Registers the handler for `win`'s page only. Returns the function that removes it. */
export function registerNotebookIpc(win: BrowserWindow, notebook: Pick<Notebook, 'load'>): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  const channel = IpcChannel.notebookLoad

  ipcMain.handle(channel, (event, ...args: unknown[]): Promise<NotebookLoadResult> => {
    if (!fromPage(event.sender)) return Promise.reject(new Error(`${channel}: not from the app window.`))
    if (args.length > 0) return Promise.reject(new Error(`${channel}: takes no arguments.`))
    return notebook.load()
  })

  return () => {
    ipcMain.removeHandler(channel)
  }
}
