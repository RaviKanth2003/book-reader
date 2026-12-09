// Helpers for F-017's e2e: the Export button, main's save-dialog test hooks, and the file written.
// e2e code has no DOM types: page-side code is a string, or reads through globalThis.
//
// The UI's test contract (the builder must give the elements these names):
//   button "Export highlights to Markdown"   in the panel header (aria-label); when there is nothing
//        to export it is disabled and its title/tooltip reads "No highlights to export"
//        (found by aria-label or by that title)

//   toasts                                   [data-testid="toast"] p, as F-001's stack
import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { readFile, readdir } from 'node:fs/promises'
import type { MainTestHook } from '../../src/shared/e2e'
import { panel } from './highlights-panel'

type MainHost = { __bookReaderMainTest: MainTestHook }

export const EXPORT_LABEL = 'Export highlights to Markdown'
export const EXPORT_DISABLED_TOOLTIP = 'No highlights to export'

/** The panel's Export button (enabled or disabled). */
export const exportButton = (window: Page): Locator =>
  panel(window).locator(`button[aria-label="${EXPORT_LABEL}"], button[title="${EXPORT_DISABLED_TOOLTIP}"]`)

export const savedToast = (count: number, fileName: string): string =>
  `Saved ${count} ${count === 1 ? 'highlight' : 'highlights'} to "${fileName}".`
export const failedToast = (fileName: string, reasonSentence: string): string =>
  `Couldn't save "${fileName}". ${reasonSentence}`
export const FOLDER_NOT_WRITABLE = "The folder couldn't be written to."

/** Main's next save dialog answers `path` (null: cancelled) without being shown. */
export function setNextSavePath(app: ElectronApplication, path: string | null): Promise<void> {
  return app.evaluate((_electron, answer) => {
    ;(globalThis as unknown as MainHost).__bookReaderMainTest.setNextSavePath(answer)
  }, path)
}

/** The `defaultPath` the last save dialog got, or null while none was opened. */
export function lastSaveDialog(app: ElectronApplication): Promise<{ defaultPath: string } | null> {
  return app.evaluate(() => (globalThis as unknown as MainHost).__bookReaderMainTest.lastSaveDialog())
}

/** The user's Documents folder as main sees it. */
export function documentsFolder(app: ElectronApplication): Promise<string> {
  return app.evaluate(({ app: electronApp }) => electronApp.getPath('documents'))
}

/** The bytes of a file written by an export (a Buffer, so the BOM and line ends can be checked). */
export function readBytes(path: string): Promise<Buffer> {
  return readFile(path)
}

/** The names in a folder (sorted), or [] while it doesn't exist. */
export async function folderListing(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder)).sort()
  } catch {
    return []
  }
}

/** The text of every toast now in the stack. */
export function toasts(window: Page): Promise<string[]> {
  return window.evaluate(
    `Array.from(document.querySelectorAll('[data-testid="toast"] p')).map((p) => p.textContent || '')`
  ) as Promise<string[]>
}

/** Waits for a toast with exactly this text. */
export async function expectToast(window: Page, text: string): Promise<void> {
  await expect.poll(() => toasts(window), { timeout: 15_000 }).toContain(text)
}

/** window.bookReader.exportHighlights(...) straight through the preload; resolves with the error name or the result. */
export function exportViaPreload(
  window: Page,
  fileName: unknown,
  markdown: unknown
): Promise<{ rejected: true; name: string } | { rejected: false; value: unknown }> {
  return window.evaluate(
    async ({ name, text }) => {
      const api = (globalThis as unknown as {
        bookReader: { exportHighlights(f: unknown, m: unknown): Promise<unknown> }
      }).bookReader
      try {
        return { rejected: false as const, value: await api.exportHighlights(name, text) }
      } catch (error) {
        return { rejected: true as const, name: error instanceof Error ? error.name : 'unknown' }
      }
    },
    { name: fileName, text: markdown }
  )
}

/** ADV-13: the export toast's button. */
export const SHOW_IN_FOLDER = 'Show in folder'

/**
 * ADV-13: replaces `shell.showItemInFolder` in main, so no Explorer window opens; the recorder keeps
 * every path it was given (`shownInFolder`). Calling it again clears the recorder.
 */
export async function stubShowItemInFolder(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const state = globalThis as unknown as { __shownInFolder?: string[] }
    state.__shownInFolder = []
    ;(shell as unknown as { showItemInFolder: unknown }).showItemInFolder = (path: string) => {
      state.__shownInFolder?.push(String(path))
    }
  })
}

/** Every path `shell.showItemInFolder` got since the last stub call. */
export function shownInFolder(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(
    () => ((globalThis as unknown as { __shownInFolder?: string[] }).__shownInFolder ?? []) as string[]
  )
}

/** window.bookReader.showExportInFolder(arg) from page script (as a compromised page would); false when it isn't there. */
export function showInFolderViaPreload(window: Page, arg: unknown): Promise<unknown> {
  return window.evaluate(async (input) => {
    const api = (globalThis as unknown as { bookReader: { showExportInFolder?(id: unknown): Promise<unknown> } }).bookReader
    if (typeof api.showExportInFolder !== 'function') return 'missing'
    try {
      return await api.showExportInFolder(input)
    } catch {
      return 'rejected'
    }
  }, arg)
}
