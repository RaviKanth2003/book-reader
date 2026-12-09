// F-025 AC-1: the navigation and window-open guards on every webContents, and deny-all
// permissions. Installed through `web-contents-created`, so a webContents created by any means
// (the main window, a later window, a webview) gets them, not only the windows window.ts makes.
import type { App, Session, WebContents } from 'electron'

/** The page may never navigate away or open new windows. */
export function guardWebContents(contents: WebContents): void {
  contents.on('will-navigate', (event) => event.preventDefault())
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
}

/** Guards every webContents the app creates from now on. Call before `whenReady`. */
export function installWebGuards(app: Pick<App, 'on'>): void {
  app.on('web-contents-created', (_event, contents) => guardWebContents(contents))
}

/**
 * Every permission request is refused and every permission check answers false (notifications,
 * media, geolocation, clipboard read, …). F-008 may need to allow exactly
 * `clipboard-sanitized-write` if copy uses navigator.clipboard (backlog).
 */
export function denyAllPermissions(
  session: Pick<Session, 'setPermissionRequestHandler' | 'setPermissionCheckHandler'>
): void {
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.setPermissionCheckHandler(() => false)
}
