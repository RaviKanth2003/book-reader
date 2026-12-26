// F-051 (Notebook, step 2): the filter box, and a row that opens its book at the highlight. Margin
// look, Light. e2e code has no DOM types: page-side code is a string or goes through globalThis casts.
//
// Test contract (docs/plans/F-051-plan.md): helpers/notebook.ts (the box, its X, `Clear`,
// bookOpenCount) and F-064's Notebook data-testids.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { backButton, backButtonNamed, expectHistory, jumpHistory } from './helpers/back-after-jump'
import { expectInnerSize, expectShown, setContentSize } from './helpers/book-spread'
import { writeBookState } from './helpers/book-state'
import { stubOpenDialog } from './helpers/dialog'
import { generated } from './helpers/fixtures'
import { noteBox, noteEditor } from './helpers/highlight-notes'
import { writeHighlightsFile } from './helpers/highlights-file'
import { launchApp, logText, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { callBridge } from './helpers/library'
import { htmlLook } from './helpers/look'
import { blur } from './helpers/navigation'
import {
  areaHl,
  bookOpenCount,
  boxOf,
  clearButton,
  clearFilterX,
  countLine,
  filterBox,
  groupCounts,
  groups,
  notebookBody,
  notebookState,
  rows,
  textHl,
  writeSyntheticHighlights
} from './helpers/notebook'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import { floatingBox, searchInput } from './helpers/search'
import { writeSettingsFile } from './helpers/settings'
import { getHighlightSelection } from './helpers/text-highlighter'

const HT = generated('highlight-text.pdf')
const OUTLINE = generated('outline.pdf')
const TWO = generated('two-pages.pdf')
const PASSWORD = generated('password.pdf')

const GONE = "That highlight isn't in this book any more."
const networkToast = (file: string): string =>
  `Can't open ${file} from the Notebook: it is on a network drive. Open it once from the Library, then it opens from here too.`
const noMatch = (typed: string): string => `No highlights or notes match "${typed}".`

const launches: LaunchedApp[] = []
const folders: string[] = []

test.afterEach(async () => {
  for (const launched of launches.splice(0).reverse()) await launched.close({ keepUserData: true })
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true })
})

async function tempFolder(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-f051-'))
  folders.push(dir)
  return dir
}

async function userData(settings: Record<string, unknown> = {}): Promise<string> {
  const dir = await makeUserDataDir()
  folders.push(dir)
  await writeSettingsFile(dir, { schemaVersion: 1, theme: 'light', look: 'margin', ocr: 'off', ...settings })
  return dir
}

async function launch(userDataDir: string): Promise<LaunchedApp> {
  const launched = await launchApp({ userDataDir })
  launches.push(launched)
  await expect.poll(() => htmlLook(launched.window)).toBe('margin')
  await setContentSize(launched.app, 1280, 800)
  await expectInnerSize(launched.window, 1280, 800)
  return launched
}

/** A text highlight on one of highlight-text.pdf's sentences, with its real rects. */
async function sentence(
  index: number,
  name: 'S1' | 'S2' | 'S4',
  extra: Record<string, unknown> = {}
): Promise<{ item: Record<string, unknown>; id: string; text: string }> {
  const spec = (await import('../scripts/lib/fixture-spec.mjs')).HIGHLIGHT_TEXT.sentences[name]
  const item = textHl(index, spec.lines[0]!.page, spec.text, {
    rects: spec.lines.map((line) => line.box),
    ...extra
  })
  return { item, id: item.id as string, text: spec.text }
}

const rail = (window: Page, name: string): Locator => window.locator(`nav[aria-label="Tools"] button[aria-label="${name}"]`)
const libraryTitle = (window: Page): Locator => window.getByRole('heading', { level: 1, name: 'Library', exact: true })
const bar = (window: Page): Locator => window.getByTestId('margin-bar')
const rowWith = (window: Page, text: string): Locator => rows(window).filter({ hasText: text })
const selectedId = async (window: Page): Promise<string | null> => (await getHighlightSelection(window)).selectedId
const openName = async (window: Page): Promise<string | null> => (await getOpenBook(window))?.fileName ?? null
const openPage = async (window: Page): Promise<number | null> => (await getOpenBook(window))?.currentPage ?? null
const searchState = (window: Page): Promise<unknown> =>
  window.evaluate(() => (globalThis as unknown as { __bookReaderTest: { searchState(): unknown } }).__bookReaderTest.searchState())

