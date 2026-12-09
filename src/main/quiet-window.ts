// C-005: under e2e tests the window stays out of the learner's way. Playwright's Electron launch
// has no headless mode, so without this every test window takes focus and covers the screen.
// Playwright drives the page through the DevTools protocol, not the OS, so the tests don't need a
// window that is seen, focused or clickable.

/**
 * True when the main window should be quiet: e2e test mode (`BOOK_READER_E2E=1`) unless
 * `BOOK_READER_E2E_SHOW=1` asks to watch the run.
 */
export function isQuietWindowMode(env: NodeJS.ProcessEnv): boolean {
  return env['BOOK_READER_E2E'] === '1' && env['BOOK_READER_E2E_SHOW'] !== '1'
}

/** The parts of a BrowserWindow a quiet window changes. */
export interface QuietableWindow {
  isMinimized(): boolean
  isVisible(): boolean
  show(): void
  showInactive(): void
  focus(): void
  restore(): void
  setOpacity(opacity: number): void
  setSkipTaskbar(skip: boolean): void
  setIgnoreMouseEvents(ignore: boolean): void
  setFocusable(focusable: boolean): void
}

/**
 * Makes a window quiet: unseen (opacity 0), not in the taskbar, clicks go through to the windows
 * under it, and it never takes focus. It keeps its real bounds and minimized/maximized state
 * (F-023 tests read them), and Electron still reports it visible.
 *
 * Two layers keep focus away, because each one alone misses a path (checked against the OS
 * foreground window):
 * - not focusable (WS_EX_NOACTIVATE on Windows): maximize() always activates a window otherwise,
 *   both at startup (F-023 maximized relaunch) and when a test maximizes it;
 * - `show`, `focus` and `restore` replaced on this window only by non-activating versions:
 *   restore() activates even a non-focusable window (the single-instance second launch). Every
 *   caller gets the quiet version without knowing about test mode.
 */
export function makeWindowQuiet(win: QuietableWindow): void {
  win.setOpacity(0)
  win.setSkipTaskbar(true)
  win.setIgnoreMouseEvents(true)
  win.setFocusable(false)
  const restore = win.restore.bind(win)
  win.show = () => win.showInactive()
  // Focusing would take the keyboard from the learner's window: only make sure it is shown.
  win.focus = () => {
    if (!win.isVisible()) win.showInactive()
  }
  // showInactive brings a minimized window back without activating it.
  win.restore = () => {
    if (win.isMinimized()) win.showInactive()
    else restore()
  }
}
