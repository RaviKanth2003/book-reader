// The `search:open` channel (F-035). Only the app's own page may call it; web-search.ts checks the rest.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel, type OcrReply, type SearchOpenResult } from '../../shared/ipc'
import type { WebSearch } from '../web-search/web-search'

export function registerWebSearchIpc(win: BrowserWindow, search: WebSearch): () => void {
  const contents = win.webContents
  // A refusal is a value (as ocr-ipc), so main's console stays free of "handler" errors; the preload rejects.
  ipcMain.handle(
    IpcChannel.searchOpen,
    (event, ...args: unknown[]): Promise<OcrReply<SearchOpenResult>> =>
      search.open(args, !contents.isDestroyed() && event.sender === contents).then(
        (value): OcrReply<SearchOpenResult> => ({ ok: true, value }),
        (error: unknown): OcrReply<SearchOpenResult> => ({
          ok: false,
          name: error instanceof Error ? error.name : 'Error',
          message: error instanceof Error ? error.message : 'The search failed.'
        })
      )
  )
  return () => ipcMain.removeHandler(IpcChannel.searchOpen)
}
