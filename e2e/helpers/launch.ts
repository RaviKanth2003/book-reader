import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { spawn } from 'node:child_process'
import { access, mkdir, readFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { MainTestHook, RequestLogSnapshot } from '../../src/shared/e2e'

export interface ConsoleRecord {
  source: 'main' | 'renderer'
  type: string
  text: string
}

function appEnv(testMode: boolean, extra: Record<string, string> = {}): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && name !== 'BOOK_READER_E2E') env[name] = value
  }
  if (testMode) env['BOOK_READER_E2E'] = '1'
  return { ...env, ...extra }
}

export interface LaunchedApp {
  app: ElectronApplication
  window: Page
  /** Every console message (main, page, workers the page reports) and page error, in order. */
  messages: ConsoleRecord[]
  /** Text of every dialog the window opened. */
  dialogs: string[]
  /** The temporary --user-data-dir (a second launch must use the same one). */
  userDataDir: string
  /** Closes the app. Removes the user-data folder unless `keepUserData` (a test that relaunches). */
  close(options?: { keepUserData?: boolean }): Promise<void>
}

/** A new empty temporary user-data folder, for a test that writes files before launching. */
export function makeUserDataDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'book-reader-e2e-'))
}

/** The app's storage folder inside a user-data folder: `<userData>\BookReader` (F-023). */
export function storageFolder(userDataDir: string): string {
  return join(userDataDir, 'BookReader')
}

/** The text of `<userData>\BookReader\logs\main.log`, or '' while it doesn't exist yet. */
export async function logText(launched: Pick<LaunchedApp, 'userDataDir'>): Promise<string> {
  try {
    return await readFile(join(storageFolder(launched.userDataDir), 'logs', 'main.log'), 'utf8')
  } catch {
    return ''
  }
}

/** The lines of main.log that contain `text`. */
export async function logLines(
  launched: Pick<LaunchedApp, 'userDataDir'>,
  text: string
): Promise<string[]> {
  return (await logText(launched)).split(/\r?\n/).filter((line) => line.includes(text))
}

/** Writes settings.json with `ocr` when the file doesn't exist yet. */
async function seedOcrSetting(userDataDir: string, ocr: 'auto' | 'off'): Promise<void> {
  const file = join(storageFolder(userDataDir), 'settings.json')
  const exists = await access(file).then(
    () => true,
    () => false
  )
  if (exists) return
  await mkdir(storageFolder(userDataDir), { recursive: true })
  await writeFile(file, JSON.stringify({ schemaVersion: 1, ocr }), 'utf8')
}

/**
 * Starts the built app with a temporary user-data folder and BOOK_READER_E2E=1 (unless
 * `testMode` is false: then the variable is removed, like a normal run).
 * The device scale factor is 1 unless `args` sets its own.
 */
