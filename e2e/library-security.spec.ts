import { expect, test, type Page } from '@playwright/test'
import { symlink } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { generated } from './helpers/fixtures'
import { logLines, logText, type LaunchedApp } from './helpers/launch'
import {
  addFolderFromEmpty,
  bookCard,
  callBridge,
  coverFiles,
  expectCardTitles,
  libraryScope,
  libraryState,
  openBookFromLibrary,
  rescanButton,
  selectBook,
  snapshotTree,
  waitForAllCovers,
  type LibraryFolderFixture
} from './helpers/library'
import { toastTexts } from './helpers/open-book'
import { closeRecord, recordCover } from './helpers/record'
import { expectBlocked } from './helpers/saved'
import { readSettingsBytes, readSettingsFile } from './helpers/settings'
import { readTitlesBytes } from './helpers/titles'

const ONE = generated('one-page.pdf')
const TWO = generated('two-pages.pdf')

const MESSAGES = {
  corrupt: `"corrupt.pdf" is damaged and can't be opened.`,
  password: `"password.pdf" is password-protected. Password-protected PDFs aren't supported yet.`,
  notPdf: `"not-a-pdf.pdf" isn't a PDF file.`
}

const scope = libraryScope()
test.afterEach(async () => {
  await scope.cleanup()
})

async function errorFolder(): Promise<LibraryFolderFixture> {
  return scope.folder({
    'corrupt.pdf': generated('corrupt.pdf'),
    'password.pdf': generated('password.pdf'),
    'not-a-pdf.pdf': generated('not-a-pdf.pdf'),
    'two-pages.pdf': TWO
  })
}

/** Clicks the three error cards, one after another, and checks F-001's message for each file. */
async function clickErrorCards(window: Page): Promise<void> {
  for (const [title, message] of [
    ['corrupt', MESSAGES.corrupt],
    ['password', MESSAGES.password],
    ['not-a-pdf', MESSAGES.notPdf]
  ] as const) {
    await openBookFromLibrary(window, title)
    await expect.poll(() => toastTexts(window), { message: `the message for ${title}.pdf` }).toContain(message)
    // the open failed, so the library stays
    expect((await libraryState(window)).shown).toBe(true)
  }
}

/**
 * Every call the page must not be able to make. Returns how many of them went to a `library:*`
 * channel (each one has to leave exactly one refusal line in the log).
 */
async function badCalls(window: Page, folder: LibraryFolderFixture, listed: string): Promise<number> {
  const unlisted = ONE
  const dotDot = `${folder.dir}\\sub\\..\\two-pages.pdf`
  const notStrings: unknown[] = [42, null, {}, ['x']]
  let libraryCalls = 0
  const rejected = async (name: Parameters<typeof callBridge>[1], args: unknown[], what: string): Promise<void> => {
    if (name !== 'patchSaved') libraryCalls += 1
    expect(await callBridge(window, name, args), `${name} with ${what}`).toBe('rejected')
  }

  for (const name of ['libraryRead', 'libraryOpen', 'libraryGetCover'] as const) {
    await rejected(name, [unlisted], 'an unlisted path')
    await rejected(name, [dotDot], 'a .. spelling')
    for (const value of notStrings) await rejected(name, [value], `a non-string (${JSON.stringify(value)})`)
  }
  // save-cover: an unlisted path, a non-string, and bad bytes for a listed one
  await rejected('librarySaveCover', [unlisted, { $webp: 64 }], 'an unlisted path')
  await rejected('librarySaveCover', [dotDot, { $webp: 64 }], 'a .. spelling')
  await rejected('librarySaveCover', [42, { $webp: 64 }], 'a non-string path')
  await rejected('librarySaveCover', [listed, { $png: true }], 'PNG bytes')
  await rejected('librarySaveCover', [listed, { $webp: 513 * 1024 }], '513 KB of WebP')
  await rejected('librarySaveCover', [listed, 'RIFF....WEBP'], 'a string for the bytes')
  // remove-folder: an unlisted folder, a sub-folder that isn't listed, a non-string
  await rejected('libraryRemoveFolder', [folder.path('nowhere')], 'an unlisted folder')
  await rejected('libraryRemoveFolder', [`${folder.dir}\\..`], 'the parent of the folder')
  await rejected('libraryRemoveFolder', [42], 'a non-string')
  await rejected('libraryRemoveFolder', [null], 'null')
  // ADV-04 restore-folder: only a folder main removed; not a listed one, an unknown one or a non-string
  await rejected('libraryRestoreFolder', [folder.dir], 'a listed folder main never removed')
  await rejected('libraryRestoreFolder', [folder.path('nowhere')], 'an unknown folder')
  await rejected('libraryRestoreFolder', [`${folder.dir}\\..`], 'the parent of the folder')
  await rejected('libraryRestoreFolder', [42], 'a non-string')
  await rejected('libraryRestoreFolder', [null], 'null')
  // the page can't write libraryFolders (a saved:patch refusal, logged by F-023's rule)
  await rejected('patchSaved', ['settings', { libraryFolders: [folder.path('nowhere')] }], 'libraryFolders')
  return libraryCalls
}