async function openNotebook(window: Page): Promise<void> {
  await rail(window, 'Notebook').click()
  await expect.poll(async () => (await notebookState(window)).status, { timeout: 15_000 }).toBe('ok')
}

async function expectRows(window: Page, texts: string[]): Promise<void> {
  await expect(rows(window)).toHaveCount(texts.length)
  for (const text of texts) await expect(rowWith(window, text)).toHaveCount(1)
}

/** Sets the box's text as typing does, and says how many rows are mounted `ms` later (measured in the page). */
function rowsAfter(box: Locator, text: string, ms: number): Promise<number> {
  return box.evaluate(
    (element, [value, wait]) => {
      const page = globalThis as unknown as {
        HTMLInputElement: { prototype: object }
        Event: new (type: string, init: object) => unknown
        document: { querySelectorAll(selector: string): { length: number } }
      }
      const set = Object.getOwnPropertyDescriptor(page.HTMLInputElement.prototype, 'value')!.set!
      set.call(element, value)
      ;(element as unknown as { dispatchEvent(e: unknown): boolean }).dispatchEvent(new page.Event('input', { bubbles: true }))
      return new Promise<number>((resolve) =>
        setTimeout(() => resolve(page.document.querySelectorAll('[data-testid="notebook-row"]').length), wait as number)
      )
    },
    [text, ms] as const
  )
}

const focusIs = (target: Locator, what: string): Promise<void> => expect(target, what).toBeFocused()

const selectedText = (box: Locator): Promise<string> =>
  box.evaluate((element) => {
    const input = element as unknown as { value: string; selectionStart: number; selectionEnd: number }
    return input.value.slice(input.selectionStart, input.selectionEnd)
  })

const css = (target: Locator, property: string): Promise<string> =>
  target.evaluate(
    (element, name) =>
      (globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(n: string): string } })
        .getComputedStyle(element)
        .getPropertyValue(name),
    property
  )

// Catches: a filter that misses the note or the title, matches the path or `.pdf`, keeps the other
// books of a title match, leaves the counts as they were, or runs on every keystroke.
test('F051_AC1_filterOverTextNotesTitles', async () => {
  test.setTimeout(180_000)
  const dir = await userData()
  const s1 = await sentence(1, 'S1', { note: 'Ask Maria about this' })
  const s4 = await sentence(2, 'S4')
  expect(s4.text).toContain('precisely')
  expect(s1.text).not.toContain('precisely')
  await writeHighlightsFile(dir, HT, [s1.item, s4.item])
  await writeHighlightsFile(dir, OUTLINE, [textHl(3, 5, 'Outline sentence.', { note: 'maria again' })])
  const { window } = await launch(dir)
  await openNotebook(window)
  await expect(rows(window)).toHaveCount(3)
  await expect(countLine(window)).toHaveText('3 highlights in 2 books')
  expect((await groupCounts(window)).sort()).toEqual(['1 highlight', '2 highlights'])

  const box = filterBox(window)
  await expect(box).toBeVisible()
  expect(await rowsAfter(box, 'MARIA', 100), 'nothing changes before 150 ms').toBe(3)
  await expectRows(window, [s1.text, 'Outline sentence.'])
  await expect(groups(window)).toHaveCount(2)
  await expect(countLine(window)).toHaveText('2 of 3 highlights')
  expect((await groupCounts(window)).sort()).toEqual(['1 of 1 highlight', '1 of 2 highlights'])

  await box.fill('precisely')
  await expectRows(window, [s4.text])
  await expect(groups(window)).toHaveCount(1)

  await box.fill('pdf')
  await expect(rows(window)).toHaveCount(0)

  await box.fill('outline')
  await expectRows(window, ['Outline sentence.'])
  await expect(groups(window)).toHaveCount(1)
  await expect(countLine(window)).toHaveText('1 of 3 highlights')

  await box.fill('ask   maria')
  await expectRows(window, [s1.text])

  await box.fill('   ')
  await expect(rows(window)).toHaveCount(3)
  await expect(countLine(window)).toHaveText('3 highlights in 2 books')
})

