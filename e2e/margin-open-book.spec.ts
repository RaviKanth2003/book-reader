// F-070: the open book in the Margin Library shows its two pages and its chapter. Elements are
// named in helpers/piles.ts; F-070 adds img[data-open-page] and p[data-chapter].
//
// To see the state before the pictures: the first scan is delayed and the test hook holds the
// picture job (`holdOpenPages(true)`) before the scan arrives.
import { expect, test, type Page } from '@playwright/test'
import { readdir } from 'node:fs/promises'
import { expectInnerSize, setContentSize, waitRendered } from './helpers/book-spread'
import { expectCurrentPage, expectSavedPage, writeBookState } from './helpers/book-state'
import { generated } from './helpers/fixtures'
import { logText, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import { libraryScope } from './helpers/library'
import { getOpenBook } from './helpers/open-book'
import { box, css, openBookButton, readingNowSection, type Rect } from './helpers/piles'
import { writeStorageFile } from './helpers/saved'
import { writeSettingsFile } from './helpers/settings'
import { chooseOnSurface, closeSurface, openSurfaceWithKey } from './helpers/settings-screen'
import { tokenValue } from './helpers/themes'
import { expectedTitleOf } from './helpers/titles'

const OUTLINE = generated('outline.pdf')
const RTL = generated('rtl.pdf')

const scope = libraryScope()
test.afterEach(() => scope.cleanup())

interface OpenPagesState {
  pages: number[]
  direction: 'ltr' | 'rtl'
  chapter: string | null
  renders: number
  state: 'none' | 'waiting' | 'ready' | 'failed'
}

const openPagesState = (window: Page): Promise<OpenPagesState> =>
  window.evaluate(`window.__bookReaderTest.openBookPages()`) as Promise<OpenPagesState>

async function hold(window: Page, on: boolean): Promise<void> {
  expect(await window.evaluate(`typeof window.__bookReaderTest.holdOpenPages`), 'the test hook has holdOpenPages').toBe(
    'function'
  )
  await window.evaluate(`window.__bookReaderTest.holdOpenPages(${String(on)})`)
}

/** A Margin user-data folder with one book, being read at `page`. */
async function reading(name: string, source: string, page: number, direction?: 'rtl') {
  const folder = await scope.folder({ [name]: source })
  const userDataDir = await makeUserDataDir()
  await writeSettingsFile(userDataDir, { schemaVersion: 1, look: 'margin', theme: 'light', libraryFolders: [folder.dir] })
  await writeStorageFile(
    userDataDir,
    'session.json',
    JSON.stringify({
      schemaVersion: 1,
      lastBook: null,
      recentBooks: [{ path: folder.path(name), openedAt: '2026-11-29T10:00:00.000Z' }]
    })
  )
  await writeBookState(userDataDir, folder.path(name), page, direction === undefined ? {} : { direction })
  return { folder, userDataDir }
}

async function launch(userDataDir: string, env: Record<string, string> = {}): Promise<LaunchedApp> {
  const launched = await scope.launch({ userDataDir, env })
  await setContentSize(launched.app, 1280, 800)
  await expectInnerSize(launched.window, 1280, 800)
  return launched
}

/** Launches with the picture job held, and waits for the open book. */
async function launchHeld(userDataDir: string): Promise<LaunchedApp> {
  const launched = await scope.launch({ userDataDir, env: { BOOK_READER_E2E_SCAN_DELAY: '3000' } })
  await hold(launched.window, true)
  await setContentSize(launched.app, 1280, 800)
  await expectInnerSize(launched.window, 1280, 800)
  await expect(openBookButton(launched.window)).toBeVisible({ timeout: 15_000 })
  return launched
}

const picture = (window: Page, page: number) => openBookButton(window).locator(`img[data-open-page="${String(page)}"]`)

/** Waits until the pictures of exactly these pages are loaded on the open book. */
async function expectPictures(window: Page, pages: number[]): Promise<void> {
  await expect
    .poll(
      () =>
        window.evaluate(`Array.from(document.querySelectorAll('[data-open-book] img[data-open-page]'))
          .filter((img) => img.complete && img.naturalWidth > 0)
          .map((img) => Number(img.dataset.openPage)).sort((a, b) => a - b).join()`),
      { timeout: 20_000 }
    )
    .toBe(pages.join())
}

const sheetsOf = (window: Page) => openBookButton(window).locator('[data-sheet]')

/** The sheets' boxes from left to right, whatever their DOM order. */
async function sheetsByPlace(window: Page): Promise<Array<{ box: Rect; text: string }>> {
  const all = await sheetsOf(window).all()
  const found = await Promise.all(
    all.map(async (sheet) => ({ box: await box(sheet), text: (await sheet.textContent()) ?? '' }))
  )
  return found.sort((a, b) => a.box.x - b.box.x)
}

test.describe('Margin library: the open book shows its pages', () => {
  // Catches: pictures or nothing where the sheets should be, a button that waits for them, the
  // wrong pages or their order, a picture stretched, cropped or at cover size, an open book or text
  // that grows when they arrive, a picture read aloud, old pictures kept after reading on.
  test('F070_AC1_picturesAppearInPlace', async () => {
    test.setTimeout(180_000)
    const title = await expectedTitleOf(OUTLINE)
    const { folder, userDataDir } = await reading('outline.pdf', OUTLINE, 4)
    // a first run reads the title, so nothing but the pictures changes later
    const first = await launch(userDataDir)
    await expect(readingNowSection(first.window).locator('h4')).toHaveText(title, { timeout: 15_000 })
    await first.close({ keepUserData: true })

    const launched = await launchHeld(userDataDir)
    const { window } = launched
    const now = readingNowSection(window)
    const open = openBookButton(window)
    const go = now.getByRole('button', { name: 'Continue reading', exact: true })

    // held: F-069's two sheets, the title on the left one (page 4 is even)
    await expect(sheetsOf(window)).toHaveCount(2)
    const sheetTitle = sheetsOf(window).nth(0).getByText(title, { exact: true })
    await expect(sheetTitle).toBeVisible()
    expect([await css(sheetTitle, 'font-size'), await css(sheetTitle, 'font-weight')]).toEqual(['16px', '600'])
    await expect(sheetsOf(window).nth(1)).not.toContainText(title)
    await expect(open.locator('img')).toHaveCount(0)
    expect((await openPagesState(window)).state).toBe('waiting')
    await expect(go).toBeEnabled()
    await expect(open).toHaveAccessibleName(`${title}, page 4 of 8`)

    const measure = async (): Promise<Rect[]> => [
      await box(open),
      await box(sheetsOf(window).nth(0)),
      await box(sheetsOf(window).nth(1)),
      await box(now.locator('h4')),
      await box(now.locator('[data-numbers]')),
      await box(now.locator('[data-reading-progress]')),
      await box(go),
      await box(now.locator('[data-board-line]'))
    ]
    const before = await measure()
    await hold(window, false)
    await expectPictures(window, [4, 5])

    expect(await measure()).toEqual(before)
    await expect(open).toHaveAccessibleName(`${title}, page 4 of 8`)
    await expect(sheetsOf(window).nth(0)).not.toContainText(title)
    for (const [index, page] of [4, 5].entries()) {
      const img = picture(window, page)
      await expect(img).toHaveAttribute('aria-hidden', 'true')
      await expect(img).toHaveAttribute('alt', '')
      const sheet = before[1 + index]!
      const drawn = await box(img)
      expect(drawn.x).toBeGreaterThanOrEqual(sheet.x - 0.5)
      expect(drawn.y).toBeGreaterThanOrEqual(sheet.y - 0.5)
      expect(drawn.x + drawn.width).toBeLessThanOrEqual(sheet.x + sheet.width + 0.5)
      expect(drawn.y + drawn.height).toBeLessThanOrEqual(sheet.y + sheet.height + 0.5)
      expect(Math.abs(drawn.x + drawn.width / 2 - (sheet.x + sheet.width / 2))).toBeLessThanOrEqual(1)
      expect(Math.abs(drawn.y + drawn.height / 2 - (sheet.y + sheet.height / 2))).toBeLessThanOrEqual(1)
      expect(await css(img, 'object-fit')).toBe('contain')
      // twice the drawn size: a 432 x 648 page in a 352 x 496 box
      const natural = (await img.evaluate((el) => (el as unknown as { naturalHeight: number }).naturalHeight)) as number
      expect(Math.abs(natural - 496)).toBeLessThanOrEqual(2)
    }
    const state = await openPagesState(window)
    expect(state).toMatchObject({ pages: [4, 5], direction: 'ltr', state: 'ready', renders: 2 })

    // read on: the Library then shows the new pages, not the kept ones
    await go.click()
    await expectCurrentPage(window, 4)
    // the spread is drawn: the reading view takes keys
    await waitRendered(window, 2)
    await window.keyboard.press('ArrowRight')
    await expect.poll(async () => (await getOpenBook(window))?.currentPage).toBe(6)
    // the Library reads the saved page, which is written 300 ms after the turn
    await expectSavedPage(userDataDir, folder.path('outline.pdf'), 6)
    await window.keyboard.press('Control+l')
    await expect(open).toHaveAccessibleName(`${title}, page 6 of 8`, { timeout: 15_000 })
    await expectPictures(window, [6, 7])
    await launched.close({ keepUserData: true })

    // the button works before the pictures are there
    const again = await launchHeld(userDataDir)
    await readingNowSection(again.window).getByRole('button', { name: 'Continue reading', exact: true }).click()
    await expectCurrentPage(again.window, 6)
  })

  // Catches: the pages left in left-to-right order, the direction not sent by the scan, the edge
  // lines not mirrored, the title of the waiting sheets on the side the picture will not take.
  test('F070_AC3_rtlOpenBook', async () => {
    test.setTimeout(120_000)
    const { userDataDir } = await reading('rtl.pdf', RTL, 4, 'rtl')
    const { window } = await launchHeld(userDataDir)
    const open = openBookButton(window)
    const name = (await readingNowSection(window).locator('h4').textContent()) ?? ''
    const held = await sheetsByPlace(window)
    expect(held).toHaveLength(2)
    expect(held[1]!.text).toContain(name)
    expect(held[0]!.text).toBe('')

    await hold(window, false)
    await expectPictures(window, [4, 5])
    expect((await box(picture(window, 4))).x).toBeGreaterThan((await box(picture(window, 5))).x)
    expect((await openPagesState(window)).direction).toBe('rtl')
    // page 4 of 12: left 1 + round(4 x 2/3) = 4 lines, right 1 + round(4 x 1/3) = 2, 2 px each
    const edges = await Promise.all((await open.locator('[data-edge]').all()).map(box))
    expect(edges.sort((a, b) => a.x - b.x).map((edge) => Math.round(edge.width))).toEqual([8, 4])
  })

  // Catches: no chapter, the sub-chapter instead of F-038's, a line that appears late and pushes
  // the page line down, a leftover chapter or a placeholder on a book without chapters.
  test('F070_AC4_chapterLineKeepsItsRoom', async () => {
    test.setTimeout(150_000)
    const { userDataDir } = await reading('outline.pdf', OUTLINE, 4)
    const launched = await launchHeld(userDataDir)
    const { window } = launched
    const now = readingNowSection(window)
    const line = now.locator('[data-chapter]')
    /** The page line's distance below the title. */
    const gap = async (w: Page): Promise<number> => {
      const section = readingNowSection(w)
      const heading = await box(section.locator('h4'))
      return (await box(section.locator('[data-numbers]'))).y - (heading.y + heading.height)
    }
    await expect(line).toHaveText('')
    const held = await gap(window)

    await hold(window, false)
    await expect(line).toHaveText('Part One', { timeout: 20_000 })
    await expectPictures(window, [4, 5])
    expect(await gap(window)).toBe(held)
    expect(await css(line, 'color')).toBe(await tokenValue(window, 'color', '--text-muted'))
    const [heading, chapter, numbers] = [
      await box(now.locator('h4')),
      await box(line),
      await box(now.locator('[data-numbers]'))
    ]
    expect(chapter.y).toBeGreaterThanOrEqual(heading.y + heading.height - 0.5)
    expect(chapter.y + chapter.height).toBeLessThanOrEqual(numbers.y + 0.5)
    expect(Math.abs(chapter.height - 20)).toBeLessThanOrEqual(0.5)
    expect((await openPagesState(window)).chapter).toBe('Part One')
    await launched.close()

    // rtl.pdf has no table of contents
    const plain = await reading('rtl.pdf', RTL, 4)
    const second = await launch(plain.userDataDir)
    await expectPictures(second.window, [4, 5])
    await expect(readingNowSection(second.window).locator('[data-chapter]')).toHaveText('')
    expect((await openPagesState(second.window)).chapter).toBeNull()
    expect(Math.abs((await gap(second.window)) - held)).toBeLessThanOrEqual(0.5)
  })

  // Catches: pictures left white in Sepia and Dark, a filter of its own, a render per theme.
  test('F070_AC5_themeFilterNoNewRender', async () => {
    test.setTimeout(120_000)
    const { userDataDir } = await reading('outline.pdf', OUTLINE, 4)
    const { window } = await launch(userDataDir)
    await expectPictures(window, [4, 5])
    const img = picture(window, 4)
    const src = await img.getAttribute('src')
    const { renders } = await openPagesState(window)
    expect(await css(img, 'filter')).toBe('none')

    for (const theme of ['Sepia', 'Dark'] as const) {
      await openSurfaceWithKey(window)
      await chooseOnSurface(window, 'Theme', theme)
      await closeSurface(window)
      const filter = await tokenValue(window, 'filter', '--page-filter')
      expect(filter).not.toBe('none')
      for (const page of [4, 5]) await expect(picture(window, page)).toHaveCSS('filter', filter)
    }
    // "no new render" has no state to wait for: give a wrong implementation time to start one
    await window.waitForTimeout(1000)
    expect((await openPagesState(window)).renders).toBe(renders)
    expect(await img.getAttribute('src')).toBe(src)
  })

  // Catches: a picture or the chapter written to disk or to the log, a job with no time limit, the
  // sheets emptied or an error shown when the pictures can't be had.
  test('F070_AC6_heldRenderCancelledNothingLogged', async () => {
    test.setTimeout(180_000)
    const title = await expectedTitleOf(OUTLINE)
    const { userDataDir } = await reading('outline.pdf', OUTLINE, 4)
    const nothingKept = async (launched: LaunchedApp): Promise<void> => {
      const log = await logText(launched)
      for (const secret of ['Part One', 'Chapter 1 Lantern', 'Page 4', title]) expect(log).not.toContain(secret)
      const files = (await readdir(storageFolder(userDataDir), { recursive: true })).map(String)
      expect(files.filter((file) => /\.(webp|png|jpe?g|bmp)$/i.test(file))).toEqual([])
    }
    const first = await launch(userDataDir)
    await expectPictures(first.window, [4, 5])
    await expect(readingNowSection(first.window).locator('[data-chapter]')).toHaveText('Part One')
    await nothingKept(first)
    await first.close({ keepUserData: true })

    const launched = await launchHeld(userDataDir)
    const { window } = launched
    await expect.poll(async () => (await openPagesState(window)).state, { timeout: 30_000 }).toBe('failed')
    await expect(sheetsOf(window)).toHaveCount(2)
    await expect(sheetsOf(window).nth(0)).toContainText(title)
    await expect(openBookButton(window).locator('img')).toHaveCount(0)
    await expect(window.locator('[data-testid="toast"]')).toHaveCount(0)
    await expect(readingNowSection(window).getByRole('button', { name: 'Continue reading', exact: true })).toBeEnabled()
    await nothingKept(launched)
  })
})
