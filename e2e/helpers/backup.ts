// Helpers for F-031's e2e: the "Your data" section of the Settings dialog, the saved files on disk,
// backup files, and waiting for the app to quit.
//
// The UI's test contract (the builder must give the elements these names):
//   group "Your data"                       in the Settings dialog (role group, accessible name), last group
//   buttons "Back up…" and "Restore…"       inside it (the real ellipsis character)
//   [data-testid="data-result"]             the result line under the buttons: its text is the message;
//        data-status="success" | "error"    (success: check icon, error: danger icon)
//   [data-testid="restore-confirm"]         the confirm native <dialog>: holds AC-2's sentence and the
//                                           counts line ("2 books, 5 highlights"), buttons
//                                           "Restore and restart" and "Cancel" (focused first)
//   toasts                                  [data-testid="toast"] p (as F-001's stack)
import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { storageFolder } from './launch'
import { settingsDialog } from './settings'

export const backUpButton = (window: Page): Locator =>
  settingsDialog(window).getByRole('group', { name: 'Your data', exact: true }).getByRole('button', { name: 'Back up…', exact: true })
export const restoreButton = (window: Page): Locator =>
  settingsDialog(window).getByRole('group', { name: 'Your data', exact: true }).getByRole('button', { name: 'Restore…', exact: true })
export const dataResult = (window: Page): Locator => window.locator('[data-testid="data-result"]')
export const restoreConfirm = (window: Page): Locator => window.locator('[data-testid="restore-confirm"]')
export const confirmButton = (window: Page): Locator =>
  restoreConfirm(window).getByRole('button', { name: 'Restore and restart', exact: true })
export const cancelButton = (window: Page): Locator =>
  restoreConfirm(window).getByRole('button', { name: 'Cancel', exact: true })

const NAME_PATTERN = /^(settings\.json|session\.json|titles\/titles\.json|(highlights|books)\/[0-9a-f]{32}\.json)$/

/** The saved files of a user-data folder in a backup's names (forward slashes) → their bytes (base64). */
export async function snapshotSaved(userDataDir: string): Promise<Record<string, string>> {
  const root = storageFolder(userDataDir)
  const result: Record<string, string> = {}
  const walk = async (folder: string, prefix: string): Promise<void> => {
    let names: string[]
    try {
      names = await readdir(folder)
    } catch {
      return
    }
    for (const name of names.sort()) {
      const relative = `${prefix}${name}`
      // The app writes through temporary files that vanish when renamed: a name listed a moment ago may be gone now.
      const info = await stat(join(folder, name)).catch(() => null)
      if (!info) continue
      if (info.isDirectory()) {
        if (['books', 'highlights', 'titles'].includes(relative)) await walk(join(folder, name), `${relative}/`)
      } else if (NAME_PATTERN.test(relative)) {
        const bytes = await readFile(join(folder, name)).catch(() => null)
        if (bytes) result[relative] = bytes.toString('base64')
      }
    }
  }
  await walk(root, '')
  return result
}

/** Waits until two snapshots 400 ms apart are the same (the app has finished writing), then returns it. */
export async function stableSnapshot(userDataDir: string): Promise<Record<string, string>> {
  let last = await snapshotSaved(userDataDir)
  for (let i = 0; i < 25; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 400))
    const next = await snapshotSaved(userDataDir)
    if (JSON.stringify(next) === JSON.stringify(last)) return next
    last = next
  }
  throw new Error('the saved files kept changing for 10 s')
}

/** The `before-restore-<YYYYMMDD-HHmmss>` folders of the storage folder. */
export async function setAsideFolders(userDataDir: string): Promise<string[]> {
  try {
    return (await readdir(storageFolder(userDataDir))).filter((n) => /^before-restore-\d{8}-\d{6}(-\d+)?$/.test(n)).sort()
  } catch {
    return []
  }
}

/** Every file of a set-aside folder: relative name (forward slashes) → bytes (base64). */
export async function snapshotSetAside(userDataDir: string, folder: string): Promise<Record<string, string>> {
  const root = join(storageFolder(userDataDir), folder)
  const result: Record<string, string> = {}
  const walk = async (current: string, prefix: string): Promise<void> => {
    for (const name of (await readdir(current)).sort()) {
      const info = await stat(join(current, name))
      if (info.isDirectory()) await walk(join(current, name), `${prefix}${name}/`)
      else result[`${prefix}${name}`] = (await readFile(join(current, name))).toString('base64')
    }
  }
  await walk(root, '')
  return result
}

/** The names in the storage folder itself (not below it). */
export async function storageListing(userDataDir: string): Promise<string[]> {
  try {
    return (await readdir(storageFolder(userDataDir))).sort()
  } catch {
    return []
  }
}

export interface BackupFile {
  format: number
  createdAt: string
  appVersion: string
  files: Record<string, Record<string, unknown>>
}

export async function readBackup(path: string): Promise<BackupFile> {
  return JSON.parse(await readFile(path, 'utf8')) as BackupFile
}

export async function writeBackupFile(path: string, backup: unknown): Promise<void> {
  await writeFile(path, JSON.stringify(backup), 'utf8')
}

/** A saved file written before a launch, folders included. `name` uses forward slashes. */
export async function writeSavedRaw(userDataDir: string, name: string, text: string): Promise<void> {
  const target = join(storageFolder(userDataDir), ...name.split('/'))
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, text, 'utf8')
}

/** A saved file of the storage folder, parsed (name with forward slashes), or null. */
export async function readSaved(userDataDir: string, name: string): Promise<Record<string, unknown> | null> {
  try {
    return JSON.parse(await readFile(join(storageFolder(userDataDir), ...name.split('/')), 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

/** `Book Reader backup YYYY-MM-DD.json` for today (local date). */
export function todayBackupName(): string {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `Book Reader backup ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** `28 November 2026, 14:05`: the backup's date in local time (AC-2). */
export function dateLabel(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const savedMessage = (fileName: string, books: number, highlights: number): string =>
  `Backed up ${books} ${books === 1 ? 'book' : 'books'} and ${highlights} ${highlights === 1 ? 'highlight' : 'highlights'} to "${fileName}".`

/** Resolves when the app's process has exited (a restore quits the app in test mode). */
export async function waitQuit(app: ElectronApplication, timeoutMs = 20_000): Promise<void> {
  const child = app.process()
  if (child.exitCode !== null || child.signalCode !== null) return
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`the app did not quit within ${timeoutMs} ms`)), timeoutMs)
    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

/** Checks the result line says exactly `text` with this status. */
export async function expectResult(window: Page, text: string, status: 'success' | 'error'): Promise<void> {
  await expect(dataResult(window)).toHaveText(text, { timeout: 15_000 })
  await expect(dataResult(window)).toHaveAttribute('data-status', status)
}