// Catches: an empty list with no way back, an Escape that leaves the screen with text in the box or
// does nothing in an empty one, Ctrl+F opening the book's search behind the Notebook or acting on
// the Library's books, and book keys taken from the box.
test('F051_AC2_noMatchClearingAndKeys', async () => {
  test.setTimeout(180_000)
  const dir = await userData()
  const s1 = await sentence(1, 'S1')
  const s4 = await sentence(2, 'S4')
  await writeHighlightsFile(dir, HT, [s1.item, s4.item])
  const { window } = await launch(dir)
  await openNotebook(window)
  const box = filterBox(window)
  await expect(box).toBeVisible()

  await blur(window)
  await window.keyboard.press('Control+f')
  await focusIs(box, 'Ctrl+F on the Notebook')

  await expect(clearFilterX(window)).toHaveCount(0)
  for (const [how, clear] of [
    ['Clear', () => clearButton(window).click()],
    ['X', () => clearFilterX(window).click()],
    ['Escape', () => box.press('Escape')]
  ] as const) {
    await box.fill('zzqq X')
    await expect(notebookBody(window), how).toContainText(noMatch('zzqq X'))
    await expect(rows(window), how).toHaveCount(0)
    await expect(groups(window), how).toHaveCount(0)
    await clear()
    await expect(box, how).toHaveValue('')
    await expect(rows(window), how).toHaveCount(2)
    await expect(notebookBody(window), how).not.toContainText('No highlights or notes match')
  }

  // Escape in an empty box with no book: nothing. Nothing should happen, so wait a moment.
  await box.press('Escape')
  await window.waitForTimeout(400)
  await expect(notebookBody(window)).toBeVisible()

  await box.fill('precisely')
  await expect(rows(window)).toHaveCount(1)
  await blur(window)
  await window.keyboard.press('Control+f')
  await focusIs(box, 'Ctrl+F again')
  expect(await selectedText(box), 'the text is selected').toBe('precisely')

  // With a book behind.
  expect(await openPath(window, OUTLINE)).toBe('opened')
  await setCurrentPage(window, 2)
  await openNotebook(window)
  const before = await searchState(window)
  await blur(window)
  await window.keyboard.press('Control+f')
  await focusIs(box, 'Ctrl+F over a book')
  expect(await searchState(window), 'the book search is untouched').toEqual(before)
  await expect(floatingBox(window)).toHaveCount(0)

  await box.fill('')
  await box.pressSequentially('hjb1')
  await expect(box).toHaveValue('hjb1')
  await expect(notebookBody(window)).toBeVisible()
  expect(await openPage(window)).toBe(2)
  await expect(window.getByRole('dialog')).toHaveCount(0)
  expect(await toastTexts(window)).toEqual([])

  // Escape: first the text, then (empty box) back to the book.
  await box.press('Escape')
  await expect(box).toHaveValue('')
  await expect(notebookBody(window)).toBeVisible()
  await box.press('Escape')
  await expect(bar(window)).toBeVisible()
  await expect(notebookBody(window)).toHaveCount(0)
  await expect(searchInput(window), 'nothing was opened behind').toHaveCount(0)
  expect(await openPage(window)).toBe(2)

  // With the book shown, Ctrl+F opens the Search panel.
  await blur(window)
  await window.keyboard.press('Control+f')
  await expect(searchInput(window)).toBeVisible()
  await window.keyboard.press('Escape')
  await expect(searchInput(window)).toHaveCount(0)

  // The Library's books: nothing opens.
  await rail(window, 'Library').click()
  await expect(libraryTitle(window)).toBeVisible()
  await blur(window)
  await window.keyboard.press('Control+f')
  await window.waitForTimeout(400)
  await expect(searchInput(window)).toHaveCount(0)
  await expect(filterBox(window)).toHaveCount(0)
  await expect(libraryTitle(window)).toBeVisible()
})

