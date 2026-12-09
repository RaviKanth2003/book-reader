// F-028: the Electron side of the link question: a transparent WebContentsView over the main
// window's whole content area, loading the app's own `link-dialog.html` with its own sandboxed
// preload. It is a separate webContents, so page script in the main window can't reach its DOM,
// click it or type into it; it covers the window, so the mouse and wheel reach only the dialog.
import { WebContentsView, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { guardWebContents } from '../web-guards'
import { lockZoom } from '../window'
import type { DialogView, DialogViewEvents } from './link-question'

export interface DialogViewOptions {
  preloadPath: string
  rendererRoot: string
  devServerUrl?: string
  events: DialogViewEvents
}

/** The page the view loads, exactly as its main frame reports it (the sender check compares it). */
export function dialogPageUrl(rendererRoot: string, devServerUrl?: string): string {
  if (devServerUrl !== undefined) {
    return new URL('link-dialog.html', devServerUrl.endsWith('/') ? devServerUrl : `${devServerUrl}/`).href
  }
  return pathToFileURL(join(rendererRoot, 'link-dialog.html')).href
}

/** The window events after which the view is fitted to the content area again. */
const RESIZE_EVENTS = ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'] as const
/** The window events after which the view takes the keyboard focus again (edge case: minimise, focus loss); never in a quiet window. */
const FOCUS_EVENTS = ['focus', 'restore'] as const

export function createDialogView(win: BrowserWindow, options: DialogViewOptions): DialogView {
  const view = new WebContentsView({
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      // Off so Chromium never tries to download spellcheck dictionaries (local-only app).
      spellcheck: false
    }
  })
  const contents = view.webContents
  let destroyed = false

  // Transparent: the book stays visible behind the dialog's dimmed backdrop.
  view.setBackgroundColor('#00000000')
  // Also installed by `web-contents-created`; set here too so this view never depends on it.
  guardWebContents(contents)
  lockZoom(contents)

  const fit = (): void => {
    if (destroyed || win.isDestroyed()) return
    const { width, height } = win.getContentBounds()
    view.setBounds({ x: 0, y: 0, width, height })
  }
  // C-005: a quiet test window is never focusable; focusing the view would only risk taking the
  // learner's keyboard (tests drive the view over DevTools, so they don't need the focus).
  const focus = (): void => {
    if (!destroyed && !contents.isDestroyed() && win.isFocusable()) contents.focus()
  }
  for (const event of RESIZE_EVENTS) win.on(event as 'resize', fit)
  for (const event of FOCUS_EVENTS) win.on(event as 'focus', focus)

  contents.on('did-finish-load', () => {
    if (destroyed) return
    focus()
    options.events.ready()
  })
  contents.on('did-fail-load', (_event, _code, _description, _url, isMainFrame) => {
    if (!destroyed && isMainFrame !== false) options.events.failed('load-failed')
  })
  contents.on('render-process-gone', () => {
    if (!destroyed) options.events.failed('crashed')
  })

  win.contentView.addChildView(view)
  fit()
  // A failed load is reported by did-fail-load; the promise's rejection carries nothing more.
  void Promise.resolve(contents.loadURL(dialogPageUrl(options.rendererRoot, options.devServerUrl))).catch(
    () => undefined
  )

  return {
    webContents: contents,
    destroy() {
      if (destroyed) return
      destroyed = true
      for (const event of RESIZE_EVENTS) win.removeListener(event as 'resize', fit)
      for (const event of FOCUS_EVENTS) win.removeListener(event as 'focus', focus)
      if (!win.isDestroyed()) win.contentView.removeChildView(view)
      // Closing the webContents ends its renderer process: a question never leaks one.
      if (!contents.isDestroyed()) contents.close()
    }
  }
}
