// The `highlights:load` / `add` / `remove` / `restore` / `update` channels (F-007; F-029 pairs). The highlights module
// checks every argument; this file only makes sure the call comes from the app's own page.
import { ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import { IpcChannel, type HighlightReply, type HighlightSyncResult } from '../../shared/ipc'
import type { Highlights } from '../highlights'

/** A refusal or a failed save becomes a value: main's console stays free of "handler" errors. */
function reply<T>(call: Promise<T>): Promise<HighlightReply<T>> {
  return call.then(
    (value): HighlightReply<T> => ({ ok: true, value }),
    (error: unknown): HighlightReply<T> => ({
      ok: false,
      name: error instanceof Error ? error.name : 'Error',
      message: error instanceof Error ? error.message : 'The highlights call failed.'
    })
  )
}

/**
 * Registers the five handlers for `win`'s page only (any other sender is refused, as in
 * saved-ipc). Returns the function that removes them: the caller runs it from the window's one
 * existing `closed` listener, so this module adds no `closed` listener of its own (each extra
 * one counts toward Node's 10-listener leak warning on the BrowserWindow).
 */
export function registerHighlightsIpc(win: BrowserWindow, highlights: Highlights): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  const notFromPage = (channel: string): Promise<never> =>
    Promise.reject(new Error(`${channel}: not from the app window.`))
  const checked = <T>(channel: string, sender: unknown, call: () => Promise<T>): Promise<HighlightReply<T>> =>
    fromPage(sender) ? reply(call()) : reply(notFromPage(channel))

  ipcMain.handle(IpcChannel.highlightsLoad, (event, book: unknown) =>
    fromPage(event.sender) ? highlights.load(book) : notFromPage(IpcChannel.highlightsLoad)
  )
  ipcMain.handle(IpcChannel.highlightsAdd, (event, bookKey: unknown, input: unknown) =>
    checked(IpcChannel.highlightsAdd, event.sender, () => highlights.add(bookKey, input))
  )
  ipcMain.handle(IpcChannel.highlightsRemove, (event, bookKey: unknown, id: unknown) =>
    checked(IpcChannel.highlightsRemove, event.sender, () => highlights.remove(bookKey, id))
  )
  ipcMain.handle(IpcChannel.highlightsRestore, (event, bookKey: unknown, items: unknown) =>
    checked(IpcChannel.highlightsRestore, event.sender, () => highlights.restore(bookKey, items))
  )
  ipcMain.handle(IpcChannel.highlightsUpdate, (event, bookKey: unknown, id: unknown, changes: unknown) =>
    checked(IpcChannel.highlightsUpdate, event.sender, () => highlights.update(bookKey, id, changes))
  )
  // A sync sender waits until returnValue is set, so every path sets it.
  const onUpdateSync = (event: IpcMainEvent, bookKey: unknown, id: unknown, changes: unknown): void => {
    const result: HighlightSyncResult = fromPage(event.sender)
      ? highlights.updateSync(bookKey, id, changes)
      : { ok: false, name: 'Error', message: 'highlights:update-sync: not from the app window.' }
    event.returnValue = result
  }
  ipcMain.on(IpcChannel.highlightsUpdateSync, onUpdateSync)
  return () => {
    ipcMain.removeListener(IpcChannel.highlightsUpdateSync, onUpdateSync)
    ipcMain.removeHandler(IpcChannel.highlightsLoad)
    ipcMain.removeHandler(IpcChannel.highlightsAdd)
    ipcMain.removeHandler(IpcChannel.highlightsRemove)
    ipcMain.removeHandler(IpcChannel.highlightsRestore)
    ipcMain.removeHandler(IpcChannel.highlightsUpdate)
  }
}