// Catches: a row that is not a button, a path library:open refuses (these books are in no scan and
// not in Recent), a jump before the highlights load, no selection, the wrong Back origin, or a
// Back button for a highlight on the saved spread.
test('F051_AC3_rowOpensBookAtHighlight', async () => {
  test.setTimeout(240_000)
  const s1 = await sentence(1, 'S1')
  const s4 = await sentence(2, 'S4', { note: 'note on four' })

  async function start(savedPage: number): Promise<Page> {
    const dir = await userData()
    await writeHighlightsFile(dir, HT, [s1.item, s4.item])
    await writeBookState(dir, HT, savedPage)
    const { window } = await launch(dir)
    await openNotebook(window)
    return window
  }

  for (const how of ['click', 'Enter'] as const) {
    const window = await start(1)
    const row = rowWith(window, s4.text)
    if (how === 'click') await row.click()
    else {
      await row.focus()
      await window.keyboard.press('Enter')
    }
    await expect.poll(() => openName(window), { message: how, timeout: 15_000 }).toBe('highlight-text.pdf')
    await expectShown(window, [4])
    await expect.poll(() => selectedId(window), { message: how }).toBe(s4.id)
    await expect(notebookBody(window)).toHaveCount(0)
    await expectHistory(window, [1])
    await expect(backButtonNamed(window, 'Back to page 1')).toBeVisible()
    await window.keyboard.press('n')
    await expect(noteEditor(window)).toBeVisible()
    await expect(noteBox(window)).toHaveValue('note on four')
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toHaveCount(0)
    await backButtonNamed(window, 'Back to page 1').click()
    await expectShown(window, [1])
  }

  const window = await start(2)
  await rowWith(window, s1.text).click()
  await expectShown(window, [2, 3])
  await expect.poll(() => selectedId(window)).toBe(s1.id)
  expect(await jumpHistory(window)).toEqual([])
  await expect(backButton(window)).toHaveCount(0)
})

// Catches: the open book read again, the other book kept, a filter or place forgotten on the way
// back, a filter saved across a restart, and Ctrl+L leading to the Notebook.
test('F051_AC4_openBookAndComingBack', async () => {
  test.setTimeout(240_000)
  const dir = await userData()
  const s1 = await sentence(1, 'S1', { createdAt: '2026-11-01T10:00:00.000Z' })
  const s4 = await sentence(2, 'S4', { createdAt: '2026-11-01T10:00:00.000Z' })
  await writeHighlightsFile(dir, HT, [s1.item, s4.item])
  // 40 newer rows above, so the S4 row is out of view until something scrolls to it.
  await writeSyntheticHighlights(
    dir,
    'C:\\f051-missing\\filler.pdf',
    Array.from({ length: 40 }, (_, i) => textHl(i + 10, 1 + i, `Turned filler ${i}`))
  )
  await writeBookState(dir, HT, 1)
  const first = await launch(dir)
  const { window } = first

  expect(await openPath(window, HT)).toBe('opened')
  await openNotebook(window)
  await expect(filterBox(window)).toBeVisible()
  await filterBox(window).fill('turned')
  await expect(countLine(window)).toHaveText('41 of 42 highlights')
  const opens = await bookOpenCount(window)
  const row = rowWith(window, s4.text)

  async function follow(): Promise<void> {
    // The list is windowed: scroll until the row is mounted.
    await expect
      .poll(async () => {
        if ((await row.count()) > 0) return true
        await rows(window).last().scrollIntoViewIfNeeded()
        return false
      })
      .toBe(true)
    await row.click()
    await expectShown(window, [4])
    await expect.poll(() => selectedId(window)).toBe(s4.id)
    await expectHistory(window, [1])
  }

  await follow()
  expect(opens, 'the open count hook').not.toBeNull()
  expect(await bookOpenCount(window), 'the open book is not opened again').toBe(opens)
  await backButtonNamed(window, 'Back to page 1').click()
  await expectShown(window, [1])

  expect(await openPath(window, TWO)).toBe('opened')
  await openNotebook(window)
  await follow()
  expect(await openName(window)).toBe('highlight-text.pdf')
  expect(await bookOpenCount(window), 'two-pages and the replacing open').toBe(opens! + 2)

  await openNotebook(window)
  await expect(filterBox(window)).toHaveValue('turned')
  await expect(countLine(window)).toHaveText('41 of 42 highlights')
  await expect(row).toBeInViewport()

  await window.getByRole('button', { name: /^Back to (?!page)/ }).click()
  await expect(bar(window)).toBeVisible()
  await blur(window)
  await window.keyboard.press('Control+l')
  await expect(libraryTitle(window)).toBeVisible()
  await expect(notebookBody(window)).toHaveCount(0)

  await first.close({ keepUserData: true })
  launches.pop()
  const second = await launch(dir)
  await openNotebook(second.window)
  await expect(filterBox(second.window)).toHaveValue('')
  await expect(countLine(second.window)).toHaveText('42 highlights in 2 books')
})