export async function launchApp({
  args = [],
  testMode = true,
  userDataDir: existingDir,
  reload = true,
  cwd,
  ocr,
  env: extraEnv
}: {
  args?: string[]
  testMode?: boolean
  /** Reuse a folder (a relaunch, or files written before launching) instead of a new one. */
  userDataDir?: string
  /** false: skip the initial reload, so startup toasts (queued before the page subscribed) stay. */
  reload?: boolean
  /** F-018: the app's working folder (a relative PDF argument is resolved against it). */
  cwd?: string
  /**
   * F-020: the `ocr` setting for this launch. Written to `settings.json` as `{ schemaVersion: 1, ocr }`
   * only when the folder has no settings.json yet (a relaunch keeps the reader's file). Not given:
   * nothing is written and the app's own default applies.
   */
  ocr?: 'auto' | 'off'
  /** F-031: extra environment values for the app (AC-4's BOOK_READER_E2E_RESTORE_FAIL). */
  env?: Record<string, string>
} = {}): Promise<LaunchedApp> {
  const userDataDir = existingDir ?? (await makeUserDataDir())
  if (ocr !== undefined) await seedOcrSetting(userDataDir, ocr)
  const flags = args.some((arg) => arg.startsWith('--force-device-scale-factor'))
    ? args
    : ['--force-device-scale-factor=1', ...args]
  const app = await electron.launch({
    args: [resolve(__dirname, '..', '..'), `--user-data-dir=${userDataDir}`, ...flags],
    env: appEnv(testMode, extraEnv),
    ...(cwd === undefined ? {} : { cwd })
  })
  const messages: ConsoleRecord[] = []
  const dialogs: string[] = []

  app.on('console', (msg) => messages.push({ source: 'main', type: msg.type(), text: msg.text() }))
  const window = await app.firstWindow()
  window.on('console', (msg) =>
    messages.push({ source: 'renderer', type: msg.type(), text: msg.text() })
  )
  window.on('pageerror', (error) =>
    messages.push({ source: 'renderer', type: 'error', text: error.message })
  )
  window.on('dialog', (dialog) => {
    dialogs.push(dialog.message())
    void dialog.dismiss()
  })
  // Reload so every message of a full page load is captured. First let the first load finish its
  // startup: a reload while one of its IPC calls is still in main disposes the frame the answer
  // goes to, and Electron logs "Render frame was disposed before the request completed" in main
  // (seen under load in F008_AC1_dragAndHighlightButton_ltr). The page has started up once the
  // test hook exists (test mode) and React has drawn the first screen.
  if (reload) {
    await window.waitForLoadState('load')
    await window
      .waitForFunction(
        (hook) => {
          const page = globalThis as unknown as {
            document: { getElementById(id: string): { childElementCount: number } | null }
          }
          const drawn = (page.document.getElementById('root')?.childElementCount ?? 0) > 0
          return drawn && (!hook || '__bookReaderTest' in globalThis)
        },
        testMode,
        { timeout: 10_000 }
      )
      .catch(() => undefined) // a page that never gets there is the test's to report, after the reload
    await window.reload()
  }
  await window.waitForLoadState('load')

  return {
    app,
    window,
    messages,
    dialogs,
    userDataDir,
    close: async (closeOptions = {}) => {
      // The app may already be gone (a test that made it quit).
      await app.close().catch(() => undefined)
      if (closeOptions.keepUserData !== true) await rm(userDataDir, { recursive: true, force: true })
    }
  }
}

/**
 * Starts a second Electron process with the same user-data folder (so the single-instance lock
 * hands `args` to the running app) and BOOK_READER_E2E=1, and waits for it to exit with code 0.
 */
export async function secondLaunch(launched: LaunchedApp, args: string[]): Promise<void> {
  const electronPath = createRequire(__filename)('electron') as unknown as string
  const exitCode = await new Promise<number | null>((resolveExit, reject) => {
    const child = spawn(
      electronPath,
      [resolve(__dirname, '..', '..'), `--user-data-dir=${launched.userDataDir}`, ...args],
      { env: appEnv(true), stdio: 'ignore' }
    )
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('the second process did not exit within 10 s'))
    }, 10_000)
    child.on('exit', (code) => {
      clearTimeout(timer)
      resolveExit(code)
    })
    child.on('error', reject)
  })
  if (exitCode !== 0) throw new Error(`the second process exited with code ${String(exitCode)}`)
}

/** Opens the render harness page and waits until `window.__renderHarness` exists. */
export async function openHarness(window: Page): Promise<void> {
  await window.evaluate("location.hash = '#render-harness'")
  // A function predicate, not a string: Playwright evaluates a string predicate with eval in
  // the page, which the app's CSP (no 'unsafe-eval') blocks.
  await window.waitForFunction(() =>
    Boolean((globalThis as unknown as { __renderHarness?: unknown }).__renderHarness)
  )
}

/** The main process's request log (blocked and allowed URLs). */
export function requests(app: ElectronApplication): Promise<RequestLogSnapshot> {
  return app.evaluate(() => {
    const hook = (globalThis as unknown as { __bookReaderMainTest: MainTestHook })
      .__bookReaderMainTest
    return hook.requests()
  })
}

/** The messages whose text contains any of the words, ignoring case. */
export function messagesMentioning(messages: ConsoleRecord[], words: string[]): ConsoleRecord[] {
  return messages.filter((m) => words.some((w) => m.text.toLowerCase().includes(w.toLowerCase())))
}
