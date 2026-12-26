// F-030: Relocate book. A Missing Recent card gets a "Relocate book…" button; the moved file's
// identity is checked against the old saved data, the data moves to the new key, Recent follows.
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { booksFolder, expectCurrentPage, readBookStateText, writeBookState } from './helpers/book-state'
import { dialogCalls, stubOpenDialog } from './helpers/dialog'
import { generated } from './helpers/fixtures'
import { highlightsFolder, keyOf, readHighlightsFile, sampleHighlight, writeHighlightsFile } from './helpers/highlights-file'
import { settledHighlights } from './helpers/highlights'
import { logLines, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import {
  callBridge,
  libraryButton,
  libraryHeading,
  libraryScope,
  recentCard,
  recentCards,
  recentSection,
  expectRecentPage,
  openRecentBook,
  selectBook,
  snapshotTree
} from './helpers/library'
import { getOpenBook, openPath, toastTexts } from './helpers/open-book'
import {
  DIFFERENT_BOOK_TOAST,
  FAILED_TOAST,
  HAS_HIGHLIGHTS_TOAST,
  NEWER_DATA_TOAST,
  NEW_NAME,
  OLD_NAME,
  OLD_OPENED_AT,
  SUCCESS_TOAST,
  makeMovedBook,
  namesMatching,
  newWrapper,
  oldWrapper,
  recentPaths,
  relocateButton,
  relocatedName,
  replacedName,
  savedHighlights,
  selectMissing,
  setRelocateFailure,
  tabFromCardTo,
  type MovedBook
} from './helpers/relocate'
import { expectBlocked, writeStorageFile } from './helpers/saved'

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true })
  tempDirs.length = 0
})

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function launchMoved(book: MovedBook): Promise<LaunchedApp> {
  tempDirs.push(book.dir)
  const launched = await scope.launch({ userDataDir: book.userDataDir })
  await expect(recentSection(launched.window)).toBeVisible()
  await expect(oldWrapper(launched.window).getByText('Missing', { exact: true })).toBeVisible({ timeout: 15_000 })
  await expect(await selectMissing(launched.window)).toBeVisible({ timeout: 5_000 })
  return launched
}

/** The reader reaches the Missing book's button in the record with Tab and presses Enter. */
async function pressRelocate(window: Page): Promise<void> {
  const button = await selectMissing(window)
  await tabFromCardTo(window, recentCard(window, 'book'), button)
  await window.keyboard.press('Enter')
}

async function showLibrary(window: Page): Promise<void> {
  await libraryButton(window).click()
  await expect(libraryHeading(window)).toBeVisible()
  await expect(recentSection(window)).toBeVisible()
}

/** highlights\, books\ and session.json as bytes (AC-2's "byte-identical to before"). */
async function savedState(userDataDir: string): Promise<{ highlights: Record<string, string>; books: Record<string, string>; session: string }> {
  return {
    highlights: await snapshotTree(highlightsFolder(userDataDir)),
    books: await snapshotTree(booksFolder(userDataDir)),
    session: await readFile(join(storageFolder(userDataDir), 'session.json'), 'utf8')
  }
}

/** The saved files once session.json holds the window's place (saved 500 ms late) and nothing changes. */
async function settledState(userDataDir: string): ReturnType<typeof savedState> {
  await expect
    .poll(async () => (JSON.parse((await savedState(userDataDir)).session) as { window?: unknown }).window !== undefined, {
      timeout: 15_000
    })
    .toBe(true)
  let last = await savedState(userDataDir)
  await expect
    .poll(
      async () => {
        await pause(700)
        const next = await savedState(userDataDir)
        const same = JSON.stringify(next) === JSON.stringify(last)
        last = next
        return same
      },
      { timeout: 15_000 }
    )
    .toBe(true)
  return last
}