async function expectRefusalLines(launched: LaunchedApp, count: number): Promise<void> {
  await expect
    .poll(async () => (await logLines(launched, '[library]')).filter((l) => l.includes('refused:')).length, {
      timeout: 10_000
    })
    .toBe(count)
  // F-023's own line for the saved:patch
  await expect
    .poll(async () => (await logLines(launched, '"libraryFolders"')).length, { timeout: 10_000 })
    .toBe(1)
  const line = (await logLines(launched, '"libraryFolders"'))[0] ?? ''
  expect(line).toContain('[saved]')
  expect(line).toContain('settings.json')
  expect(line).toContain('not-writable')
}

test.describe('library security', () => {
  test('F011_AC5_errorCoversNameTheReasonAndClickShowsF001Message', async () => {
    test.setTimeout(90_000)
    const folder = await errorFolder()
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['corrupt', 'not-a-pdf', 'password', 'two-pages'])
    const covers = await waitForAllCovers(window)

    const states = Object.fromEntries(covers.map((b) => [b.fileName, b.cover]))
    expect(states).toEqual({
      'corrupt.pdf': 'damaged',
      'not-a-pdf.pdf': 'not-pdf',
      'password.pdf': 'password',
      'two-pages.pdf': 'shown'
    })
    // the reason words, on their own cards
    await expect(bookCard(window, 'corrupt').getByText('Damaged')).toBeVisible()
    await expect(bookCard(window, 'password').getByText('Password-protected')).toBeVisible()
    await expect(bookCard(window, 'not-a-pdf').getByText('Not a PDF')).toBeVisible()
    await selectBook(window, bookCard(window, 'two-pages'))
    await expect(recordCover(window)).toHaveCount(1)
    await expect
      .poll(() => recordCover(window).evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth))
      .toBeGreaterThan(0)
    await closeRecord(window).click()
    // an error cover is never saved as a cover file
    expect(await coverFiles(app)).toHaveLength(1)

    // clicking an error card shows F-001's message for that file
    await clickErrorCards(window)
    await expectBlocked(app, 0)
  })

  test('F011_AC5_badLibraryCallsRejectAndChangeNothing', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'two-pages.pdf': TWO })
    const launched = await scope.launch()
    const { app, window, userDataDir } = launched
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['two-pages'])
    await waitForAllCovers(window)
    const listed = folder.path('two-pages.pdf')

    // control: the bridge does work for a listed path
    expect(await callBridge(window, 'libraryGetCover', [listed])).toBe('resolved')

    const settingsBefore = await readSettingsBytes(userDataDir)
    const coversBefore = await coverFiles(app)
    expect(settingsBefore).not.toBeNull()
    expect(coversBefore).toHaveLength(1)

    const libraryCalls = await badCalls(window, folder, listed)

    // nothing changed in memory or on disk
    await window.waitForTimeout(500)
    expect((await readSettingsBytes(userDataDir))?.toString('hex')).toBe(settingsBefore?.toString('hex'))
    expect(await coverFiles(app)).toEqual(coversBefore)
    expect((await libraryState(window)).folders).toEqual([folder.dir])
    await expectCardTitles(window, ['two-pages'])
    // one line per refused library call
    await expectRefusalLines(launched, libraryCalls)
    await expectBlocked(app, 0)
  })

  test('F011_AC5_junctionOutsideTheFolderIsSkippedAndUnreadable', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'two-pages.pdf': TWO })
    const outside = await scope.folder({ 'secret.pdf': ONE })
    // a junction inside the folder that points outside it
    await symlink(outside.dir, folder.path('link'), 'junction')
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)

    // no card for the file behind the junction, also after a new scan
    await expectCardTitles(window, ['two-pages'])
    await rescanButton(window).click()
    await window.waitForTimeout(500)
    await expectCardTitles(window, ['two-pages'])
    expect((await libraryState(window)).books.map((b) => b.fileName)).toEqual(['two-pages.pdf'])

    // reading it through the library channel is refused (through the junction, or directly)
    expect(await callBridge(window, 'libraryRead', [folder.path('link\\secret.pdf')])).toBe('rejected')
    expect(await callBridge(window, 'libraryOpen', [folder.path('link\\secret.pdf')])).toBe('rejected')
    expect(await callBridge(window, 'libraryRead', [outside.path('secret.pdf')])).toBe('rejected')
    // control: the real file of the folder reads
    expect(await callBridge(window, 'libraryRead', [folder.path('two-pages.pdf')])).toBe('resolved')
    await expectBlocked(app, 0)
  })

  test('F011_AC5_mainLogHoldsNoFolderOrBookPath', async () => {
    test.setTimeout(120_000)
    const folder = await errorFolder()
    const outside = await scope.folder({ 'secret.pdf': ONE })
    await symlink(outside.dir, folder.path('link'), 'junction')
    const launched = await scope.launch()
    const { app, window } = launched
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['corrupt', 'not-a-pdf', 'password', 'two-pages'])
    await waitForAllCovers(window)

    // the steps of the three tests above, in one launch
    await clickErrorCards(window)
    const libraryCalls = await badCalls(window, folder, folder.path('two-pages.pdf'))
    expect(await callBridge(window, 'libraryRead', [folder.path('link\\secret.pdf')])).toBe('rejected')
    await expectRefusalLines(launched, libraryCalls + 1)

    // the log has the refusals and the cover failures, but no folder path and no full book path
    const log = await logText(launched)
    expect(log).toContain('[library]')
    const lower = log.toLowerCase()
    for (const dir of [folder.dir, outside.dir]) {
      expect(lower, 'no library folder path').not.toContain(dir.toLowerCase())
      expect(lower, 'no library folder path (forward slashes)').not.toContain(dir.toLowerCase().replaceAll('\\', '/'))
      // the folder's own (random) name never appears, however the path is spelled
      expect(lower, `no part of the folder path (${basename(dir)})`).not.toContain(basename(dir).toLowerCase())
    }
    for (const name of ['corrupt.pdf', 'password.pdf', 'not-a-pdf.pdf', 'two-pages.pdf']) {
      expect(lower, `no full path of ${name}`).not.toContain(folder.path(name).toLowerCase())
    }
    expect(lower).not.toContain('secret.pdf')
    await expectBlocked(app, 0)
  })
})

