import { expect, test, type Page } from '@playwright/test'
import { expectedWindowTitle } from './helpers/titles'
import { copyFile, rm, stat } from 'node:fs/promises'
import { book, generated } from './helpers/fixtures'
import {
  launchApp,
  logLines,
  makeUserDataDir,
  type LaunchedApp
} from './helpers/launch'
import { blur, goToInput, indicator } from './helpers/navigation'
import { expectShown } from './helpers/book-spread'
import { expectSavedPage } from './helpers/book-state'
import {
  expectNativeTitle,
  expectOpenBook,
  getOpenBook,
  openPath,
  setCurrentPage,
  setReadDelay,
  toastTexts
} from './helpers/open-book'
import {
  copyToTemp,
  killApp,
  readLastBook,
  readSession,
  startWatch,
  watchEmptyStateFromStart
} from './helpers/reopen'
import { doubleClickAt } from './helpers/record'
import { libraryHeading, recentCards, recentSection } from './helpers/library'
import { expectBlocked, writeStorageFile } from './helpers/saved'
import type { OpenBookSnapshot } from '../src/shared/e2e'

const DEEPWORK = 'DeepWork.pdf'
const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const JAVA = 'java precisely.pdf'
const SPRING = 'Build+Your+API+with+Spring.pdf'

const HEADING = 'Your shelf is empty.'
const UNREADABLE = (name: string) =>
  `"${name}" couldn't be read. It may have been moved, deleted or opened by another program.`
const CHANGED = (name: string) =>
  `"${name}" has changed since you last read it, so it opened at the first page.`

/** The saver waits 300 ms after the last page change; the spec says "for at least 1 s". */
const SAVED_FOR_SURE_MS = 1000

const titleOf = (fileName: string): string => fileName.replace(/.pdf$/i, '')

const currentPageOf = async (window: Page) => (await getOpenBook(window))?.currentPage

/** Ctrl+G, type `text`, Enter. The indicator is visible first, so the labels have arrived. */
async function goTo(window: Page, text: string) {
  await expect(indicator(window)).toBeVisible()
  await window.keyboard.press('Control+g')
  await expect(goToInput(window)).toBeFocused()
  await goToInput(window).fill(text)
  await window.keyboard.press('Enter')
}

async function expectPage(window: Page, page: number) {
  await expect
    .poll(() => currentPageOf(window), { timeout: 10_000, intervals: [10, 20, 50, 100] })
    .toBe(page)
}

