// The advisor's toolkit (.claude/agents/advisor.md). Everything the advisor needs to start the
// app, give it books and answer its file dialogs, so it never has to read the project's code.
// Walk files live in .advisor/walks/*.walk.ts and import from '../kit/advisor-kit'.
import type { ElectronApplication, Page } from '@playwright/test'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { launchApp, type LaunchedApp } from '../../e2e/helpers/launch'
import {
  linkOrCopy,
  makeLibraryFolder,
  setFolderDialogResult,
  waitForAllCovers,
  type LibraryFolderFixture
} from '../../e2e/helpers/library'
import { stubOpenDialog } from '../../e2e/helpers/dialog'
import {
  expectDialogDrawn,
  expectDialogOpen,
  linkDialogState,
  openedUrls,
  sendLinkDialogInput,
  stubOpenExternal
} from '../../e2e/helpers/links'
import { generated } from '../../e2e/helpers/fixtures'
import { setContentSize } from '../../e2e/helpers/book-spread'

export type { LaunchedApp, LibraryFolderFixture }
export { waitForAllCovers }

export const ROOT = resolve(__dirname, '..')
export const SHOTS = join(ROOT, 'shots')
export const LOGS = join(ROOT, 'logs')
mkdirSync(SHOTS, { recursive: true })
mkdirSync(LOGS, { recursive: true })

// ---- starting the app ------------------------------------------------------------------

/**
 * Starts the built app in test mode: its window is invisible and never takes focus, so the
 * learner can keep working. Fresh temporary user data unless `userDataDir` is given.
 * `pdf`: a PDF path passed on the command line, like "Open with" or a double-click.
 * Always `await app.close({ keepUserData })` in a `finally`.
 */
export function startApp(options: { userDataDir?: string; pdf?: string } = {}): Promise<LaunchedApp> {
  return launchApp({
    reload: false,
    ...(options.userDataDir === undefined ? {} : { userDataDir: options.userDataDir }),
    args: options.pdf === undefined ? [] : [options.pdf]
  })
}

/** Sets the window's inner size, e.g. 640 x 480 (small) or 1600 x 900 (large). */
export function setSize(app: ElectronApplication, width: number, height: number): Promise<void> {
  return setContentSize(app, width, height)
}

// ---- answering the app's dialogs (the reader's choice in a Windows file dialog) -------

/** The next "choose a folder" dialog answers `dir` (null = the reader cancels). */
export function answerFolderDialog(app: ElectronApplication, dir: string | null): Promise<void> {
  return setFolderDialogResult(app, dir)
}

/** The next "open a file" dialog answers `path` (null = the reader cancels). */
export function answerOpenDialog(app: ElectronApplication, path: string | null): Promise<void> {
  return stubOpenDialog(app, path)
}

/**
 * The app's "Open this web link?" question is a view inside the app window (F-028). Call this
 * BEFORE clicking a web link: it stops the browser from really opening, then answers the question
 * as soon as it shows (up to 15 s): 'open' clicks Open (the URL is only recorded, see
 * `linkQuestions`), 'cancel' clicks Cancel. It returns once armed, so click the link right after.
 */
export async function answerLinkQuestion(app: ElectronApplication, answer: 'open' | 'cancel'): Promise<void> {
  await stubOpenExternal(app)
  void (async () => {
    await expectDialogOpen(app)
    // The app ignores "Open" for 300 ms after the question is drawn (OPEN_GUARD_MS), so a click
    // sent at once is dropped. Wait until it is drawn, then past the guard (the e2e waits 400 ms).
    if (answer === 'open') {
      await expectDialogDrawn(app)
      await new Promise((r) => setTimeout(r, 400))
    }
    await sendLinkDialogInput(app, answer === 'open' ? 'click-open' : 'click-cancel')
  })().catch(() => undefined) // no question shown: nothing to answer, the walk's screenshots show why
}

/** What the link question shows now (open, address) and which URLs the app tried to open. */
export async function linkQuestions(
  app: ElectronApplication
): Promise<{ question: { open: boolean; url: string | null }; opened: string[] }> {
  const { open, url } = await linkDialogState(app)
  return { question: { open, url }, opened: await openedUrls(app) }
}

// ---- books -------------------------------------------------------------------------------

const BOOKS = resolve(ROOT, '..', 'test-fixtures', 'books')

/** The reader's real books (file names). Never open them with Read; the app may load them. */
export const realBookNames = (): string[] => readdirSync(BOOKS).filter((n) => /\.pdf$/i.test(n))
export const realBook = (name: string): string => join(BOOKS, name)

