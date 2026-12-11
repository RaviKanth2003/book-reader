// The `meaning:lookup` channel (F-036). Only the app's own page may call it; meaning.ts checks the rest.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel, type MeaningResult, type OcrReply } from '../../shared/ipc'
import type { Meaning } from '../meaning/meaning'

export function registerMeaningIpc(win: BrowserWindow, meaning: Meaning): () => void {
  const contents = win.webContents
  // A refusal is a value (as web-search-ipc), so main's console stays free of "handler" errors; the preload rejects.
  ipcMain.handle(
    IpcChannel.meaningLookup,
    (event, ...args: unknown[]): Promise<OcrReply<MeaningResult>> =>
      meaning.lookup(args, !contents.isDestroyed() && event.sender === contents).then(
        (value): OcrReply<MeaningResult> => ({ ok: true, value }),
        (error: unknown): OcrReply<MeaningResult> => ({
          ok: false,
          name: error instanceof Error ? error.name : 'Error',
          message: error instanceof Error ? error.message : 'The lookup failed.'
        })
      )
  )
  return () => ipcMain.removeHandler(IpcChannel.meaningLookup)
}
