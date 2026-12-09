// Renderer warnings (F-023): to the DevTools console and, through main, to the log file. Callers
// never pass book text or full paths (D10); main also drops long or flooding lines.

/**
 * `console.warn`, plus `window.bookReader.log('warn', …)`. The API is read at call time, so
 * importing this module where there is no `window` (Node unit tests) is safe.
 */
export function warn(message: string): void {
  console.warn(message)
  try {
    globalThis.window?.bookReader?.log('warn', message)
  } catch {
    // The log file is a convenience; the console line above is already written.
  }
}
