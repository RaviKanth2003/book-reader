import { app } from 'electron'

/**
 * True when the app runs under end-to-end tests: `BOOK_READER_E2E=1` and not packaged (F-018).
 * A shipped app never has test mode, so none of the test hooks (F-001's `window.__bookReaderTest`,
 * `test:allow-open-path`, `setReadDelay`, the render harness, …) can exist in it.
 */
export function isTestMode(env: NodeJS.ProcessEnv, isPackaged: boolean): boolean {
  return env['BOOK_READER_E2E'] === '1' && !isPackaged
}

let memo: boolean | undefined

/**
 * Test mode for this run. Read lazily: modules that import this one are loaded by unit tests where
 * `app` is undefined, so nothing may touch `app.isPackaged` at import time.
 */
export function appTestMode(): boolean {
  memo ??= isTestMode(process.env, app.isPackaged)
  return memo
}
