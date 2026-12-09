// The `ocr:pages` / `ocr:get` / `ocr:save` channels (F-019). The OCR module checks every argument;
// this file only makes sure the call comes from the app's own page, and turns a refusal or a failed
// write into a value (as highlights-ipc), so main's console stays free of "handler" errors.
import { ipcMain, type BrowserWindow } from 'electron'
import { IpcChannel, type OcrReply } from '../../shared/ipc'
import type { Ocr } from '../ocr'

function reply<T>(call: () => Promise<T>): Promise<OcrReply<T>> {
  let promise: Promise<T>
  try {
    promise = call()
  } catch (error) {
    promise = Promise.reject(error)
  }
  return promise.then(
    (value): OcrReply<T> => ({ ok: true, value }),
    (error: unknown): OcrReply<T> => ({
      ok: false,
      name: error instanceof Error ? error.name : 'Error',
      message: error instanceof Error ? error.message : 'The OCR call failed.'
    })
  )
}

/** Registers the three handlers for `win`'s page only; returns the function that removes them. */
export function registerOcrIpc(win: BrowserWindow, ocr: Ocr): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  const checked = <T>(channel: string, sender: unknown, call: () => Promise<T>): Promise<OcrReply<T>> =>
    fromPage(sender) ? reply(call) : reply(() => Promise.reject(new Error(`${channel}: not from the app window.`)))

  ipcMain.handle(IpcChannel.ocrPages, (event, bookKey: unknown) =>
    checked(IpcChannel.ocrPages, event.sender, () => ocr.pages(bookKey))
  )
  ipcMain.handle(IpcChannel.ocrGet, (event, bookKey: unknown, page: unknown) =>
    checked(IpcChannel.ocrGet, event.sender, () => ocr.get(bookKey, page))
  )
  ipcMain.handle(IpcChannel.ocrSave, (event, bookKey: unknown, page: unknown, result: unknown) =>
    checked(IpcChannel.ocrSave, event.sender, () => ocr.save(bookKey, page, result))
  )
  return () => {
    ipcMain.removeHandler(IpcChannel.ocrPages)
    ipcMain.removeHandler(IpcChannel.ocrGet)
    ipcMain.removeHandler(IpcChannel.ocrSave)
  }
}
