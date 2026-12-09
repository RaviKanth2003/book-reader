// `log:write` (F-023): renderer warnings into the log file. Main drops anything that isn't a
// 'warn' or 'error' (or F-018's one fixed 'info' line, `[render] first page drawn`) with a 1–500 character string, and keeps at most 50 lines per second, so a
// page can neither flood the log nor forge lines.
import { ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import { IpcChannel } from '../../shared/ipc'
import { createRendererLogGate, type Log } from '../log'

/** Registers `log:write` for `win`'s page only; returns the function that removes it. */
export function registerLogIpc(win: BrowserWindow, log: Log): () => void {
  const contents = win.webContents
  const gate = createRendererLogGate()
  const onWrite = (event: IpcMainEvent, level: unknown, message: unknown): void => {
    if (contents.isDestroyed() || event.sender !== contents) return
    const line = gate.accept(level, message)
    if (line === null) return
    log[line.level](`[renderer] ${line.message}`)
  }
  ipcMain.on(IpcChannel.logWrite, onWrite)
  return () => {
    ipcMain.removeListener(IpcChannel.logWrite, onWrite)
  }
}
