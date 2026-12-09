// Helpers for F-023's specs: saved files, window bounds, toasts and crashes.
// e2e code has no DOM types: page-side code reads `bookReader` through globalThis.
import { expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { requests, storageFolder } from './launch'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

interface SavedApi {
  getSaved(file: string): Promise<{ data: Record<string, unknown>; readOnly: boolean }>
  patchSaved(
    file: string,
    changes: Record<string, unknown>
  ): Promise<{ data: Record<string, unknown>; readOnly: boolean }>
  log(level: string, message: string): void
}
type SavedHost = { bookReader: SavedApi }

/** `window.bookReader.getSaved(file)` from the page. */
export function getSaved(
  window: Page,
  file: string
): Promise<{ data: Record<string, unknown>; readOnly: boolean }> {
  return window.evaluate((name) => (globalThis as unknown as SavedHost).bookReader.getSaved(name), file)
}

/** Two `patchSaved` calls started back to back (no await between), then both awaited. */
export function patchTwiceAtOnce(
  window: Page,
  file: string,
  first: Record<string, unknown>,
  second: Record<string, unknown>
): Promise<void> {
  return window.evaluate(
    async ({ name, a, b }) => {
      const api = (globalThis as unknown as SavedHost).bookReader
      const one = api.patchSaved(name, a)
      const two = api.patchSaved(name, b)
      await Promise.all([one, two])
    },
    { name: file, a: first, b: second }
  )
}

/** `window.bookReader.log(level, message)` from the page. */
export function pageLog(window: Page, level: string, message: string): Promise<void> {
  return window.evaluate(
    ({ l, m }) => (globalThis as unknown as SavedHost).bookReader.log(l, m),
    { l: level, m: message }
  )
}

/** Writes `<userData>\BookReader\<name>` before a launch. */
export async function writeStorageFile(userDataDir: string, name: string, text: string): Promise<void> {
  const dir = storageFolder(userDataDir)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, name), text, 'utf8')
}

/** The main window's outer bounds and maximized state. */
export function windowState(app: ElectronApplication): Promise<Rect & { maximized: boolean }> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) throw new Error('no window')
    return { ...win.getBounds(), maximized: win.isMaximized() }
  })
}

export function setWindowBounds(app: ElectronApplication, bounds: Rect): Promise<void> {
  return app.evaluate(({ BrowserWindow }, rect) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) throw new Error('no window')
    win.setBounds(rect)
  }, bounds)
}

export function maximizeWindow(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.maximize()
  })
}

export function unmaximizeWindow(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.unmaximize()
  })
}

export function primaryWorkArea(app: ElectronApplication): Promise<Rect> {
  return app.evaluate(({ screen }) => ({ ...screen.getPrimaryDisplay().workArea }))
}

/**
 * The window size AC-2 and AC-4 expect: `wanted` shrunk to the work area, never below 640 x 480,
 * centered on it (the position is within 1 px: rounding may differ).
 */
export function expectedPlacement(area: Rect, wanted: { width: number; height: number }): Rect {
  const width = Math.max(640, Math.min(wanted.width, area.width))
  const height = Math.max(480, Math.min(wanted.height, area.height))
  return {
    x: area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
    width,
    height
  }
}

/** Fails unless every field is within `tolerance` of the expected one. */
export function expectRectClose(actual: Rect, expected: Rect, tolerance = 1): void {
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(actual[key] - expected[key]), `${key}: ${actual[key]} vs ${expected[key]}`).toBeLessThanOrEqual(
      tolerance
    )
  }
}

/** The request-log check every F-023 e2e ends with: nothing was blocked (or exactly `allowed`). */
export async function expectBlocked(app: ElectronApplication, count = 0): Promise<void> {
  const { blocked } = await requests(app)
  expect(blocked).toHaveLength(count)
}

/** Toast texts read from main (works while the page is reloading or after a crash). */
export function toastTextsFromMain(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return []
    try {
      const texts: unknown = await win.webContents.executeJavaScript(
        `Array.from(document.querySelectorAll('[data-testid="toast"] p')).map((p) => p.textContent || '')`
      )
      return Array.isArray(texts) ? (texts as string[]) : []
    } catch {
      return []
    }
  })
}

/** Counts every finished page load of the main window from now on (read with `loadCount`). */
export function watchLoads(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) throw new Error('no window')
    const state = globalThis as unknown as { __loads?: number }
    state.__loads = 0
    win.webContents.on('did-finish-load', () => {
      state.__loads = (state.__loads ?? 0) + 1
    })
  })
}

export function loadCount(app: ElectronApplication): Promise<number> {
  return app.evaluate(() => (globalThis as unknown as { __loads?: number }).__loads ?? 0)
}

export function crashRenderer(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.forcefullyCrashRenderer()
  })
}

export interface RecordedMessageBox {
  type?: string
  message?: string
  buttons?: string[]
  defaultId?: number
  cancelId?: number
}

/**
 * Replaces `dialog.showMessageBox` in main. The stub records a JSON copy of the options (the 2nd
 * argument when the 1st is a window) and answers only when the test calls `answerMessageBox`,
 * so a test can look at the app before the reader "clicks".
 */
export async function stubMessageBox(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ dialog }) => {
    const state = globalThis as unknown as {
      __boxCalls?: unknown[]
      __boxAnswer?: (result: { response: number; checkboxChecked: boolean }) => void
    }
    state.__boxCalls = []
    const stub = (...args: unknown[]) => {
      const options = args.length > 1 ? args[1] : args[0]
      state.__boxCalls?.push(JSON.parse(JSON.stringify(options ?? null)))
      return new Promise((resolve) => {
        state.__boxAnswer = resolve
      })
    }
    ;(dialog as unknown as { showMessageBox: unknown }).showMessageBox = stub
  })
}

export function messageBoxCalls(app: ElectronApplication): Promise<RecordedMessageBox[]> {
  return app.evaluate(
    () =>
      ((globalThis as unknown as { __boxCalls?: RecordedMessageBox[] }).__boxCalls ??
        []) as RecordedMessageBox[]
  )
}

/** The reader clicks the button at index `response` of the stubbed message box. */
export function answerMessageBox(app: ElectronApplication, response: number): Promise<void> {
  return app.evaluate((_electron, index) => {
    const state = globalThis as unknown as {
      __boxAnswer?: (result: { response: number; checkboxChecked: boolean }) => void
    }
    if (!state.__boxAnswer) throw new Error('no message box is waiting')
    state.__boxAnswer({ response: index, checkboxChecked: false })
  }, response)
}