/** AC-1's files on disk once the relocate is done (`extraRecent`: other Recent paths that stay). */
async function expectAc1Disk(book: MovedBook, extraRecent: string[] = []): Promise<void> {
  const { userDataDir, oldPath, newPath } = book
  const oldKey = keyOf(oldPath)
  const newKey = keyOf(newPath)
  const hlDir = highlightsFolder(userDataDir)
  const bkDir = booksFolder(userDataDir)

  const oldHl = JSON.parse(book.oldHighlightsText) as { book: Record<string, unknown>; highlights: unknown[] }
  const oldBk = JSON.parse(book.oldBooksText) as { book: Record<string, unknown> }
  await expect
    .poll(async () => JSON.parse((await readHighlightsFile(userDataDir, newPath)) ?? 'null'), { timeout: 10_000 })
    .toMatchObject({ schemaVersion: 1, book: { ...oldHl.book, path: newPath }, highlights: oldHl.highlights })
  await expect
    .poll(async () => JSON.parse((await readBookStateText(userDataDir, newPath)) ?? 'null'), { timeout: 10_000 })
    .toMatchObject({ schemaVersion: 1, book: { ...oldBk.book, path: newPath }, page: 3 })

  for (const [dir, text] of [
    [hlDir, book.oldHighlightsText],
    [bkDir, book.oldBooksText]
  ] as const) {
    const kept = await namesMatching(dir, relocatedName(oldKey))
    expect(kept).toHaveLength(1)
    expect(await readFile(join(dir, kept[0] ?? ''), 'utf8')).toBe(text)
    expect(await namesMatching(dir, new RegExp(`^${oldKey}\\.json$`))).toEqual([])
    expect(await namesMatching(dir, new RegExp(`^${newKey}\\.json$`))).toHaveLength(1)
  }
  await expect.poll(() => recentPaths(userDataDir).then((p) => p.sort()), { timeout: 10_000 }).toEqual([newPath, ...extraRecent].sort())
}