// Catches: a dead row or a silent failure for a missing, network or password book, a changed or
// removed highlight selecting the wrong thing or saying nothing, and a "gone" toast after a
// failed open.
test('F051_AC5_booksThatCannotFollow', async () => {
  test.setTimeout(240_000)
  const dir = await userData()
  const missing = 'C:\\f051-missing\\old-book.pdf'
  await writeSyntheticHighlights(dir, missing, [textHl(1, 1, 'from a missing book')])
  await writeSyntheticHighlights(dir, '\\\\nas\\books\\far.pdf', [textHl(2, 1, 'from a far book')])
  await writeSyntheticHighlights(dir, PASSWORD, [textHl(3, 1, 'from a locked book')])
  const first = await launch(dir)
  const { window } = first
  expect(await openPath(window, OUTLINE)).toBe('opened')
  await setCurrentPage(window, 2)
  await openNotebook(window)
  await expect(rows(window)).toHaveCount(3)

  for (const [text, toast] of [
    [
      'from a missing book',
      `Can't open old-book.pdf: the file isn't at C:\\f051-missing any more. If it is in Recent, use "Relocate book…" there.`
    ],
    ['from a far book', networkToast('far.pdf')],
    ['from a locked book', `"password.pdf" is password-protected. Password-protected PDFs aren't supported yet.`]
  ] as const) {
    await rowWith(window, text).click()
    await expect.poll(() => toastTexts(window), { message: text, timeout: 15_000 }).toContain(toast)
    await expect(notebookBody(window), text).toBeVisible()
    expect(await openName(window), `${text}: the open book stays`).toBe('outline.pdf')
    expect(await openPage(window), `${text}: on its page`).toBe(2)
  }
  // No second toast should follow the password one; nothing to wait for.
  await window.waitForTimeout(500)
  expect(await toastTexts(window)).not.toContain(GONE)
  await first.close({ keepUserData: true })
  launches.pop()

  // The file was replaced under the same name.
  const changedData = await userData()
  const copy = join(await tempFolder(), 'highlight-text.pdf')
  await copyFile(HT, copy)
  const s4 = await sentence(4, 'S4')
  await writeHighlightsFile(changedData, copy, [s4.item])
  await copyFile(TWO, copy)
  const second = await launch(changedData)
  await openNotebook(second.window)
  await rowWith(second.window, s4.text).click()
  await expect.poll(() => toastTexts(second.window), { timeout: 15_000 }).toContain(GONE)
  expect(await openName(second.window)).toBe('highlight-text.pdf')
  expect(await openPage(second.window)).toBe(1)
  expect(await selectedId(second.window)).toBeNull()
  expect((await toastTexts(second.window)).join('\n'), "F-007's warning").toContain(
    '"highlight-text.pdf" has changed since you highlighted it'
  )
  await second.close({ keepUserData: true })
  launches.pop()

  // The highlight was removed from the file after the Notebook listed it.
  const removedData = await userData()
  const s1 = await sentence(5, 'S1')
  await writeHighlightsFile(removedData, HT, [s1.item, s4.item])
  await writeBookState(removedData, HT, 2)
  const third = await launch(removedData)
  await openNotebook(third.window)
  await expect(rows(third.window)).toHaveCount(2)
  await writeHighlightsFile(removedData, HT, [s1.item])
  await rowWith(third.window, s4.text).click()
  await expect.poll(() => toastTexts(third.window), { timeout: 15_000 }).toContain(GONE)
  await expectShown(third.window, [2, 3])
  expect(await selectedId(third.window)).toBeNull()
  expect(await jumpHistory(third.window)).toEqual([])
})

