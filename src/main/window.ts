import { BrowserWindow, type WebContents } from 'electron'
import { join } from 'node:path'
import { E2E_RENDERER_ARGUMENT } from '../shared/e2e'
import { LOOK_BACKGROUNDS } from '../shared/themes'
import { makeWindowQuiet } from './quiet-window'
import { DEFAULT_SIZE, MIN_SIZE, type Rect } from './window-state'

/** The Light theme's `--bg` (ui-design tokens): the window's color before the page paints. */
export const DEFAULT_BACKGROUND_COLOR = LOOK_BACKGROUNDS.classic.light

export interface MainWindowOptions {
  preloadPath: string
  rendererRoot: string
  devServerUrl?: string
  /** End-to-end test mode: tells the preload to expose the test-only API (F-002). */
  testMode?: boolean
  /** C-005: e2e tests only. Unseen, click-through, never focused, renders while unseen. */
  quiet?: boolean
  /** Outer bounds (F-023: placeWindow). Without them: 1280 × 800, centered by Electron. */
  bounds?: Rect
  /** Maximize before showing; un-maximizing returns to `bounds` (F-023). */
  maximized?: boolean
  /** The saved theme's `--bg` (F-005). Default: DEFAULT_BACKGROUND_COLOR. */
  backgroundColor?: string
  /**
   * F-018: the window and taskbar icon. Set only when unpacked (`npm start`): the packaged exe's
   * own icon resource supplies it there, and `build/` isn't in the asar.
   */
  icon?: string
}

export function createMainWindow(options: MainWindowOptions): BrowserWindow {
  const win = new BrowserWindow({
    title: 'Book Reader',
    ...(options.bounds ?? DEFAULT_SIZE),
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    backgroundColor: options.backgroundColor ?? DEFAULT_BACKGROUND_COLOR,
    show: false,
    ...(options.icon === undefined ? {} : { icon: options.icon }),
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      // Off so Chromium never tries to download spellcheck dictionaries (local-only app).
      spellcheck: false,
      // A quiet test window is unseen and often covered: keep its timers and frames at full speed.
      backgroundThrottling: options.quiet !== true,
      // Only under e2e tests: the preload sees this argument and exposes window.bookReaderE2E.
      additionalArguments: options.testMode === true ? [E2E_RENDERER_ARGUMENT] : []
    }
  })

  // The navigation and window-open guards come from `web-contents-created` (web-guards.ts, F-025),
  // which covers this window's webContents and any other.
  lockZoom(win.webContents)
  // ADV-22: under display scaling the constructor's size, and setBounds itself, come out a few px
  // larger than asked (DIP rounding), so the saved outer bounds did not restore as saved.
  if (options.bounds !== undefined) setOuterBounds(win, options.bounds)
  if (options.quiet === true) makeWindowQuiet(win)
  win.once('ready-to-show', () => {
    if (options.maximized === true) win.maximize()
    // A window minimized before its first paint (minimize() on a hidden window shows it
    // minimized) stays minimized: show() would restore it.
    if (!win.isMinimized()) win.show()
  })

  if (options.devServerUrl !== undefined) {
    void win.loadURL(options.devServerUrl)
  } else {
    void win.loadFile(join(options.rendererRoot, 'index.html'))
  }
  return win
}

/**
 * F-006: Electron's own zoom never acts; the app zooms its view itself. Pinch is held at 1 by the
 * visual zoom limits and the zoom factor is reset to 1 after every load (a reload included). No
 * native menu exists (D18), so Chromium's zoom shortcuts have no accelerators, and the page
 * prevents Ctrl + wheel in every state (app-events.ts).
 */
export function lockZoom(contents: WebContents): void {
  contents.on('did-finish-load', () => {
    void contents.setVisualZoomLevelLimits(1, 1)
    contents.setZoomFactor(1)
  })
}

/**
 * ADV-22: sets the outer bounds and corrects the few px of DIP rounding that display scaling
 * adds (setBounds(802) can read back 803), so getBounds() equals `wanted` and a save and restore
 * leaves the size unchanged. A few tries; a size that can't be hit exactly stays within 1 px.
 */
export function setOuterBounds(win: Pick<BrowserWindow, 'setBounds' | 'getBounds'>, wanted: Rect): void {
  let ask = { ...wanted }
  for (let attempt = 0; attempt < 4; attempt++) {
    win.setBounds(ask)
    const got = win.getBounds()
    const dw = got.width - wanted.width
    const dh = got.height - wanted.height
    if (dw === 0 && dh === 0) return
    ask = { ...ask, width: ask.width - dw, height: ask.height - dh }
  }
}
