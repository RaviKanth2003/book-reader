// "Open with Book Reader" for .pdf (F-018 AC-5): per-user registry entries under
// HKCU\Software\Classes, so no admin rights are needed. Written and removed with reg.exe, run by
// its absolute path with argument arrays (no shell): a path with spaces, `%` or non-ANSI
// characters is passed as it is, and every value is REG_SZ or REG_NONE, never REG_EXPAND_SZ, so
// `%VAR%` in a path is never expanded. Log lines name only the action and the result (D10).
//
//   <root>\BookReader.pdf                              @ = PDF book
//   <root>\BookReader.pdf\DefaultIcon                  @ = "<exe>",0
//   <root>\BookReader.pdf\shell\open\command           @ = "<exe>" "%1"      ← status() reads this
//   <root>\.pdf\OpenWithProgids                        BookReader.pdf = (REG_NONE)
//   <root>\Applications\<exe name>\shell\open\command  @ = "<exe>" "%1"
//   <root>\Applications\<exe name>                     FriendlyAppName = Book Reader
//   <root>\Applications\<exe name>\SupportedTypes      .pdf = ''
import { randomUUID } from 'node:crypto'
import type { execFile as execFileType } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { join, win32 } from 'node:path'
import type { OpenWithStatus } from '../shared/ipc'
import type { Log } from './log'

export const REAL_ROOT = 'HKCU\\Software\\Classes'
/** Test mode's root (e2e): never the real `HKCU\Software\Classes`. */
export const TEST_ROOT = 'HKCU\\Software\\BookReaderTest\\Classes'
export const PROG_ID = 'BookReader.pdf'
const FRIENDLY_NAME = 'Book Reader'
const PROG_ID_NAME = 'PDF book'

export type RegAction = 'register' | 'unregister'

/** The command Explorer runs for a PDF: the exe quoted, then the file. */
export function commandFor(exe: string): string {
  return `"${exe}" "%1"`
}

/**
 * The reg.exe argument lists, in the order they run. register: seven `add … /f` lists;
 * unregister: the ProgID key and the Applications key deleted whole, and only our value under
 * `.pdf\OpenWithProgids` (another program's value there stays).
 */
export function openWithCommands(exe: string, root: string, action: RegAction): string[][] {
  const progId = `${root}\\${PROG_ID}`
  const progIds = `${root}\\.pdf\\OpenWithProgids`
  const application = `${root}\\Applications\\${win32.basename(exe)}`
  if (action === 'unregister') {
    return [
      ['delete', progId, '/f'],
      ['delete', progIds, '/v', PROG_ID, '/f'],
      ['delete', application, '/f']
    ]
  }
  const sz = (key: string, value: string | null, data: string): string[] => [
    'add',
    key,
    ...(value === null ? ['/ve'] : ['/v', value]),
    '/t',
    'REG_SZ',
    '/d',
    data,
    '/f'
  ]
  return [
    sz(progId, null, PROG_ID_NAME),
    sz(`${progId}\\DefaultIcon`, null, `"${exe}",0`),
    sz(`${progId}\\shell\\open\\command`, null, commandFor(exe)),
    ['add', progIds, '/v', PROG_ID, '/t', 'REG_NONE', '/f'],
    sz(`${application}\\shell\\open\\command`, null, commandFor(exe)),
    sz(application, 'FriendlyAppName', FRIENDLY_NAME),
    sz(`${application}\\SupportedTypes`, '.pdf', '')
  ]
}

export interface RegResult {
  code: number
  stdout: string
}
/** Runs reg.exe with these arguments; never rejects for a failing reg.exe (its exit code is in `code`). */
export type RegRunner = (args: readonly string[]) => Promise<RegResult>

/**
 * `<SystemRoot>\System32\reg.exe`: an absolute path, so a reg.exe earlier on PATH or in the working
 * folder can never run. Throws without SystemRoot.
 */
export function regExePath(env: NodeJS.ProcessEnv): string {
  const systemRoot = env['SystemRoot']
  if (systemRoot === undefined || systemRoot === '') throw new Error('SystemRoot is not set.')
  return win32.join(systemRoot, 'System32', 'reg.exe')
}

export function createRegRunner(deps: { execFile: typeof execFileType; env: NodeJS.ProcessEnv }): RegRunner {
  return async (args) => {
    const file = regExePath(deps.env)
    return new Promise<RegResult>((resolve) => {
      deps.execFile(
        file,
        [...args],
        { shell: false, windowsHide: true, encoding: 'utf8' },
        (error, stdout) => {
          if (error === null) {
            resolve({ code: 0, stdout })
            return
          }
          const code = (error as { code?: unknown }).code
          resolve({ code: typeof code === 'number' && code !== 0 ? code : 1, stdout: stdout ?? '' })
        }
      )
    })
  }
}