// Catches: any path the page names accepted, a list that keeps old answers or normalizes spellings,
// and a highlights file that puts a share, a relative or a non-PDF path on it.
test('F051_AC6_onlyHandedOutPaths', async () => {
  test.setTimeout(180_000)
  const dir = await userData()
  const share = '\\\\nas\\books\\far.pdf'
  const relative = 'books\\relative.pdf'
  const ini = 'C:\\Windows\\win.ini'
  await writeHighlightsFile(dir, HT, [textHl(1, 2, 'on highlight text')])
  const outlineFile = await writeHighlightsFile(dir, OUTLINE, [textHl(2, 2, 'on outline')])
  await writeSyntheticHighlights(dir, share, [textHl(3, 1, 'on a share')])
  await writeSyntheticHighlights(dir, relative, [textHl(4, 1, 'relative')])
  await writeSyntheticHighlights(dir, ini, [textHl(5, 1, 'not a pdf')])
  const { window } = await launch(dir)
  const open = (path: string): Promise<string> => callBridge(window, 'libraryOpen', [path])

  expect(await open(HT), 'before any notebook load').toBe('rejected')
  await openNotebook(window)
  expect(await open(HT), 'a path of the latest answer').toBe('resolved')
  expect(await open(OUTLINE)).toBe('resolved')
  for (const other of [
    HT.toUpperCase(),
    `${dirname(HT)}\\..\\generated\\highlight-text.pdf`,
    ini,
    relative,
    share
  ]) {
    expect(await open(other), other).toBe('rejected')
  }

  await rm(outlineFile)
  await rail(window, 'Library').click()
  await expect(libraryTitle(window)).toBeVisible()
  await openNotebook(window)
  await expect(rowWith(window, 'on outline')).toHaveCount(0)
  expect(await open(OUTLINE), 'only in an earlier answer').toBe('rejected')
  expect(await open(HT)).toBe('resolved')

  await rowWith(window, 'on a share').click()
  await expect.poll(() => toastTexts(window)).toContain(networkToast('far.pdf'))
  expect(await openName(window)).toBeNull()
})

/** The white column round the Notebook, and the bordered field round the filter's input. */
const measure = (window: Page): Promise<{
  column: { x: number; width: number }
  field: { x: number; y: number; width: number; height: number; border: string; radius: string; icon: number | null }
  inputX: number
}> =>
  window.evaluate(`(() => {
    const style = (el) => getComputedStyle(el)
    let column = document.querySelector('[data-testid="notebook"]')
    while (column && !(style(column).borderLeftWidth === '1px' && style(column).borderRightWidth === '1px')) column = column.parentElement
    const input = document.querySelector('[data-testid="notebook"] input, input[aria-label="Filter highlights and notes"]')
    let field = input
    while (field && style(field).borderTopWidth !== '1px') field = field.parentElement
    if (!column || !field) throw new Error('no column or no bordered filter field')
    const c = column.getBoundingClientRect()
    const f = field.getBoundingClientRect()
    const svg = (field === input ? field.parentElement : field).querySelector('svg')
    return { column: { x: c.x, width: c.width },
      field: { x: f.x, y: f.y, width: f.width, height: f.height,
        border: style(field).borderTopStyle + ' ' + style(field).borderTopColor, radius: style(field).borderTopLeftRadius,
        icon: svg ? svg.getBoundingClientRect().x : null },
      inputX: input.getBoundingClientRect().x + parseFloat(style(input).paddingLeft) }
  })()`) as ReturnType<typeof measure>

