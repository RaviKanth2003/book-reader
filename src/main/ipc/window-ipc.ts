// F-041: fullscreen is done here, on the window, never by the page's Fullscreen API. Main owns the
// state: the page asks, and is told of every change, whoever made it. Only the app's own page is
// served. A quiet test window (C-005) never goes really fullscreen: only the flag and the event
// change.
import { ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { IpcChannel, type OcrReply } from '../../shared/ipc'

type FullscreenEvent = 'enter-full-screen' | 'leave-full-screen'

/** What this needs of a BrowserWindow. */
export interface FullscreenWindow {
  webContents: { isDestroyed(): boolean; send(channel: string, flag: boolean): void }
  isFullScreen(): boolean
  setFullScreen(flag: boolean): void
  isMaximized(): boolean
  maximize(): void
  on(event: FullscreenEvent, listener: () => void): void
  removeListener(event: FullscreenEvent, listener: () => void): void
}

export function registerWindowIpc(
  win: FullscreenWindow,
  deps: {
    quiet: boolean
    /** Saves the window state while it is still normal. */
    beforeEnter(): void
    log(message: string): void
  }
): () => void {
  const contents = win.webContents
  const fromPage = (event: IpcMainEvent | IpcMainInvokeEvent): boolean =>
    !contents.isDestroyed() && event.sender === (contents as unknown)

  /** The last state the page was told. */
  let fullscreen = false
  /** Windows drops the maximized state on entering; it is given back after leaving. */
  let wasMaximized = false
  const current = (): boolean => (deps.quiet ? fullscreen : win.isFullScreen())

  const changed = (flag: boolean): void => {
    if (flag === fullscreen) return
    fullscreen = flag
    deps.log(`[window] fullscreen ${flag ? 'on' : 'off'}`)
    if (!contents.isDestroyed()) contents.send(IpcChannel.windowFullscreenChanged, flag)
    if (!flag && wasMaximized) {
      wasMaximized = false
      if (!win.isMaximized()) win.maximize()
    }
  }
  const onEnter = (): void => changed(true)
  const onLeave = (): void => changed(false)
  win.on('enter-full-screen', onEnter)
  win.on('leave-full-screen', onLeave)

  // A refusal is a value (as ocr-ipc), so main's console stays free of "handler" errors; the preload rejects.
  ipcMain.handle(IpcChannel.windowSetFullscreen, (event, ...args: unknown[]): OcrReply<boolean> => {
    const flag = args[0]
    if (!fromPage(event) || args.length !== 1 || typeof flag !== 'boolean') {
      return { ok: false, name: 'Error', message: 'The fullscreen request was refused.' }
    }
    if (flag && !current()) {
      wasMaximized = win.isMaximized()
      deps.beforeEnter()
    }
    if (deps.quiet) changed(flag)
    else win.setFullScreen(flag)
    return { ok: true, value: current() }
  })
  const subscribe = (event: IpcMainEvent, ...args: unknown[]): void => {
    if (!fromPage(event) || args.length !== 0) return
    contents.send(IpcChannel.windowFullscreenChanged, current())
  }
  ipcMain.on(IpcChannel.windowFullscreenSubscribe, subscribe)

  return () => {
    ipcMain.removeHandler(IpcChannel.windowSetFullscreen)
    ipcMain.removeListener(IpcChannel.windowFullscreenSubscribe, subscribe)
    win.removeListener('enter-full-screen', onEnter)
    win.removeListener('leave-full-screen', onLeave)
  }
}