/**
 * The default value in a `reg export` file (its text already decoded from UTF-16LE; a BOM is
 * ignored), or null when the key has no string default value. `reg query` can't be used: it writes
 * in the console's code page, so a Hebrew folder name would come back as `?`.
 */
export function parseExportedCommand(text: string): string | null {
  const match = /^@="((?:[^"\\]|\\.)*)"[ \t]*$/m.exec(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  if (match === null) return null
  return (match[1] ?? '').replace(/\\(.)/g, '$1')
}

/** `reg export <key> <temp file> /y` → the file's text; null when reg.exe fails (no such key). */
export function createExportKey(deps: {
  run: RegRunner
  tempDir: string
}): (key: string) => Promise<string | null> {
  return async (key) => {
    const file = join(deps.tempDir, `book-reader-open-with-${randomUUID()}.reg`)
    try {
      const { code } = await deps.run(['export', key, file, '/y'])
      if (code !== 0) return null
      return (await readFile(file)).toString('utf16le')
    } finally {
      await rm(file, { force: true }).catch(() => undefined)
    }
  }
}

export interface OpenWith {
  status(): Promise<OpenWithStatus>
  /** Writes all seven values; a failing step removes what was written, then rejects. */
  register(): Promise<OpenWithStatus>
  /** Removes our entries; a missing key or value is not a failure. Rejects if entry 1 is still there. */
  unregister(): Promise<OpenWithStatus>
}

export function createOpenWith(deps: {
  exe: string
  root: string
  /** False in a non-packaged app outside test mode: no reg.exe call at all. */
  available: boolean
  run: RegRunner
  exportKey(key: string): Promise<string | null>
  log: Log
}): OpenWith {
  const { exe, root, available, run, log } = deps
  const commandKey = `${root}\\${PROG_ID}\\shell\\open\\command`

  const status = async (): Promise<OpenWithStatus> => {
    if (!available) return { available: false, state: 'not-registered' }
    const text = await deps.exportKey(commandKey)
    const command = text === null ? null : parseExportedCommand(text)
    if (command === null) return { available: true, state: 'not-registered' }
    // Windows paths compare without case.
    const same = command.toLowerCase() === commandFor(exe).toLowerCase()
    return { available: true, state: same ? 'registered' : 'other-location' }
  }

  /** Runs every list, ignoring failures (a missing key or value makes reg delete exit 1). */
  const deleteAll = async (): Promise<void> => {
    for (const args of openWithCommands(exe, root, 'unregister')) {
      try {
        await run(args)
      } catch {
        // Keep going: the other deletes must still run.
      }
    }
  }

  const unavailable = (action: RegAction): Promise<never> =>
    Promise.reject(new Error(`${action}: Open with is available in the packaged app only.`))

  return {
    status,
    async register() {
      if (!available) return unavailable('register')
      const steps = openWithCommands(exe, root, 'register')
      for (const [index, args] of steps.entries()) {
        let code: number
        try {
          code = (await run(args)).code
        } catch {
          code = -1
        }
        if (code !== 0) {
          log.warn(`[open-with] register: failed (step ${index + 1})`)
          await deleteAll()
          throw new Error(`register: step ${index + 1} failed.`)
        }
      }
      log.info('[open-with] register: ok')
      return status()
    },
    async unregister() {
      if (!available) return unavailable('unregister')
      await deleteAll()
      const after = await status()
      if (after.state !== 'not-registered') {
        log.warn('[open-with] unregister: failed')
        throw new Error('unregister: the entries are still there.')
      }
      log.info('[open-with] unregister: ok')
      return after
    }
  }
}

/**
 * Test mode only (e2e AC-5): makes one reg.exe call fail. `set(step)` arms it for the next
 * register or unregister (`startAction`): its step-th call (1-based) returns exit code 1 without
 * running; every other call runs for real.
 */
export function createRegFailureSwitch(run: RegRunner): {
  run: RegRunner
  set(step: number | null): void
  startAction(): void
} {
  let pending: number | null = null
  let armed: number | null = null
  let calls = 0
  return {
    run: (args) => {
      if (armed !== null) {
        calls += 1
        if (calls === armed) {
          armed = null
          return Promise.resolve({ code: 1, stdout: '' })
        }
      }
      return run(args)
    },
    set: (step) => {
      pending = typeof step === 'number' && Number.isInteger(step) && step > 0 ? step : null
    },
    startAction: () => {
      armed = pending
      pending = null
      calls = 0
    }
  }
}