// Catches: a box in the wrong place or size or without its name, header buttons left on the
// Notebook (or gone from the Library, or Ctrl+O lost), a broken Tab or arrow order, a row without
// its name, ring or cursor, and titles or text in the log.
test('F051_AC7_lookKeyboardAndSpeed', async () => {
  test.setTimeout(240_000)
  const lib = await tempFolder()
  await copyFile(TWO, join(lib, 'two-pages.pdf'))
  const dir = await userData({ libraryFolders: [lib] })
  const s2 = await sentence(1, 'S2', { note: 'zebranote', createdAt: '2026-11-20T12:00:00.000Z' })
  await writeHighlightsFile(dir, HT, [s2.item, areaHl(2, 3, { createdAt: '2026-11-20T12:00:00.000Z' })])
  await writeHighlightsFile(dir, OUTLINE, [textHl(3, 3, 'Outline words')])
  const { app, window } = await launch(dir)
  const headerButton = (name: string): Locator => window.getByRole('button', { name, exact: true })
  const back = window.getByRole('button', { name: /^Back to (?!page)/ })

  // The Library's books keep their buttons; the Notebook has none of the two, and Ctrl+O works.
  await expect(headerButton('Open a file')).toBeVisible()
  await expect(headerButton('Add folder')).toBeVisible()
  await openNotebook(window)
  await expect(rows(window)).toHaveCount(3)
  await expect(headerButton('Open a file')).toHaveCount(0)
  await expect(headerButton('Add folder')).toHaveCount(0)
  await stubOpenDialog(app, OUTLINE)
  await blur(window)
  await window.keyboard.press('Control+o')
  await expect.poll(() => openName(window), { timeout: 15_000 }).toBe('outline.pdf')

  await openNotebook(window)
  await expect(back).toBeVisible()
  await expect(headerButton('Open a file')).toHaveCount(0)
  await expect(headerButton('Add folder')).toHaveCount(0)

  const box = filterBox(window)
  await expect(box).toHaveAttribute('placeholder', 'Filter highlights and notes')
  await expect(box).toHaveAttribute('dir', 'auto')
  const m = await measure(window)
  expect(Math.abs(m.column.width - 720)).toBeLessThanOrEqual(0.5)
  expect(Math.abs(m.field.width - (m.column.width - 64)), `width ${m.field.width}`).toBeLessThanOrEqual(2.5)
  expect(Math.abs(m.field.x - (m.column.x + 32)), `x ${m.field.x}`).toBeLessThanOrEqual(1.5)
  expect(m.field.height).toBe(36)
  expect(m.field.border).toBe('solid rgb(111, 115, 109)')
  expect(m.field.radius).toBe('4px')
  expect(m.field.icon, 'the search icon').not.toBeNull()
  expect(m.field.icon!, 'left of the text').toBeLessThan(m.inputX)
  const count = await boxOf(countLine(window))
  expect(m.field.y, 'under the count line').toBeGreaterThanOrEqual(count.y + count.height - 0.5)
  expect((await boxOf(groups(window).first())).y, 'above the first group').toBeGreaterThanOrEqual(m.field.y + m.field.height - 0.5)

  // Tab and arrows.
  await back.focus()
  await window.keyboard.press('Shift+Tab')
  expect(
    await window.evaluate(`!!document.activeElement.closest('nav[aria-label="Tools"]')`),
    'the rail is before Back'
  ).toBe(true)
  await window.keyboard.press('Tab')
  await focusIs(back, 'Back')
  await window.keyboard.press('Tab')
  await focusIs(box, 'the box')
  await window.keyboard.press('Tab')
  await focusIs(rows(window).first(), 'the first row')
  await box.fill('o')
  await expect(rows(window)).toHaveCount(3)
  await expect(clearFilterX(window)).toBeVisible()
  const xBox = await boxOf(clearFilterX(window))
  expect(xBox.x, 'X at the right').toBeGreaterThan(m.field.x + m.field.width / 2)
  await box.focus()
  await window.keyboard.press('Tab')
  await focusIs(clearFilterX(window), 'the X')
  await window.keyboard.press('Tab')
  await focusIs(rows(window).first(), 'the first row after the X')
  await box.fill('')
  await box.focus()
  for (let i = 0; i < 3; i += 1) {
    await window.keyboard.press('ArrowDown')
    await focusIs(rows(window).nth(i), `ArrowDown to row ${i}`)
  }
  for (let i = 1; i >= 0; i -= 1) {
    await window.keyboard.press('ArrowUp')
    await focusIs(rows(window).nth(i), `ArrowUp to row ${i}`)
  }

  // A row is one button.
  for (const name of [
    `highlight-text, Page 2: ${s2.text.slice(0, 80)}`,
    'highlight-text, Page 3: Area highlight'
  ]) {
    await expect(window.getByRole('button', { name, exact: true }), name).toHaveCount(1)
  }
  await expect(window.getByRole('button', { name: /^outline, Page 3: Outline words$/i })).toHaveCount(1)
  const focused = rows(window).first()
  expect(await css(focused, 'outline-style'), 'the stitched ring').toBe('dashed')
  expect(await css(focused, 'cursor')).toBe('pointer')
  const last = rows(window).last()
  const plain = await css(last, 'background-color')
  await last.hover()
  await expect.poll(() => css(last, 'background-color'), { message: 'a fill on hover' }).not.toBe(plain)

  // The logs hold no filter text, highlight text, note or title.
  await box.fill('zebranote')
  await expect(rows(window)).toHaveCount(1)
  await rows(window).first().click()
  await expect.poll(() => openName(window), { timeout: 15_000 }).toBe('highlight-text.pdf')
  await expect.poll(() => logText({ userDataDir: dir })).toContain('[notebook]')
  const log = (await logText({ userDataDir: dir })).toLowerCase()
  for (const secret of ['zebranote', 'two lines of text', 'outline words', 'highlight text', 'highlight-text']) {
    expect(log, secret).not.toContain(secret)
  }
})

