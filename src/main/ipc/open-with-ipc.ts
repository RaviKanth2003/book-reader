// The three `open-with:*` channels (F-018 AC-5). They take no arguments: main alone decides the exe
// path and the registry root, so the page can't make it write anything else. Calls run one at a
// time (a second click waits for the first change), so two changes never interleave in reg.exe.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel, type OpenWithStatus } from '../../shared/ipc'
import type { OpenWith } from '../open-with'

/**
 * Registers the handlers for `win`'s page only (any other sender is refused; any argument is
 * refused). Returns the function that removes them; index.ts runs it from the window's one
 * `closed` listener.
 */
export function registerOpenWithIpc(win: BrowserWindow, openWith: OpenWith): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  let queue: Promise<unknown> = Promise.resolve()

  const handle = (channel: string, action: () => Promise<OpenWithStatus>): void => {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (!fromPage(event.sender)) return Promise.reject(new Error(`${channel}: not from the app window.`))
      if (args.length > 0) return Promise.reject(new Error(`${channel}: takes no arguments.`))
      const result = queue.then(action)
      queue = result.catch(() => undefined)
      return result
    })
  }
  handle(IpcChannel.openWithStatus, () => openWith.status())
  handle(IpcChannel.openWithRegister, () => openWith.register())
  handle(IpcChannel.openWithUnregister, () => openWith.unregister())

  return () => {
    ipcMain.removeHandler(IpcChannel.openWithStatus)
    ipcMain.removeHandler(IpcChannel.openWithRegister)
    ipcMain.removeHandler(IpcChannel.openWithUnregister)
  }
}
