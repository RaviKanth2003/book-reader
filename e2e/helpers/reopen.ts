// Helpers for F-026's e2e: kill the app, read session.json, copy books, watch the first paint.
// e2e code has no DOM types: page-side code is a string.
import type { ElectronApplication, Page } from '@playwright/test'
import { copyFile, mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { storageFolder } from './launch'

/** Kills the app process (no `beforeunload`, no quit handlers) and waits until it is gone. */
export async function killApp(app: ElectronApplication): Promise<void> {
  const child = app.process()
  const exited = new Promise<void>((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve()
    else child.once('exit', () => resolve())
  })
  child.kill()
  await exited
}

/** `<userData>\BookReader\session.json` as an object, or null while it doesn't exist. */
export async function readSession(userDataDir: string): Promise<Record<string, unknown> | null> {
  try {
    const text = await readFile(join(storageFolder(userDataDir), 'session.json'), 'utf8')
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return null
  }
}

/** `lastBook` of session.json (undefined when there is no file or no such key). */
export async function readLastBook(userDataDir: string): Promise<unknown> {
  return (await readSession(userDataDir))?.['lastBook']
}

/**
 * Copies `source` to `<new temp folder>\<name>` (the test hook allows a .pdf there, and the test
 * may delete or replace it). Returns the folder (to remove afterwards) and the file's path.
 */
export async function copyToTemp(
  source: string,
  name: string
): Promise<{ dir: string; path: string }> {
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-reopen-'))
  const path = join(dir, name)
  await copyFile(source, path)
  return { dir, path }
}

/**
 * From the next page load on (it runs before the app's scripts), records whether the empty
 * state's heading ("Pick a book to start reading") was ever in the page, and every loading
 * indicator text. Install it, then `window.reload()`.
 */
export async function watchEmptyStateFromStart(window: Page): Promise<void> {
  await window.addInitScript(`(() => {
    const state = { emptySeen: false, loadingSeen: [] }
    window.__startWatch = state
    const record = () => {
      const text = document.body ? document.body.textContent || '' : ''
      if (text.includes('Pick a book to start reading')) state.emptySeen = true
      const el = document.querySelector('[data-testid="loading-indicator"]')
      if (el) state.loadingSeen.push(el.textContent || '')
    }
    new MutationObserver(record).observe(document, {
      subtree: true, childList: true, characterData: true
    })
    record()
  })()`)
}

/** What `watchEmptyStateFromStart` recorded in the current page. */
export function startWatch(window: Page): Promise<{ emptySeen: boolean; loadingSeen: string[] }> {
  return window.evaluate(
    `window.__startWatch || { emptySeen: false, loadingSeen: [] }`
  ) as Promise<{ emptySeen: boolean; loadingSeen: string[] }>
}