// Catches: a filter that redraws every row or rebuilds its folded text slowly on 15,000 rows.
test('F051_AC7_fifteenThousandRowsFiltered @slow', async () => {
  test.setTimeout(10 * 60_000)
  const dir = await userData()
  const words = `${'word '.repeat(38)}`
  for (const [n, name, start] of [
    [0, 'aaa', words],
    [1, 'bbb', words],
    [2, 'ccc', 'lamp '.repeat(38)]
  ] as const) {
    await writeSyntheticHighlights(
      dir,
      `C:\\f051-missing\\${name}.pdf`,
      Array.from({ length: 5000 }, (_, i) =>
        textHl(n * 5000 + i + 1, 1 + (i % 100), `${start}${String(i).padStart(8, '0')}`)
      )
    )
  }
  const { window } = await launch(dir)
  await openNotebook(window)
  await expect(countLine(window)).toHaveText('15,000 highlights in 3 books', { timeout: 30_000 })
  await expect(filterBox(window)).toBeVisible()

  const ms = await filterBox(window).evaluate((element) => {
    const page = globalThis as unknown as {
      HTMLInputElement: { prototype: object }
      Event: new (type: string, init: object) => unknown
      document: { querySelector(selector: string): { textContent: string } | null }
      requestAnimationFrame(f: () => void): void
    }
    const set = Object.getOwnPropertyDescriptor(page.HTMLInputElement.prototype, 'value')!.set!
    const started = performance.now()
    set.call(element, 'w')
    ;(element as unknown as { dispatchEvent(e: unknown): boolean }).dispatchEvent(new page.Event('input', { bubbles: true }))
    return new Promise<number>((resolve) => {
      const look = (): void => {
        const text = page.document.querySelector('[data-testid="notebook-count"]')?.textContent
        if (text === '10,000 of 15,000 highlights') resolve(performance.now() - started)
        else page.requestAnimationFrame(look)
      }
      look()
    })
  })
  expect(ms, '150 ms wait and at most 300 ms').toBeLessThanOrEqual(450)
})
