// The app's local log file (D10, F-023): `<storage dir>\logs\main.log`, rotated at 1 MiB into one
// `main.old.log`. Main process only; nothing is ever sent anywhere (D1, D10).
//
// Lines hold event names, error names, page numbers, file names and setting names; never book
// text, highlight text, saved values or full paths (v0.1b "Logging"). Callers build the lines;
// this module only writes them.
import electronLog from 'electron-log/main'
import type nodeLog from 'electron-log/node'
import { join } from 'node:path'
import { FIRST_PAGE_DRAWN, type LogLevel } from '../shared/ipc'
import { appStorageDir } from './app-paths'

export const MAX_LOG_BYTES = 1024 * 1024

export interface Log {
  info(message: string): void
  warn(message: string): void
  error(message: string): void
}

/** What configureLog uses of an electron-log logger (`electron-log/main` or `/node`). */
export type ElectronLogLike = Pick<typeof nodeLog, 'info' | 'warn' | 'error' | 'transports'>

/**
 * Points the logger's file transport at `file` (rotated at `maxSize` into `<name>.old.log`,
 * electron-log's default archive, which replaces an older one), keeps the console transport,
 * and turns every other transport (ipc, remote) off. Writes are synchronous (electron-log's
 * default), so a line is on disk when the call returns. A failing write (disk full) never throws:
 * electron-log reports it on the console, and each call here is wrapped as well.
 */
export function configureLog(
  logger: ElectronLogLike,
  options: { file: string; maxSize?: number }
): Log {
  const { transports } = logger
  transports.file.resolvePathFn = () => options.file
  transports.file.maxSize = options.maxSize ?? MAX_LOG_BYTES
  transports.file.sync = true
  transports.file.level = 'info'
  transports.console.level = 'info'
  for (const [name, transport] of Object.entries(transports)) {
    if (name !== 'file' && name !== 'console' && transport) transport.level = false
  }

  const safely =
    (write: (message: string) => void) =>
    (message: string): void => {
      try {
        write(message)
      } catch {
        // The log is a diagnostic aid: it must never stop the app.
      }
    }
  return {
    info: safely((message) => logger.info(message)),
    warn: safely((message) => logger.warn(message)),
    error: safely((message) => logger.error(message))
  }
}

let appLog: Log | undefined

/** The app's log on electron-log/main: `<storage dir>\logs\main.log`. Created on first use. */
export function getLog(): Log {
  appLog ??= configureLog(electronLog, { file: join(appStorageDir(), 'logs', 'main.log') })
  return appLog
}

/** Matches C0 control characters and DEL (\r, \n, \t, …). */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g

/**
 * The `log:write` rules: level 'warn' or 'error', or 'info' for exactly FIRST_PAGE_DRAWN (F-018:
 * the packaged smoke test's first-page signal; any other info line is dropped); a string of 1–`maxLength` (500) characters;
 * control characters replaced by spaces (a page can't forge a second line); at most
 * `maxPerSecond` (50) accepted in any 1000 ms (sliding window). Anything else → null (dropped).
 */
export function createRendererLogGate(
  options: { maxLength?: number; maxPerSecond?: number; now?: () => number } = {}
): { accept(level: unknown, message: unknown): { level: LogLevel; message: string } | null } {
  const maxLength = options.maxLength ?? 500
  const maxPerSecond = options.maxPerSecond ?? 50
  const now = options.now ?? Date.now
  /** Times of the accepted lines in the last 1000 ms, oldest first. */
  const accepted: number[] = []

  return {
    accept(level, message) {
      const firstPage = level === 'info' && message === FIRST_PAGE_DRAWN
      if (level !== 'warn' && level !== 'error' && !firstPage) return null
      if (typeof message !== 'string' || message.length === 0 || message.length > maxLength) {
        return null
      }
      const time = now()
      while (accepted.length > 0 && (accepted[0] ?? 0) <= time - 1000) accepted.shift()
      if (accepted.length >= maxPerSecond) return null
      accepted.push(time)
      return { level: firstPage ? 'info' : level, message: message.replace(CONTROL_CHARACTERS, ' ') }
    }
  }
}
