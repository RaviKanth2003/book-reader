import { expect, test, type Page } from '@playwright/test'
import { copyFile, mkdtemp, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, win32 } from 'node:path'
import { expectNoPageErrors } from './helpers/book-spread'
import {
  EXPORT_DISABLED_TOOLTIP,
  EXPORT_LABEL,
  FOLDER_NOT_WRITABLE,
  documentsFolder,
  exportButton,
  exportViaPreload,
  expectToast,
  failedToast,
  folderListing,
  lastSaveDialog,
  readBytes,
  SHOW_IN_FOLDER,
  savedToast,
  setNextSavePath,
  showInFolderViaPreload,
  shownInFolder,
  stubShowItemInFolder,
  toasts
} from './helpers/export'
import { book, generated } from './helpers/fixtures'
import { sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { DEEP_WORK, EFFECTIVE_JAVA, JAVA_PRECISELY, openPanel, panel, rowDeleteOf } from './helpers/highlights-panel'
import { logLines, logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import { getHighlights } from './helpers/highlights'
import { escapeMarkdown } from '../src/renderer/src/lib/highlights-markdown'
import { expectedTitleOf } from './helpers/titles'
import { highlightSession, openBookAt } from './helpers/text-highlighter'
import { THEME_NAMES, chooseTheme, expectThemeApplied } from './helpers/themes'

// The heading and file name use the book's title as the app shows it (F-027), read from the real PDFs.
let EJ_TITLE = ''
let EJ_FILE = ''
let DW_TITLE = ''
let DW_FILE = ''
const fileNameOf = (title: string): string => `${title.replace(/[<>:"/\\|?*]/g, '_')} - highlights.md`

/** AC-1's three highlights, written out of order on purpose. */
function effectiveJavaItems(): unknown[] {
  const h13 = {
    ...sampleHighlight(1, 13),
    text: 'The highlighted text, with *stars* escaped.',
    color: 'sunny',
    note: 'First line of the note\nsecond line of the note'
  }
  const a22 = {
    id: '00000000-0000-4000-8000-000000000002',
    createdAt: '2026-11-20T10:00:00.000Z',
    kind: 'area',
    page: 22,
    rects: [[80, 300, 230, 380]],
    color: 'mint'
  }
  const h30 = { ...sampleHighlight(3, 30), text: 'Another highlighted text.', color: 'sky' }
  return [h30, a22, h13]
}

const expectedEj = (): string => [
  `# ${escapeMarkdown(EJ_TITLE)}`,
  '',
  '3 highlights, exported from Book Reader on 2026-11-21.',
  '',
  '## xii · page 13',
  '',
  '> The highlighted text, with \\*stars\\* escaped.',
  '',
  '*Sunny* — First line of the note\\',
  'second line of the note',
  '',
  '## 1 · page 22',
  '',
  '> *Area highlight*',
  '',
  '*Mint*',
  '',
  '## 9 · page 30',
  '',
  '> Another highlighted text.',
  '',
  '*Sky*',
  ''
].join('\n')

/** A midday local time: the same local date in every time zone. */
async function fixTheDate(window: Page): Promise<void> {
  await window.clock.setFixedTime(new Date(2026, 10, 21, 12, 0, 0))
}

/** Compares paths the way Windows does. */
const samePath = (a: string, b: string): boolean => win32.normalize(a).toLowerCase() === win32.normalize(b).toLowerCase()

test.describe('export highlights', () => {
  const session = highlightSession()
  test.beforeAll(async () => {
    EJ_TITLE = await expectedTitleOf(book(EFFECTIVE_JAVA))
    DW_TITLE = await expectedTitleOf(book(DEEP_WORK))
    EJ_FILE = fileNameOf(EJ_TITLE)
    DW_FILE = fileNameOf(DW_TITLE)
  })
  test.afterEach(() => session.cleanup())

  async function tempFolder(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'book-reader-f017-'))
    session.track(dir)
    return dir
  }

  async function finish(launched: LaunchedApp) {
    expect((await requests(launched.app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  }

  /** Launches with `items` saved for the real book, opens it and the panel. */
  async function openWithPanel(name: string, items: unknown[], count: number) {
    const path = book(name)
    const launched = await session.launch({ saved: { book: path, items } })
    await openBookAt(launched, path, { page: 1 })
    await openPanel(launched.window, 'button', count)
    return { launched, window: launched.window, path }
  }

  test('F017_AC1_exportFile', async () => {
    test.setTimeout(120_000)
    const { launched, window } = await openWithPanel(EFFECTIVE_JAVA, effectiveJavaItems(), 3)
    const out = await tempFolder()
    const target = join(out, EJ_FILE)
    await fixTheDate(window)

    const button = exportButton(window)
    await expect(button).toBeEnabled()
    await expect(button).toHaveAttribute('aria-label', EXPORT_LABEL)
    await setNextSavePath(launched.app, target)
    await button.click()

    // the dialog opened in Documents with the book's name
    await expectToast(window, savedToast(3, EJ_FILE))
    const first = await lastSaveDialog(launched.app)
    expect(first).not.toBeNull()
    expect(samePath(first!.defaultPath, join(await documentsFolder(launched.app), EJ_FILE))).toBe(true)

    // the file: byte for byte, UTF-8 without BOM, \n line ends
    const bytes = await readBytes(target)
    expect(bytes.equals(Buffer.from(expectedEj(), 'utf8'))).toBe(true)
    expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(false)
    expect(bytes.includes(0x0d)).toBe(false)
    expect(await folderListing(out)).toEqual([EJ_FILE])

    // a second export in the same session starts in the first one's folder (and replaces the file)
    await setNextSavePath(launched.app, target)
    await button.click()
    await expect.poll(async () => (await lastSaveDialog(launched.app))?.defaultPath).not.toBe(first!.defaultPath)
    const second = await lastSaveDialog(launched.app)
    expect(samePath(dirname(second!.defaultPath), out)).toBe(true)
    expect(basename(second!.defaultPath)).toBe(EJ_FILE)
    // main logs "saved" only after the file is written and renamed, so a second line means the second
    // write is over. The first export's toast has the same text, and the folder looks right before it starts.
    await expect.poll(async () => (await logLines(launched, '[export] saved')).length).toBe(2)
    expect((await readBytes(target)).equals(Buffer.from(expectedEj(), 'utf8'))).toBe(true)
    expect(await folderListing(out)).toEqual([EJ_FILE])
    await finish(launched)

    // DeepWork has no page labels: the heading reads "## Page 13"
    const deepItems = [{ ...sampleHighlight(5, 13), text: 'Deep text.' }]
    const deep = await openWithPanel(DEEP_WORK, deepItems, 1)
    await fixTheDate(deep.window)
    const deepTarget = join(out, DW_FILE)
    await setNextSavePath(deep.launched.app, deepTarget)
    await exportButton(deep.window).click()
    await expectToast(deep.window, savedToast(1, DW_FILE))
    expect((await readBytes(deepTarget)).toString('utf8')).toBe(
      [`# ${escapeMarkdown(DW_TITLE)}`, '', '1 highlight, exported from Book Reader on 2026-11-21.', '', '## Page 13', '', '> Deep text.', '', '*Sunny*', ''].join('\n')
    )
    await finish(deep.launched)
  })

  test('F017_AC3_disabledCancelFailure', async () => {
    test.setTimeout(180_000)
    // no highlights: disabled with the tooltip, and nothing is asked of main
    const empty = await openWithPanel(DEEP_WORK, [], 0)
    const emptyButton = exportButton(empty.window)
    await expect(emptyButton).toBeDisabled()
    await expect(emptyButton).toHaveAttribute('title', EXPORT_DISABLED_TOOLTIP)
    expect(await lastSaveDialog(empty.launched.app)).toBeNull()
    await finish(empty.launched)

    // a changed book (F-007 AC-4): disabled too
    const bookDir = await tempFolder()
    const javaPath = join(bookDir, JAVA_PRECISELY)
    await copyFile(book(JAVA_PRECISELY), javaPath)
    const dir = await makeUserDataDir()
    session.track(dir)
    await writeHighlightsFile(dir, javaPath, [1, 2, 3].map((n) => sampleHighlight(n, 10 * n)))
    await copyFile(generated('one-page.pdf'), javaPath)
    const changed = await session.launch({ userDataDir: dir })
    await openBookAt(changed, javaPath, { page: 1 })
    expect((await getHighlights(changed.window)).status).toBe('changed')
    await openPanel(changed.window, 'button')
    await expect(panel(changed.window)).toBeVisible()
    await expect(exportButton(changed.window)).toBeDisabled()
    await expect(exportButton(changed.window)).toHaveAttribute('title', EXPORT_DISABLED_TOOLTIP)
    await finish(changed)

    // with a highlight: cancel writes nothing and shows nothing; a missing folder fails cleanly
    const out = await tempFolder()
    const items = [{ ...sampleHighlight(1, 13), text: 'Deep text.' }]
    const { launched, window } = await openWithPanel(DEEP_WORK, items, 1)
    const button = exportButton(window)
    await expect(button).toBeEnabled()

    await setNextSavePath(launched.app, null)
    await button.click()
    await expect.poll(() => lastSaveDialog(launched.app), { timeout: 15_000 }).not.toBeNull()
    await window.waitForTimeout(700)
    expect(await toasts(window)).toEqual([])
    expect(await readdir(out)).toEqual([])

    const missing = join(out, 'no-such-folder', DW_FILE)
    await setNextSavePath(launched.app, missing)
    await button.click()
    await expectToast(window, failedToast(DW_FILE, FOLDER_NOT_WRITABLE))
    expect(await folderListing(out)).toEqual([])
    // the failure toast stays until dismissed
    await window.waitForTimeout(700)
    expect(await toasts(window)).toContain(failedToast(DW_FILE, FOLDER_NOT_WRITABLE))
    await finish(launched)
  })

  test('F017_AC4_badArgsAndLog', async () => {
    test.setTimeout(180_000)
    const note = 'secret-note-line-one\nsecret-note-line-two'
    const items = [{ ...sampleHighlight(1, 13), text: 'zebra-quartz-7', note }]
    const { launched, window } = await openWithPanel(DEEP_WORK, items, 1)

    // bad arguments through the preload: each rejects and no dialog opens
    const bad: Array<[string, unknown, unknown]> = [
      ['a number as the file name', 42, 'x'],
      ['an empty file name', '', 'x'],
      ['a forward slash', 'a/b.md', 'x'],
      ['a backslash', 'a\\b.md', 'x'],
      ['not .md', 'a.txt', 'x'],
      ['markdown that is not a string', 'a.md', 12345]
    ]
    for (const [label, name, markdown] of bad) {
      const result = await exportViaPreload(window, name, markdown)
      expect(result.rejected, label).toBe(true)
    }
    const tooLong = await window.evaluate(async () => {
      const api = (globalThis as unknown as { bookReader: { exportHighlights(f: string, m: string): Promise<unknown> } }).bookReader
      try {
        await api.exportHighlights('a.md', 'x'.repeat(50_000_001))
        return false
      } catch {
        return true
      }
    })
    expect(tooLong, 'markdown over 50,000,000 characters').toBe(true)
    await expect.poll(async () => (await logLines(launched, '[export] refused')).length, { timeout: 10_000 }).toBe(7)
    expect(await lastSaveDialog(launched.app)).toBeNull()

    // an export of the secret highlight: the log holds the file name, never the text, the note or the folder
    const out = await tempFolder()
    const target = join(out, DW_FILE)
    await setNextSavePath(launched.app, target)
    await exportButton(window).click()
    await expectToast(window, savedToast(1, DW_FILE))
    expect((await readBytes(target)).toString('utf8')).toContain('zebra-quartz-7')
    await expect.poll(async () => (await logLines(launched, DW_FILE)).length, { timeout: 10_000 }).toBeGreaterThan(0)
    // AC-4: the log holds the count too (one highlight was exported), on the line with the file name
    const savedLines = await logLines(launched, DW_FILE)
    expect(
      savedLines.some((line) => /\b1\b/.test(line.replace(/^\[[^\]]*\]/, '').split(DW_FILE).join(''))),
      `a log line with the file name and the count 1: ${JSON.stringify(savedLines)}`
    ).toBe(true)
    const log = await logText(launched)
    expect(log).not.toContain('zebra-quartz-7')
    expect(log).not.toContain('secret-note')
    expect(log).not.toContain(out)
    expect(log).not.toContain(basename(out))
    await finish(launched)
  })

  test('ADV13_toastShowsTheSavedFileInFolder', async () => {
    test.setTimeout(120_000)
    const { launched, window } = await openWithPanel(DEEP_WORK, [{ ...sampleHighlight(1, 13), text: 'Deep text.' }], 1)
    await stubShowItemInFolder(launched.app)
    const out = await tempFolder()
    const target = join(out, DW_FILE)
    await setNextSavePath(launched.app, target)
    await exportButton(window).click()
    await expectToast(window, savedToast(1, DW_FILE))

    // the saved toast's button shows the file main just wrote
    const toast = window.locator('[data-testid="toast"]').filter({ hasText: savedToast(1, DW_FILE) })
    const showButton = toast.getByRole('button', { name: SHOW_IN_FOLDER })
    await expect(showButton).toBeVisible()
    await showButton.click()
    await expect.poll(() => shownInFolder(launched.app), { timeout: 10_000 }).toHaveLength(1)
    expect(samePath((await shownInFolder(launched.app))[0]!, target)).toBe(true)

    // the page can't choose what to show: a made-up path or id is refused, Explorer isn't asked
    for (const madeUp of ['C:\\Windows\\System32\\cmd.exe', target, 9999, null]) {
      expect(await showInFolderViaPreload(window, madeUp), String(madeUp)).toBe(false)
    }
    expect(await shownInFolder(launched.app)).toHaveLength(1)
    await finish(launched)
  })

  test('ADV01_secondExportReplacesTheSavedToast', async () => {
    test.setTimeout(120_000)
    const items = [
      { ...sampleHighlight(1, 13), text: 'First text.' },
      { ...sampleHighlight(2, 14), text: 'Second text.' }
    ]
    const { launched, window } = await openWithPanel(DEEP_WORK, items, 2)
    const out = await tempFolder()
    await setNextSavePath(launched.app, join(out, DW_FILE))
    await exportButton(window).click()
    await expectToast(window, savedToast(2, DW_FILE))

    await rowDeleteOf(window, items[0]!.id).click()
    await expect(panel(window).getByTestId('panel-row')).toHaveCount(1)
    await setNextSavePath(launched.app, join(out, DW_FILE))
    await exportButton(window).click()
    await expectToast(window, savedToast(1, DW_FILE))

    // one saved toast: the second export replaced the first instead of stacking
    const saved = (await toasts(window)).filter((t) => t.startsWith('Saved '))
    expect(saved).toEqual([savedToast(1, DW_FILE)])
    await finish(launched)
  })

  test('ADV14_disabledExportLooksDisabledInEveryTheme', async () => {
    test.setTimeout(180_000)
    const opacityOf = (window: Page): Promise<number> =>
      window.evaluate(
        `(() => { const b = document.querySelector('[aria-label="${EXPORT_LABEL}"], button[title="${EXPORT_DISABLED_TOOLTIP}"]'); return b ? Number(getComputedStyle(b).opacity) : -1 })()`
      ) as Promise<number>
    const enabled = await openWithPanel(DEEP_WORK, [{ ...sampleHighlight(1, 13), text: 'Deep text.' }], 1)
    const disabled = await openWithPanel(DEEP_WORK, [], 0)
    await expect(exportButton(enabled.window)).toBeEnabled()
    await expect(exportButton(disabled.window)).toBeDisabled()
    for (const name of THEME_NAMES) {
      await chooseTheme(enabled.window, name)
      await chooseTheme(disabled.window, name)
      await expectThemeApplied(disabled.window, name)
      // the 100 ms fade of the opacity is over once the value stops changing
      await expect.poll(() => opacityOf(enabled.window), { message: `enabled opacity in ${name}` }).toBe(1)
      await expect
        .poll(async () => (await opacityOf(disabled.window)) < 0.6, { message: `disabled opacity in ${name}` })
        .toBe(true)
    }
    await finish(enabled.launched)
    await finish(disabled.launched)
  })
})