test.describe('reopen the last book', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []

  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    const launched = await launchApp(options)
    launches.push(launched)
    folders.push(launched.userDataDir)
    return launched
  }
  /** The next start with the same user-data folder; the page loads once (no extra reload). */
  const relaunch = (previous: LaunchedApp): Promise<LaunchedApp> =>
    launch({ userDataDir: previous.userDataDir, reload: false })

  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close({ keepUserData: true })
    launches.length = 0
    for (const folder of folders) await rm(folder, { recursive: true, force: true })
    folders.length = 0
  })

  /**
   * A normal start (D20): the Library shows with the last book first in Recent and no book open;
   * a click on that card then opens the book as `expected`, its spread is shown and the native
   * title follows.
   */
  async function expectReopened(launched: LaunchedApp, expected: OpenBookSnapshot, shown: number[]) {
    const { window } = launched
    await expect(libraryHeading(window)).toBeVisible()
    await expect(recentCards(window).first()).toBeVisible()
    await expect(recentCards(window).first()).toHaveAttribute('data-file-stem', titleOf(expected.fileName))
    expect(await getOpenBook(window)).toBeNull()
    await expect(window.getByTestId('toast')).toHaveCount(0)
    await doubleClickAt(window, recentCards(window).first())
    await expectOpenBook(launched.window, expected)
    await expectShown(launched.window, shown)
    await expectNativeTitle(launched.app, await expectedWindowTitle(expected.path))
  }

  /** Opens DeepWork in a new app and returns the app and the snapshot (page 1). */
  async function openDeepWork() {
    const launched = await launch()
    expect(await openPath(launched.window, book(DEEPWORK))).toBe('opened')
    const snapshot = await getOpenBook(launched.window)
    if (snapshot === null) throw new Error('DeepWork did not open')
    expect(snapshot.pageCount).toBe(190)
    return { launched, snapshot }
  }

  test('F026_AC1_reopenAfterKill_goTo', async () => {
    const { launched: first, snapshot } = await openDeepWork()
    await goTo(first.window, '120')
    await expectPage(first.window, 120)
    await expectShown(first.window, [120, 121])
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: snapshot.path, page: 120 })
    // and F-012 has saved the book's own page (a kill gives no chance to flush either)
    await expectSavedPage(first.userDataDir, snapshot.path, 120)

    await killApp(first.app)
    await first.close({ keepUserData: true })

    const second = await relaunch(first)
    await expectReopened(second, { ...snapshot, currentPage: 120 }, [120, 121])
    await expectBlocked(second.app)
  })

  test('F026_AC1_closeRightAfterPageTurn', async () => {
    const { launched: first, snapshot } = await openDeepWork()
    await goTo(first.window, '120')
    await expectPage(first.window, 120)
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: snapshot.path, page: 120 })
    await blur(first.window)

    // One page turn (120 -> 122), then close at once: the 300 ms save has not fired yet, so only
    // the flush from the closing window can keep this page.
    await first.window.keyboard.press('ArrowRight')
    await expectPage(first.window, 122)
    await first.close({ keepUserData: true })

    const second = await relaunch(first)
    await expectReopened(second, { ...snapshot, currentPage: 122 }, [122, 123])
    await expectBlocked(second.app)
  })

  test('F026_AC1_reopenAfterNormalClose_arrow', async () => {
    const { launched: first, snapshot } = await openDeepWork()
    await setCurrentPage(first.window, 118)
    await expectShown(first.window, [118, 119])
    await blur(first.window)
    await first.window.keyboard.press('ArrowRight')
    await expectPage(first.window, 120)
    await expectShown(first.window, [120, 121])
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: snapshot.path, page: 120 })

    await first.close({ keepUserData: true })

    const second = await relaunch(first)
    await expectReopened(second, { ...snapshot, currentPage: 120 }, [120, 121])
    await expectBlocked(second.app)
  })

  test('F026_AC1_reopenAfterEndHome', async () => {
    const { launched: first, snapshot } = await openDeepWork()
    // Page keys are ignored until the book view has mounted.
    await expectShown(first.window, [1])
    await blur(first.window)
    await first.window.keyboard.press('End')
    // 190 pages: the last spread is page 190 alone.
    await expectShown(first.window, [190])
    await expectPage(first.window, 190)
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: snapshot.path, page: 190 })
    // and F-012 has saved the book's own page (a kill gives no chance to flush either)
    await expectSavedPage(first.userDataDir, snapshot.path, 190)
    await killApp(first.app)
    await first.close({ keepUserData: true })

    const second = await relaunch(first)
    await expectReopened(second, { ...snapshot, currentPage: 190 }, [190])
    await blur(second.window)
    await second.window.keyboard.press('Home')
    await expectShown(second.window, [1])
    await expectPage(second.window, 1)
    await expect
      .poll(() => readLastBook(second.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: snapshot.path, page: 1, pageCount: 190 })
    await second.close({ keepUserData: true })

    const third = await relaunch(first)
    await expectReopened(third, { ...snapshot, currentPage: 1 }, [1])
    await expectBlocked(third.app)
  })

  test('F026_AC2_normalStartShowsTheLibraryAndOpensNothing', async () => {
    test.setTimeout(90_000)
    const first = await launch()
    expect(await openPath(first.window, book(BUDDHA))).toBe('opened')
    const snapshot = await getOpenBook(first.window)
    if (snapshot === null) throw new Error('Buddha did not open')
    await setCurrentPage(first.window, 30)
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: snapshot.path, page: 30 })
    await first.close({ keepUserData: true })

    const second = await relaunch(first)
    const { app, window } = second
    await setReadDelay(app, 1500)
    await watchEmptyStateFromStart(window)
    await window.reload()

    // The start shows the Library, never the empty state and never a loading indicator.
    await expect(libraryHeading(window)).toBeVisible()
    await expect(recentCards(window).first()).toHaveAttribute('data-file-stem', titleOf(BUDDHA))
    await window.waitForTimeout(500) // time for a wrong reopen to show up
    expect(await getOpenBook(window)).toBeNull()
    await expect(window.getByTestId('loading-indicator')).toHaveCount(0)
    const watch = await startWatch(window)
    expect(watch.emptySeen, 'the empty state appeared at the start').toBe(false)
    expect(watch.loadingSeen).toEqual([])

    // Opening from Recent is slow here, so its indicator shows, then the saved page.
    await doubleClickAt(window, recentCards(window).first())
    await expect(window.getByTestId('loading-indicator')).toBeVisible({ timeout: 5000 })
    await expectOpenBook(window, { ...snapshot, currentPage: 30 })
    await setReadDelay(app, 0)
    await expectBlocked(app)
  })

  test('F026_AC3_missingFileShowsMessageKeepsLastBook', async () => {
    const copy = await copyToTemp(book(BUDDHA), 'Missing Soon.pdf')
    folders.push(copy.dir)
    const first = await launch()
    expect(await openPath(first.window, copy.path)).toBe('opened')
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ page: 1, pageCount: 65 })
    const before = await readLastBook(first.userDataDir)
    expect(before).toMatchObject({ page: 1, pageCount: 65 })
    await first.close({ keepUserData: true })

    await rm(copy.path)
    const second = await relaunch(first)

    // Only a Missing book is recent: the Recent row still shows (no empty state), so it can be removed.
    await expect(recentSection(second.window)).toBeVisible()
    await expect(recentSection(second.window).getByText('Missing', { exact: true })).toBeVisible()
    await expect(second.window.getByText(HEADING)).toHaveCount(0)
    // A normal start opens nothing, so there is no message until the reader opens the card.
    await expect(second.window.getByTestId('toast')).toHaveCount(0)
    expect(await getOpenBook(second.window)).toBeNull()
    // Opening the Missing card tries the file and says so.
    await doubleClickAt(second.window, recentCards(second.window).first())
    await expect(second.window.getByTestId('toast')).toHaveCount(1)
    expect(await toastTexts(second.window)).toEqual([UNREADABLE('Missing Soon.pdf')])
    expect(await getOpenBook(second.window)).toBeNull()

    // `lastBook` is kept as it was, so the next start tries again.
    await second.window.waitForTimeout(SAVED_FOR_SURE_MS)
    expect(await readLastBook(second.userDataDir)).toEqual(before)
    await expectBlocked(second.app)
    await second.close({ keepUserData: true })
    expect(await readLastBook(second.userDataDir)).toEqual(before)
  })

  test('F026_AC4_replacedFileOpensFirstPageWithToast', async () => {
    const copy = await copyToTemp(book(JAVA), 'Changing Book.pdf')
    folders.push(copy.dir)
    const first = await launch()
    expect(await openPath(first.window, copy.path)).toBe('opened')
    const opened = await getOpenBook(first.window)
    if (opened === null) throw new Error('the copy did not open')
    expect(opened.pageCount).toBe(119)
    await setCurrentPage(first.window, 40)
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: opened.path, page: 40 })
    const before = (await readLastBook(first.userDataDir)) as { fingerprint: string }
    expect(before).toMatchObject({ path: opened.path, page: 40, pageCount: 119 })
    await first.close({ keepUserData: true })

    // The same file name now holds another PDF.
    await copyFile(generated('one-page.pdf'), copy.path)
    const newSize = (await stat(copy.path)).size

    const second = await relaunch(first)
    await expect(recentCards(second.window).first()).toBeVisible()
    await doubleClickAt(second.window, recentCards(second.window).first())
    await expectOpenBook(second.window, {
      path: opened.path,
      fileName: 'Changing Book.pdf',
      pageCount: 1,
      currentPage: 1
    })
    await expect(second.window.getByTestId('toast')).toHaveCount(1)
    expect(await toastTexts(second.window)).toEqual([CHANGED('Changing Book.pdf')])

    // After 1 s `lastBook` describes the new file.
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(second.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: opened.path, page: 1, pageCount: 1, fileSize: newSize })
    const after = (await readLastBook(second.userDataDir)) as { fingerprint: string }
    expect(after).toMatchObject({ path: opened.path, page: 1, pageCount: 1, fileSize: newSize })
    expect(typeof after.fingerprint).toBe('string')
    expect(after.fingerprint).not.toBe('')
    expect(after.fingerprint).not.toBe(before.fingerprint)
    await expectBlocked(second.app)
  })

  test('F026_AC5_switchBooksReopensNewest', async () => {
    const first = await launch()
    expect(await openPath(first.window, book(JAVA))).toBe('opened')
    expect(await openPath(first.window, book(SPRING))).toBe('opened')
    const snapshot = await getOpenBook(first.window)
    if (snapshot === null) throw new Error('Spring did not open')
    expect(snapshot.fileName).toBe(SPRING)
    await goTo(first.window, '50')
    await expectPage(first.window, 50)
    // The debounced save has written the page: wait for it, not a fixed time.
    await expect
      .poll(() => readLastBook(first.userDataDir), { timeout: 10_000 })
      .toMatchObject({ path: snapshot.path, page: 50 })
    await first.close({ keepUserData: true })

    const second = await relaunch(first)
    await expectReopened(second, { ...snapshot, currentPage: 50 }, [50, 51])
    expect(await readLastBook(second.userDataDir)).toMatchObject({ path: snapshot.path, page: 50 })
    await expectBlocked(second.app)
  })

  test('F026_AC5_noOrEmptyOrInvalidLastBookShowsEmptyState', async () => {
    test.setTimeout(120_000)
    const buddha = book(BUDDHA)
    const cases: Array<{ label: string; session: string | null; invalid: boolean }> = [
      { label: 'no session.json', session: null, invalid: false },
      {
        label: 'lastBook null',
        session: JSON.stringify({ schemaVersion: 1, lastBook: null }),
        invalid: false
      },
      {
        label: 'lastBook invalid (page 0)',
        session: JSON.stringify({
          schemaVersion: 1,
          lastBook: { path: buddha, page: 0, pageCount: 65, fingerprint: 'fp', fileSize: 1 }
        }),
        invalid: true
      }
    ]
    for (const { label, session, invalid } of cases) {
      const userDataDir = await makeUserDataDir()
      folders.push(userDataDir)
      if (session !== null) await writeStorageFile(userDataDir, 'session.json', session)
      const launched = await launch({ userDataDir, reload: false })
      const { window } = launched

      await expect(window.getByText(HEADING), label).toBeVisible()
      await window.waitForTimeout(500) // time for a wrong reopen to show up
      expect(await getOpenBook(window), label).toBeNull()
      await expect(window.getByTestId('toast'), label).toHaveCount(0)
      if (invalid) {
        // Something that does happen: the invalid value is named in the log (never its path).
        await expect.poll(() => logLines(launched, 'lastBook'), { timeout: 5000 }).toHaveLength(1)
        expect((await logLines(launched, 'lastBook'))[0], label).not.toContain('Dr_Walpola')
      }

      // Control: with no reopen, a book the reader opens is remembered from then on.
      expect(await openPath(window, buddha), label).toBe('opened')
      const opened = await getOpenBook(window)
      await expect
        .poll(() => readLastBook(userDataDir), { timeout: 10_000 })
        .toMatchObject({ path: opened?.path, page: 1, pageCount: 65 })
      expect((await readSession(userDataDir))?.['schemaVersion'], label).toBe(1)
      await expectBlocked(launched.app)
      await launched.close()
    }
  })
})
