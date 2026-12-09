import { expect, test, type Locator, type Page } from '@playwright/test'
import { book } from './helpers/fixtures'
import {
  addFolderFromEmpty,
  bookCard,
  expectCardTitles,
  expectOneRowToolbar,
  libraryButton,
  libraryHeading,
  libraryScope,
  libraryState,
  waitForAllCovers
} from './helpers/library'
import { setDirection } from './helpers/navigation'
import { contentsButton, contentsPanel } from './helpers/contents-panel'
import { highlightsButton } from './helpers/highlights-panel'
import { searchButton } from './helpers/search'
import { expectNativeTitle, getOpenBook, setCurrentPage } from './helpers/open-book'
import { expectedTitleOf, expectedWindowTitle } from './helpers/titles'
import { expectBlocked, setWindowBounds, windowState } from './helpers/saved'
import type { BookReaderTestHook } from '../src/shared/e2e'

const DEEPWORK = 'DeepWork.pdf'
const JAVA = 'java precisely.pdf'
const PAINTED = '[data-testid="spread-page"] [data-testid="page-canvas"][data-state="rendered"]'

const scope = libraryScope()
test.afterEach(async () => {
  await scope.cleanup()
})

const shown = async (window: Page): Promise<boolean> => (await libraryState(window)).shown
const currentPage = async (window: Page): Promise<number | undefined> => (await getOpenBook(window))?.currentPage
const renderedPages = (window: Page): Promise<number[]> =>
  window.evaluate(() => (globalThis as unknown as { __bookReaderTest: BookReaderTestHook }).__bookReaderTest.renderedPages())

/** Opens `name` from the library with a click and waits until page 1 is painted. */
async function openFromLibrary(window: Page, title: string): Promise<void> {
  await bookCard(window, title).click()
  await expect(window.locator(PAINTED).first()).toBeVisible({ timeout: 3000 })
}

