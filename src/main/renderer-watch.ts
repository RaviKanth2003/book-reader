// The window's renderer process ending unexpectedly (F-023 AC-6): instead of a blank window, the
// page reloads with a toast; a second crash within 60 s asks the reader (Reload / Quit).
import { app, dialog, type BrowserWindow } from 'electron'
import type { AppNotice } from '../shared/ipc'
import type { createCrashPolicy } from './crash-policy'
import type { Outbox } from './ipc/outbox'
import type { Log } from './log'

export const RELOADED_MESSAGE = "Book Reader's window stopped unexpectedly and was reloaded."
export const STOPPED_AGAIN_MESSAGE = "Book Reader's window stopped again."

export function watchRenderer(
  win: BrowserWindow,
  deps: { log: Log; notices: Outbox<AppNotice>; policy: ReturnType<typeof createCrashPolicy> }
): void {
  const { log, notices, policy } = deps
  const contents = win.webContents

  contents.on('render-process-gone', (_event, details) => {
    const action = policy.onGone(details.reason)
    if (action === 'ignore') return
    log.error(`[window] renderer gone: ${details.reason} (exit code ${details.exitCode})`)
    if (win.isDestroyed()) return

    if (action === 'reload') {
      contents.reload()
      // The notice outbox detached when the page died (subscriptions.ts), so this waits for the
      // reloaded page to subscribe.
      notices.push({ message: RELOADED_MESSAGE })
      return
    }

    // Looked up on `dialog` at call time, so an e2e stub of showMessageBox works. A native box
    // works while the page is dead. Esc means Reload (cancelId 0), the gentler choice.
    void dialog
      .showMessageBox(win, {
        type: 'error',
        message: STOPPED_AGAIN_MESSAGE,
        buttons: ['Reload', 'Quit'],
        defaultId: 0,
        cancelId: 0
      })
      .then(({ response }) => {
        if (response === 1) {
          app.quit()
        } else if (!win.isDestroyed()) {
          // The reader just chose this: no toast.
          contents.reload()
        }
      })
      .catch((error: unknown) => {
        log.error(`[window] the message box failed: ${error instanceof Error ? error.name : 'unknown'}`)
        if (!win.isDestroyed()) contents.reload()
      })
  })

  win.on('unresponsive', () => log.warn('[window] not responding'))
}