/** Made-up test files for unusual cases (pass a name to `generatedBook`). */
export const GENERATED = {
  'scanned.pdf': 'scanned pages (images only, no text layer)',
  'mixed-scanned.pdf': 'some text pages, some scanned pages',
  'two-up-scan.pdf': 'scans with two book pages per PDF page',
  'rtl.pdf': 'Hebrew, right-to-left',
  'cjk.pdf': 'Chinese/Japanese/Korean text',
  'outline.pdf': 'has a table of contents',
  'links.pdf': 'internal links and web links',
  'highlight-text.pdf': 'plain text pages, good for highlighting',
  'mixed-sizes.pdf': 'pages of different sizes',
  'rotated.pdf': 'rotated pages',
  'one-page.pdf': 'a single page',
  'two-pages.pdf': 'two pages',
  'non-embedded-fonts.pdf': 'fonts not embedded',
  'password.pdf': 'needs a password to open',
  'owner-password.pdf': 'opens, but has editing restrictions',
  'corrupt.pdf': 'a damaged PDF',
  'broken-page.pdf': 'one page cannot be drawn',
  'not-a-pdf.pdf': 'not a PDF at all, despite its name',
  'scripted.pdf': 'contains JavaScript (must not run)'
} as const
export const generatedBook = (name: keyof typeof GENERATED): string => generated(name)

/** A temporary library folder with the real books (all, or the named ones) plus generated ones. */
export async function makeLibrary(
  names?: string[],
  extras: Array<keyof typeof GENERATED> = []
): Promise<LibraryFolderFixture> {
  const folder = await makeLibraryFolder({})
  for (const name of names ?? realBookNames()) await linkOrCopy(realBook(name), folder.path(name))
  for (const name of extras) await folder.put(name, generated(name))
  return folder
}

// ---- looking and noting --------------------------------------------------------------------

export function note(flow: string, text: string): void {
  appendFileSync(join(LOGS, `${flow}.log`), text + '\n', 'utf8')
  console.log(`[${flow}] ${text}`)
}
export function resetLog(flow: string): void {
  writeFileSync(join(LOGS, `${flow}.log`), '', 'utf8')
}

/**
 * Screenshot budget (process report R10). Env `ADVISOR_SHOTS` sets the limit: 20 (default) for a
 * free pass, 12 for a click-through module. The count lives in `.advisor/logs/shot-count.json` so
 * it spans the walk files of one run; it starts again when that file is older than 2 hours.
 */
const SHOT_COUNT_FILE = join(LOGS, 'shot-count.json')
function countShot(): void {
  const limit = Number(process.env.ADVISOR_SHOTS) > 0 ? Number(process.env.ADVISOR_SHOTS) : 20
  let used = 0
  try {
    if (existsSync(SHOT_COUNT_FILE) && Date.now() - statSync(SHOT_COUNT_FILE).mtimeMs < 2 * 3600_000) {
      used = Number((JSON.parse(readFileSync(SHOT_COUNT_FILE, 'utf8')) as { count?: number }).count) || 0
    }
  } catch {
    used = 0
  }
  if (used >= limit) throw new Error(`screenshot budget used (${used})`)
  writeFileSync(SHOT_COUNT_FILE, JSON.stringify({ count: used + 1 }), 'utf8')
}

/**
 * Saves `.advisor/shots/<flow>-<name>.png` and writes the focused element and (unless
 * `aria` is false) the screen's accessibility tree (what a screen reader would read: roles,
 * names, states) into `.advisor/logs/<flow>.log`. Use the tree to find buttons by role/name.
 * Throws `screenshot budget used (N)` once the budget is spent (see above).
 */
export async function shot(window: Page, flow: string, name: string, aria = true): Promise<void> {
  countShot()
  await window.screenshot({ path: join(SHOTS, `${flow}-${name}.png`) })
  const focus = await focused(window)
  let snap = ''
  if (aria) {
    try {
      snap = await window.locator('body').ariaSnapshot()
    } catch (e) {
      snap = 'aria failed: ' + String(e)
    }
  }
  note(flow, `--- ${name} | focus: ${focus}\n${snap}`)
}

/** What has keyboard focus: tag plus its label or text. */
export function focused(window: Page): Promise<string> {
  return window.evaluate(`(() => { const a = document.activeElement; if (!a) return 'none';
    return a.tagName + ' ' + (a.getAttribute('aria-label') || (a.textContent || '').trim().slice(0, 40)) })()`) as Promise<string>
}

/** Presses Tab `count` times and logs the focus order. */
export async function tabOrder(window: Page, flow: string, label: string, count = 14): Promise<void> {
  const order: string[] = []
  for (let i = 0; i < count; i++) {
    await window.keyboard.press('Tab')
    order.push(await focused(window))
  }
  note(flow, `TAB ORDER ${label}: ` + order.join(' | '))
}

export const pause = (window: Page, ms: number): Promise<void> => window.waitForTimeout(ms)

/** Runs `fn` and logs how long it took, like a reader waiting. */
export async function timed<T>(flow: string, what: string, fn: () => Promise<T>): Promise<T> {
  const start = Date.now()
  try {
    return await fn()
  } finally {
    note(flow, `TIME ${what}: ${Date.now() - start} ms`)
  }
}