test.describe('library opens books', () => {
  test('F011_AC3_clickAndEnterOpenABookFromTheLibrary', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA) })

    // a click on the card
    const first = await scope.launch()
    await addFolderFromEmpty(first.app, first.window, folder.dir)
    await expectCardTitles(first.window, ['DeepWork', 'java precisely'])
    await bookCard(first.window, 'DeepWork').click()
    await expect(first.window.locator(PAINTED).first()).toBeVisible({ timeout: 3000 })
    await expectNativeTitle(first.app, await expectedWindowTitle(book(DEEPWORK)))
    expect(await first.window.title()).toBe(await expectedWindowTitle(book(DEEPWORK)))
    expect(await getOpenBook(first.window)).toMatchObject({ fileName: DEEPWORK, currentPage: 1 })
    // the library closes and the book is the screen
    expect(await shown(first.window)).toBe(false)
    await expect(libraryHeading(first.window)).toBeHidden()
    await expectBlocked(first.app, 0)

    // a second launch: focus the card and press Enter
    const second = await scope.launch()
    await addFolderFromEmpty(second.app, second.window, folder.dir)
    await expectCardTitles(second.window, ['DeepWork', 'java precisely'])
    await bookCard(second.window, 'DeepWork').focus()
    await expect(bookCard(second.window, 'DeepWork')).toBeFocused()
    await second.window.keyboard.press('Enter')
    await expect(second.window.locator(PAINTED).first()).toBeVisible({ timeout: 3000 })
    await expectNativeTitle(second.app, await expectedWindowTitle(book(DEEPWORK)))
    expect(await getOpenBook(second.window)).toMatchObject({ fileName: DEEPWORK, currentPage: 1 })
    expect(await shown(second.window)).toBe(false)
    await expectBlocked(second.app, 0)
  })

  test('F011_AC3_ctrlLCoversReadingAreaAndBlocksInput', async () => {
    test.setTimeout(180_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA) })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['DeepWork', 'java precisely'])
    await openFromLibrary(window, 'DeepWork')

    for (const direction of ['ltr', 'rtl'] as const) {
      await setDirection(window, direction)
      await setCurrentPage(window, 5)
      const page = await currentPage(window)
      expect(page, `${direction}: the book is on a page`).toBeDefined()
      await expect(window.locator(PAINTED).first()).toBeVisible()
      await window.waitForTimeout(500) // the pages settle
      const painted = await renderedPages(window)
      expect(await shown(window)).toBe(false)
      await expect(libraryButton(window)).toHaveAttribute('aria-pressed', 'false')

      // Ctrl+L covers the reading area
      await window.keyboard.press('Control+l')
      await expect.poll(() => shown(window), { message: `${direction}: Ctrl+L shows the library` }).toBe(true)
      await expect(libraryHeading(window)).toBeVisible()
      await expect(libraryButton(window)).toHaveAttribute('aria-pressed', 'true')

      // the keys and the wheel don't change the page (ADV-12: the first Recent card has the focus
      // now and Space would open it, so the focus moves to the heading first)
      await libraryHeading(window).focus()
      for (const key of ['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', 'Space', 'End', 'Home']) {
        await window.keyboard.press(key)
      }
      await window.mouse.move(400, 350)
      await window.mouse.wheel(0, 900)
      await window.mouse.wheel(0, -900)
      await window.waitForTimeout(300)
      expect(await currentPage(window), `${direction}: the page didn't change`).toBe(page)

      // Ctrl+F and Ctrl+Shift+C open nothing
      await window.keyboard.press('Control+f')
      await window.keyboard.press('Control+Shift+C')
      await window.waitForTimeout(200)
      await expect(window.locator('[role="dialog"], [role="search"], input[type="search"]')).toHaveCount(0)
      await expect(window.getByRole('textbox')).toHaveCount(0)
      await expect(contentsPanel(window), `${direction}: Ctrl+Shift+C opens no contents panel`).toBeHidden()
      await expect(contentsButton(window), `${direction}: the Contents button is hidden under the library`).toBeHidden()
      expect(await shown(window), `${direction}: the library is still shown`).toBe(true)

      // Escape returns to the same page
      await window.keyboard.press('Escape')
      await expect.poll(() => shown(window)).toBe(false)
      await expect(libraryHeading(window)).toBeHidden()
      await expect(libraryButton(window)).toHaveAttribute('aria-pressed', 'false')
      expect(await currentPage(window)).toBe(page)

      // Ctrl+L again returns too
      await window.keyboard.press('Control+l')
      await expect.poll(() => shown(window)).toBe(true)
      await window.keyboard.press('Control+l')
      await expect.poll(() => shown(window)).toBe(false)
      expect(await currentPage(window)).toBe(page)

      // and so does the toolbar button
      await libraryButton(window).click()
      await expect.poll(() => shown(window)).toBe(true)
      await expect(libraryButton(window)).toHaveAttribute('aria-pressed', 'true')
      await libraryButton(window).click()
      await expect.poll(() => shown(window)).toBe(false)
      await expect(libraryButton(window)).toHaveAttribute('aria-pressed', 'false')
      expect(await currentPage(window)).toBe(page)

      // showing and hiding didn't redraw the pages
      expect(await renderedPages(window), `${direction}: the pages were not drawn again`).toEqual(painted)
    }
    await expectBlocked(app, 0)
  })

  test('F011_AC3_ctrlShiftCOpensNoContentsPanelOverLibrary', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK) })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['DeepWork'])
    await openFromLibrary(window, 'DeepWork')
    await window.keyboard.press('Control+l')
    await expect.poll(() => shown(window)).toBe(true)
    await expect(contentsPanel(window)).toBeHidden()

    await window.keyboard.press('Control+Shift+C')
    await window.waitForTimeout(300)
    await expect(contentsPanel(window)).toBeHidden()
    await expect(contentsButton(window)).toBeHidden() // the book tools hide under the library
    expect(await shown(window)).toBe(true)
  })

  test('F011_AC3_cardOverABookOpensItAndClosesLibrary', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA) })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['DeepWork', 'java precisely'])
    await openFromLibrary(window, 'DeepWork')
    expect((await getOpenBook(window))?.fileName).toBe(DEEPWORK)

    await window.keyboard.press('Control+l')
    await expect.poll(() => shown(window)).toBe(true)
    await expect(bookCard(window, 'java precisely')).toBeVisible()
    await bookCard(window, 'java precisely').click()

    await expect.poll(async () => (await getOpenBook(window))?.fileName, { timeout: 10_000 }).toBe(JAVA)
    expect(await shown(window)).toBe(false)
    await expect(libraryHeading(window)).toBeHidden()
    await expect(window.locator(PAINTED).first()).toBeVisible({ timeout: 3000 })
    await expectNativeTitle(app, await expectedWindowTitle(book(JAVA)))
    await expectBlocked(app, 0)
  })

  test('ADV12_ctrlLFocusesFirstRecentCardAndEnterOpensIt', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK), [JAVA]: book(JAVA) })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['DeepWork', 'java precisely'])
    await openFromLibrary(window, 'DeepWork')

    await window.keyboard.press('Control+l')
    await expect.poll(() => shown(window)).toBe(true)
    await expect(window.locator('[data-recent-card] [data-book-card]').first()).toBeFocused()
    await window.keyboard.press('Enter')
    await expect.poll(() => shown(window)).toBe(false)
    expect((await getOpenBook(window))?.fileName).toBe(DEEPWORK)
    await expectBlocked(app, 0)
  })

  test('F011_AC3_libraryHidesBookToolsAndTitle', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK) })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['DeepWork'])
    const tools = (): Locator[] => [
      searchButton(window),
      contentsButton(window),
      highlightsButton(window),
      window.getByRole('group', { name: 'Zoom', exact: true }),
      window.getByRole('group', { name: 'Reading direction', exact: true })
    ]
    const title = window.getByRole('heading', { level: 1 })

    // the library as the screen with no book open
    for (const tool of tools()) await expect(tool).toBeHidden()

    await openFromLibrary(window, 'DeepWork')
    for (const tool of tools()) await expect(tool).toBeVisible()
    await expect(title).toHaveText(await expectedTitleOf(book(DEEPWORK)))

    await window.keyboard.press('Control+l')
    await expect.poll(() => shown(window)).toBe(true)
    for (const tool of tools()) await expect(tool).toBeHidden()
    await expect(title).toHaveText('Book Reader')
    await expect(libraryButton(window)).toBeVisible()
    await expect(window.getByRole('button', { name: 'Open', exact: true })).toBeVisible()
    await expect(window.getByRole('button', { name: /Settings/ })).toBeVisible()

    await window.keyboard.press('Escape')
    await expect.poll(() => shown(window)).toBe(false)
    for (const tool of tools()) await expect(tool).toBeVisible()
    await expect(title).toHaveText(await expectedTitleOf(book(DEEPWORK)))
    await expectBlocked(app, 0)
  })

  test('F011_backToBookButtonReturnsToTheSamePage', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK) })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['DeepWork'])
    await openFromLibrary(window, 'DeepWork')
    const back = window.getByRole('button', { name: `Back to ${await expectedTitleOf(book(DEEPWORK))}` })
    // no Back button while the book is the screen
    await expect(back).toBeHidden()

    await setCurrentPage(window, 5)
    await window.keyboard.press('Control+l')
    await expect.poll(() => shown(window)).toBe(true)
    await expect(back).toBeVisible()
    await back.click()
    await expect.poll(() => shown(window)).toBe(false)
    await expect(back).toBeHidden()
    expect(await currentPage(window)).toBe(5)
    await expectBlocked(app, 0)
  })

  test('F011_AC3_toolbarOneRowAt640x480', async () => {
    test.setTimeout(120_000)
    const folder = await scope.folder({ [DEEPWORK]: book(DEEPWORK) })
    const { app, window } = await scope.launch()
    const bounds = await windowState(app)
    await setWindowBounds(app, { x: bounds.x, y: bounds.y, width: 640, height: 480 })
    await expect.poll(() => window.evaluate('window.innerWidth'), { timeout: 10_000 }).toBeLessThanOrEqual(640)

    // the library shown with no book open
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['DeepWork'])
    await expect(libraryButton(window)).toBeVisible()
    await expectOneRowToolbar(window, 'library with no book')
    await waitForAllCovers(window)

    // the library shown over a book
    await openFromLibrary(window, 'DeepWork')
    await window.keyboard.press('Control+l')
    await expect.poll(() => shown(window)).toBe(true)
    await expect(libraryButton(window)).toBeVisible()
    await expectOneRowToolbar(window, 'library over a book')
    await expectBlocked(app, 0)
  })
})