test.describe('library security: titles (F-027)', () => {
  test('F027_AC6_saveBookTitleRefusesBadCalls', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'two-pages.pdf': TWO })
    const launched = await scope.launch()
    const { app, window, userDataDir } = launched
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['two-pages'])
    await waitForAllCovers(window)
    const listed = folder.path('two-pages.pdf')
    // the cover pass has saved the book's title: that is the file the bad calls must not change
    await expect.poll(async () => (await readTitlesBytes(userDataDir)) !== null, { timeout: 10_000 }).toBe(true)
    await window.waitForTimeout(500)
    const before = (await readTitlesBytes(userDataDir))?.toString('hex')
    const tree = await snapshotTree(join(userDataDir, 'BookReader', 'titles'))

    const refusalsBefore = (await logLines(launched, 'library:save-title refused')).length
    const bad: Array<[string, unknown[]]> = [
      ['an unlisted path', [ONE, 'A title']],
      ['a .. spelling', [`${folder.dir}\\sub\\..\\two-pages.pdf`, 'A title']],
      ['a number as the path', [42, 'A title']],
      ['null as the path', [null, 'A title']],
      ['a number as the title', [listed, 42]],
      ['an object as the title', [listed, {}]],
      ['undefined as the title', [listed, undefined]],
      ['a 4,001-character title', [listed, 'x'.repeat(4001)]]
    ]
    for (const [what, args] of bad) {
      expect(await callBridge(window, 'saveBookTitle', args), `saveBookTitle with ${what}`).toBe('rejected')
    }

    // nothing changed on disk, and each refusal left one line naming the channel (no title in it)
    await window.waitForTimeout(500)
    expect((await readTitlesBytes(userDataDir))?.toString('hex')).toBe(before)
    expect(await snapshotTree(join(userDataDir, 'BookReader', 'titles'))).toEqual(tree)
    await expect
      .poll(async () => (await logLines(launched, 'library:save-title refused')).length - refusalsBefore, {
        timeout: 10_000
      })
      .toBe(bad.length)
    const lines = await logLines(launched, 'library:save-title refused')
    for (const line of lines) {
      expect(line).not.toContain('A title')
      expect(line).not.toContain('xxxx')
      expect(line.toLowerCase()).not.toContain('two-pages')
    }
    // control: a listed path with a good title resolves
    expect(await callBridge(window, 'saveBookTitle', [listed, 'A good title'])).toBe('resolved')
    await expectBlocked(app, 0)
  })
})

