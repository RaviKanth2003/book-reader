import { ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import type { Outbox } from './outbox'

/**
 * Attaches `outbox` to the window's page when that page sends `subscribeChannel`
 * (the preload does this once the page registers its listener). Messages from any other
 * sender are ignored. The outbox detaches when the page starts (re)loading or its renderer
 * process ends (F-023: a message sent to a dead page would be lost), so messages queue until the
 * new page subscribes, and when the returned cleanup runs (index.ts: when the window closes).
 */
export function registerOutboxSubscription(
  win: BrowserWindow,
  subscribeChannel: string,
  outbox: Pick<Outbox<unknown>, 'attach' | 'detach'>
): () => void {
  const contents = win.webContents
  const onSubscribe = (event: IpcMainEvent): void => {
    if (contents.isDestroyed() || event.sender !== contents) return
    outbox.attach(contents)
  }
  ipcMain.on(subscribeChannel, onSubscribe)
  contents.on('did-start-loading', () => outbox.detach())
  contents.on('render-process-gone', () => outbox.detach())
  return () => {
    outbox.detach()
    ipcMain.removeListener(subscribeChannel, onSubscribe)
  }
}