test.describe('F-030 relocate book', () => {
  // wrong implementation caught: the button on every card / after the card in DOM order / a toast
  // that isn't the spec's / data left under the old key / Recent still holding the old path
  test('F030_AC1_reconnectsMovedBook', async () => {
    test.setTimeout(180_000)
    const two = generated('two-pages.pdf')
    const book = await makeMovedBook({ extraRecent: [{ path: two, openedAt: '2026-11-19T10:00:00.000Z' }] })
    const { app, window, userDataDir } = await launchMoved(book)

    // the button is in the Missing book's record only
    await expect(await selectMissing(window)).toBeVisible()
    await expect(relocateButton(await selectBook(window, recentCard(window, 'two-pages')))).toHaveCount(0)

    await stubOpenDialog(app, book.newPath)
    await pressRelocate(window)

    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toEqual([SUCCESS_TOAST(NEW_NAME)])
    const [call] = await dialogCalls(app)
    expect(call?.title).toBe(`Find "${OLD_NAME}"`)
    expect(call?.properties).toContain('openFile')
    expect(call?.filters?.some((f) => f.extensions.includes('pdf'))).toBe(true)

    await expect(oldWrapper(window)).toHaveCount(0)
    await expect(newWrapper(window)).toBeVisible()
    await expect(newWrapper(window).getByText('Missing', { exact: true })).toHaveCount(0)
    await expectRecentPage(window, 'renamed book', 3, 4)

    await expectAc1Disk(book, [two])
    const session = JSON.parse(await readFile(join(storageFolder(userDataDir), 'session.json'), 'utf8')) as {
      recentBooks: Array<{ path: string; openedAt: string }>
    }
    expect(session.recentBooks.find((e) => e.path === book.newPath)?.openedAt).toBe(OLD_OPENED_AT)

    // opening it shows page 3, both highlights and the note
    await openRecentBook(window, 'renamed book')
    await expectCurrentPage(window, 3)
    const state = await settledHighlights(window)
    expect(state.highlights.map((h) => h.id)).toEqual((savedHighlights() as Array<{ id: string }>).map((h) => h.id))
    expect(state.highlights.filter((h) => h.note === 'a note to keep')).toHaveLength(1)
    await expectBlocked(app, 0)
  })

  // wrong implementation caught: writes before the identity check / a "reconnect anyway" /
  // a toast on cancel / a button that stays disabled after a refusal
  test('F030_AC2_refusesOtherBookAndCancel', async () => {
    test.setTimeout(180_000)
    const book = await makeMovedBook()
    const { app, window, userDataDir } = await launchMoved(book)
    const before = await settledState(userDataDir)

    await stubOpenDialog(app, generated('one-page.pdf'))
    await pressRelocate(window)
    await expect
      .poll(() => toastTexts(window), { timeout: 20_000 })
      .toEqual([DIFFERENT_BOOK_TOAST('one-page.pdf', OLD_NAME)])
    await pause(500)
    expect(await savedState(userDataDir)).toEqual(before)
    await expect(oldWrapper(window).getByText('Missing', { exact: true })).toBeVisible()

    // cancel: the dialog is shown again, nothing changes and no new toast appears
    const toasts = await toastTexts(window)
    await stubOpenDialog(app, null)
    await (await selectMissing(window)).click()
    await expect.poll(async () => (await dialogCalls(app)).length, { timeout: 10_000 }).toBe(1)
    await pause(700)
    expect(await toastTexts(window)).toEqual(toasts)
    expect(await savedState(userDataDir)).toEqual(before)
    await expect(oldWrapper(window).getByText('Missing', { exact: true })).toBeVisible()
    await expectBlocked(app, 0)
  })

  // wrong implementation caught: overwrites the earlier new-key file / leaves the open book open /
  // leaves two cards / forgets the old openedAt page
  test('F030_AC3_replacesEarlierTargetFile', async () => {
    test.setTimeout(180_000)
    const book = await makeMovedBook({
      extraRecent: [],
      beforeLaunch: async (b) => {
        await writeBookState(b.userDataDir, b.newPath, 1)
        const text = JSON.parse(await readFile(join(storageFolder(b.userDataDir), 'session.json'), 'utf8')) as {
          recentBooks: unknown[]
        }
        text.recentBooks.push({ path: b.newPath, openedAt: '2026-11-21T10:00:00.000Z' })
        await writeStorageFile(b.userDataDir, 'session.json', JSON.stringify({ schemaVersion: 1, lastBook: null, ...text }))
      }
    })
    const { app, window, userDataDir } = await launchMoved(book)
    await expect(recentCards(window)).toHaveCount(2)
    // the moved file is open at its new place
    expect(await openPath(window, book.newPath)).toBe('opened')
    await showLibrary(window)
    await pause(800)
    const earlier = await readBookStateText(userDataDir, book.newPath)
    expect(earlier).not.toBeNull()

    await stubOpenDialog(app, book.newPath)
    await pressRelocate(window)
    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toEqual([SUCCESS_TOAST(NEW_NAME)])

    expect(await getOpenBook(window)).toBeNull()
    const replaced = await namesMatching(booksFolder(userDataDir), replacedName(keyOf(book.newPath)))
    expect(replaced).toHaveLength(1)
    expect(await readFile(join(booksFolder(userDataDir), replaced[0] ?? ''), 'utf8')).toBe(earlier)
    await expect(recentCards(window)).toHaveCount(1)
    await expect(oldWrapper(window)).toHaveCount(0)
    await expectRecentPage(window, 'renamed book', 3, 4)
    await expectAc1Disk(book)
    await expectBlocked(app, 0)
  })

  // wrong implementation caught: merges or overwrites a target that has highlights of its own
  test('F030_AC3_refusesTargetWithHighlights', async () => {
    test.setTimeout(180_000)
    const book = await makeMovedBook({
      beforeLaunch: async (b) => {
        await writeHighlightsFile(b.userDataDir, b.newPath, [sampleHighlight(9, 2)])
      }
    })
    const { app, window, userDataDir } = await launchMoved(book)
    await pause(500)
    const before = await savedState(userDataDir)

    await stubOpenDialog(app, book.newPath)
    await pressRelocate(window)
    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toEqual([HAS_HIGHLIGHTS_TOAST(NEW_NAME)])
    await pause(500)
    expect(await savedState(userDataDir)).toEqual(before)
    await expect(oldWrapper(window).getByText('Missing', { exact: true })).toBeVisible()
    await expectBlocked(app, 0)
  })

  // wrong implementation caught: no undo of the copied highlights file / the earlier new-key file
  // lost / the old files moved before the write succeeded / a second try that can't finish
  test('F030_AC4_failedBooksWriteLeavesOldPlace', async () => {
    test.setTimeout(180_000)
    let earlier = ''
    const book = await makeMovedBook({
      beforeLaunch: async (b) => {
        earlier = await writeBookState(b.userDataDir, b.newPath, 1)
      }
    })
    const { app, window, userDataDir } = await launchMoved(book)
    await pause(500)
    const before = await savedState(userDataDir)
    const newKey = keyOf(book.newPath)

    await setRelocateFailure(app, 'new-books')
    await stubOpenDialog(app, book.newPath)
    await pressRelocate(window)
    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toEqual([FAILED_TOAST(OLD_NAME)])

    const hl = highlightsFolder(userDataDir)
    const bk = booksFolder(userDataDir)
    expect(await readFile(join(hl, `${keyOf(book.oldPath)}.json`), 'utf8')).toBe(book.oldHighlightsText)
    expect(await readFile(join(bk, `${keyOf(book.oldPath)}.json`), 'utf8')).toBe(book.oldBooksText)
    expect(await namesMatching(hl, new RegExp(`^${newKey}`))).toEqual([])
    expect(await namesMatching(bk, new RegExp(`^${newKey}`))).toEqual([`${newKey}.json`])
    expect(await readBookStateText(userDataDir, book.newPath)).toBe(earlier)
    expect(await snapshotTree(hl)).toEqual(before.highlights)
    expect(await snapshotTree(bk)).toEqual(before.books)
    await expect(oldWrapper(window).getByText('Missing', { exact: true })).toBeVisible()

    // a second try works
    await (await selectMissing(window)).click()
    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toContain(SUCCESS_TOAST(NEW_NAME))
    await expectAc1Disk(book)
    await expectBlocked(app, 0)
  })

  // wrong implementation caught: the old files kept aside although Recent wasn't saved / a card
  // that follows the new path for one session only / a retry that fails on the leftover copies
  test('F030_AC4_failedSessionPatchThenRetry', async () => {
    test.setTimeout(180_000)
    const book = await makeMovedBook()
    const { app, window, userDataDir } = await launchMoved(book)
    await pause(500)

    await setRelocateFailure(app, 'session')
    await stubOpenDialog(app, book.newPath)
    await pressRelocate(window)
    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toEqual([FAILED_TOAST(OLD_NAME)])

    const oldKey = keyOf(book.oldPath)
    expect(await readFile(join(highlightsFolder(userDataDir), `${oldKey}.json`), 'utf8')).toBe(book.oldHighlightsText)
    expect(await readFile(join(booksFolder(userDataDir), `${oldKey}.json`), 'utf8')).toBe(book.oldBooksText)
    expect(await namesMatching(highlightsFolder(userDataDir), relocatedName(oldKey))).toEqual([])
    expect(await namesMatching(booksFolder(userDataDir), relocatedName(oldKey))).toEqual([])
    expect(await recentPaths(userDataDir)).toEqual([book.oldPath])
    await expect(oldWrapper(window).getByText('Missing', { exact: true })).toBeVisible()

    await (await selectMissing(window)).click()
    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toContain(SUCCESS_TOAST(NEW_NAME))
    await expectRecentPage(window, 'renamed book', 3, 4)
    await expect(oldWrapper(window)).toHaveCount(0)
    await expectAc1Disk(book)
    await expectBlocked(app, 0)
  })

  // wrong implementation caught: moves data written by a newer Book Reader (or shows another toast)
  test('F030_AC4_newerSavedDataIsReadOnly', async () => {
    test.setTimeout(180_000)
    const book = await makeMovedBook({ highlightsSchemaVersion: 999 })
    const { app, window, userDataDir } = await launchMoved(book)
    await pause(500)
    const before = await savedState(userDataDir)

    await stubOpenDialog(app, book.newPath)
    await pressRelocate(window)
    await expect.poll(() => toastTexts(window), { timeout: 20_000 }).toEqual([NEWER_DATA_TOAST(OLD_NAME)])
    await pause(500)
    expect(await savedState(userDataDir)).toEqual(before)
    await expect(oldWrapper(window).getByText('Missing', { exact: true })).toBeVisible()
    await expectBlocked(app, 0)
  })

  // wrong implementation caught: a page call that skips the Missing check (or logs a path)
  test('F030_AC5_refusedCallLogsNoPath', async () => {
    test.setTimeout(120_000)
    const two = generated('two-pages.pdf')
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'session.json',
      JSON.stringify({ schemaVersion: 1, lastBook: null, recentBooks: [{ path: two, openedAt: OLD_OPENED_AT }] })
    )
    const launched = await scope.launch({ userDataDir })
    const { app, window } = launched
    await expect(recentSection(window)).toBeVisible()
    await pause(500)
    const before = {
      highlights: await snapshotTree(highlightsFolder(userDataDir)),
      books: await snapshotTree(booksFolder(userDataDir))
    }

    const identity = { path: two, fingerprint: 'fp', pageCount: 2, fileSize: 1 }
    expect(await callBridge(window, 'relocateBook', [two, identity])).toBe('rejected')

    expect({
      highlights: await snapshotTree(highlightsFolder(userDataDir)),
      books: await snapshotTree(booksFolder(userDataDir))
    }).toEqual(before)
    const lines = await logLines(launched, '[relocate] refused')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/\[relocate\] refused book:relocate: "oldPath" \(not-missing\)/)
    expect(lines[0]).not.toContain('two-pages')
    expect(lines[0]).not.toContain(two)
    await expectBlocked(app as ElectronApplication, 0)
  })
})