test.describe('library security: undo after removing a folder (ADV-04)', () => {
  test('ADV04_restoreFolderTakesOnlyAFolderMainRemoved', async () => {
    test.setTimeout(90_000)
    const folder = await scope.folder({ 'two-pages.pdf': TWO })
    const other = await scope.folder({ 'secret.pdf': ONE })
    const launched = await scope.launch()
    const { app, window, userDataDir } = launched
    await addFolderFromEmpty(app, window, folder.dir)
    await expectCardTitles(window, ['two-pages'])
    const refusals = async (): Promise<number> =>
      (await logLines(launched, 'library:restore-folder refused')).length

    // a folder that was never in the library can't be put there through Undo's channel
    expect(await callBridge(window, 'libraryRestoreFolder', [other.dir])).toBe('rejected')
    expect(await callBridge(window, 'libraryRemoveFolder', [folder.dir])).toBe('resolved')
    expect(await callBridge(window, 'libraryRestoreFolder', [other.dir])).toBe('rejected')
    await expect.poll(async () => (await readSettingsFile(userDataDir))?.['libraryFolders'], { timeout: 5000 }).toEqual([])

    // the folder main removed comes back once, by any spelling of it; a second time is refused
    expect(await callBridge(window, 'libraryRestoreFolder', [`${folder.dir.toUpperCase()}/`])).toBe('resolved')
    await expect
      .poll(async () => (await readSettingsFile(userDataDir))?.['libraryFolders'], { timeout: 5000 })
      .toEqual([folder.dir])
    expect(await callBridge(window, 'libraryRestoreFolder', [folder.dir])).toBe('rejected')
    await expect.poll(refusals, { timeout: 10_000 }).toBe(3)
    const lines = await logLines(launched, 'library:restore-folder refused')
    for (const line of lines) {
      expect(line.toLowerCase()).not.toContain(basename(folder.dir).toLowerCase())
      expect(line.toLowerCase()).not.toContain(basename(other.dir).toLowerCase())
    }
    // the other folder's book never became readable
    expect(await callBridge(window, 'libraryRead', [other.path('secret.pdf')])).toBe('rejected')
    await expectBlocked(app, 0)
  })
})
