import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { copyFile, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { MainTestHook } from '../src/shared/e2e'
import { book, generated } from './helpers/fixtures'
import {
  addViaPreload,
  addViaPreloadTimed,
  addViaStore,
  getHighlights,
  removeViaPreload,
  restoreViaPreload,
  settledHighlights,
  textInput,
  UUID_V4
} from './helpers/highlights'
import {
  bookIdentity,
  highlightsFilePath,
  highlightsFolder,
  highlightsListing,
  keyOf,
  readHighlightsFile,
  sampleHighlight,
  writeHighlightsFile
} from './helpers/highlights-file'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { openPath, toastTexts } from './helpers/open-book'
import { copyToTemp, killApp } from './helpers/reopen'
import { expectBlocked } from './helpers/saved'

const DEEPWORK = 'DeepWork.pdf'
const RAHULA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const JAVA = 'java precisely.pdf'

const CHANGED_TOAST =
  '"java precisely.pdf" has changed since you highlighted it, so its 3 old highlights are hidden. They stay saved; new highlights start a fresh list.'

test.describe('highlight data', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []

  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    const launched = await launchApp(options)
    launches.push(launched)
    if (options?.userDataDir === undefined) folders.push(launched.userDataDir)
    return launched
  }
  /** A user-data folder made before launching, for tests that write files first. */
  const prepareUserData = async (): Promise<string> => {
    const dir = await makeUserDataDir()
    folders.push(dir)
    return dir
  }
  const relaunch = (previous: LaunchedApp): Promise<LaunchedApp> =>
    launch({ userDataDir: previous.userDataDir, reload: false })
  const copyBook = async (source: string, name: string): Promise<string> => {
    const copy = await copyToTemp(source, name)
    folders.push(copy.dir)
    return copy.path
  }
  const tempFolder = async (): Promise<string> => {
    const dir = await mkdtemp(join(tmpdir(), 'book-reader-highlights-'))
    folders.push(dir)
    return dir
  }
  /** Opens `path` and waits until its highlights have loaded. */
  const openAndLoad = async (launched: LaunchedApp, path: string) => {
    const outcome = await openPath(launched.window, path)
    expect(['opened', 'unchanged']).toContain(outcome)
    return settledHighlights(launched.window)
  }

  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close({ keepUserData: true })
    launches.length = 0
    for (const folder of folders) await rm(folder, { recursive: true, force: true })
    folders.length = 0
  })

  test('F007_AC1_addSavedReloadedRemovedRestored', async () => {
    const bookPath = await copyBook(book(DEEPWORK), DEEPWORK)
    const first = await launch()
    const opened = await openAndLoad(first, bookPath)
    expect(opened.status).toBe('ok')
    expect(opened.highlights).toEqual([])
    const key = opened.bookKey as string
    expect(key).toBe(keyOf(bookPath))

    // main's hook and the helper agree on where the files go; opening a book creates no file
    const dir = await first.app.evaluate(() =>
      (globalThis as unknown as { __bookReaderMainTest: MainTestHook }).__bookReaderMainTest.highlightsDir()
    )
    expect(dir).toBe(highlightsFolder(first.userDataDir))
    expect(await highlightsListing(first.userDataDir)).toEqual([])

    const input = textInput(12, 'A test sentence.')
    const added = await addViaPreload(first.window, key, input)
    expect(added).toMatchObject(input)
    expect(added.id).toMatch(UUID_V4)
    expect(new Date(added.createdAt).toISOString()).toBe(added.createdAt)

    // at the moment it resolves, the file is on disk
    const afterAdd = JSON.parse((await readHighlightsFile(first.userDataDir, bookPath)) ?? 'null')
    expect(afterAdd.schemaVersion).toBe(1)
    expect(afterAdd.book).toEqual(await bookIdentity(bookPath))
    expect(afterAdd.highlights).toEqual([added])

    // after a restart (the book is opened again; D20: the start shows the Library) the highlight is back
    await first.close({ keepUserData: true })
    const second = await relaunch(first)
    const reloaded = await openAndLoad(second, bookPath)
    expect(reloaded.status).toBe('ok')
    expect(reloaded.bookKey).toBe(key)
    expect(reloaded.highlights).toEqual([added])

    // remove, then an unknown id changes nothing
    await removeViaPreload(second.window, key, added.id)
    const emptyBytes = await readHighlightsFile(second.userDataDir, bookPath)
    expect(JSON.parse(emptyBytes ?? 'null').highlights).toEqual([])
    await removeViaPreload(second.window, key, '11111111-1111-4111-8111-111111111111')
    expect(await readHighlightsFile(second.userDataDir, bookPath)).toBe(emptyBytes)

    // restore puts back the same item
    const restored = await restoreViaPreload(second.window, key, [added])
    expect(restored).toEqual([added])
    const afterRestore = JSON.parse((await readHighlightsFile(second.userDataDir, bookPath)) ?? 'null')
    expect(afterRestore.highlights).toEqual([added])
    await expectBlocked(second.app, 0)
  })

  test('F007_AC2_addUnder500msSurvivesKill', SERIAL, async () => {
    const bookPath = await copyBook(book(DEEPWORK), DEEPWORK)
    const userDataDir = await prepareUserData()
    const existing = Array.from({ length: 1000 }, (_, i) => sampleHighlight(i + 1, 1 + (i % 190)))
    await writeHighlightsFile(userDataDir, bookPath, existing)

    const first = await launch({ userDataDir })
    const opened = await openAndLoad(first, bookPath)
    expect(opened.status).toBe('ok')
    expect(opened.highlights).toHaveLength(1000)

    const { highlight, ms } = await addViaPreloadTimed(
      first.window,
      opened.bookKey as string,
      textInput(100, 'Added just before the kill.')
    )
    expect(ms).toBeLessThan(500)
    await killApp(first.app)
    await first.close({ keepUserData: true })

    const second = await launch({ userDataDir, reload: false })
    await openPath(second.window, bookPath)
    await expect
      .poll(async () => (await getHighlights(second.window)).highlights.length, { timeout: 15_000 })
      .toBe(1001)
    const loaded = await getHighlights(second.window)
    expect(loaded.status).toBe('ok')
    expect(loaded.highlights.map((h) => h.id)).toContain(highlight.id)
    await expectBlocked(second.app, 0)
  })

  test('F007_AC3_spellingsShareKeyRenameAndCopyDoNot', async () => {
    const root = await tempFolder()
    await mkdir(join(root, 'Books'))
    await mkdir(join(root, 'Other'))
    const bookPath = join(root, 'Books', 'Rahula.pdf')
    await copyFile(book(RAHULA), bookPath)
    const otherCopy = join(root, 'Other', 'Rahula.pdf')
    await copyFile(book(RAHULA), otherCopy)
    const small = join(root, 'Books', 'one-page.pdf')
    await copyFile(generated('one-page.pdf'), small)

    const launched = await launch()
    const first = await openAndLoad(launched, bookPath)
    expect(first.status).toBe('ok')
    const key = first.bookKey as string
    const added = await addViaPreload(launched.window, key, textInput(3, 'Kept under every spelling.'))
    const oldFile = highlightsFilePath(launched.userDataDir, bookPath)
    const oldBytes = await readFile(oldFile, 'utf8')

    const spellings = [
      join(root, 'books', 'RAHULA.PDF'),
      join(root, 'Books', 'sub', '..', 'Rahula.pdf'),
      join(root, 'Books', 'Rahula.pdf').replaceAll('\\', '/')
    ]
    for (const spelling of spellings) {
      // F-001 ignores reopening the open book, so go through another book each time
      await openAndLoad(launched, small)
      const again = await openAndLoad(launched, spelling)
      expect(again.status, spelling).toBe('ok')
      expect(again.bookKey, spelling).toBe(key)
      expect(again.highlights, spelling).toEqual([added])
    }

    // renamed: a new identity, no highlights, the old file untouched
    const renamed = join(root, 'Books', 'Rahula2.pdf')
    await rename(bookPath, renamed)
    const afterRename = await openAndLoad(launched, renamed)
    expect(afterRename.bookKey).not.toBe(key)
    expect(afterRename.highlights).toEqual([])
    expect(await readFile(oldFile, 'utf8')).toBe(oldBytes)

    // the same file in another folder: its own key, no highlights
    const elsewhere = await openAndLoad(launched, otherCopy)
    expect(elsewhere.bookKey).not.toBe(key)
    expect(elsewhere.highlights).toEqual([])
    expect(await readFile(oldFile, 'utf8')).toBe(oldBytes)
    await expectBlocked(launched.app, 0)
  })

  test('F007_AC4_replacedFileWarnsPutBackReturnsAddStartsFresh', async () => {
    const javaPath = await copyBook(book(JAVA), JAVA)
    const original = await copyBook(book(JAVA), 'original-java.pdf')
    const userDataDir = await prepareUserData()
    const items = [1, 2, 3].map((n) => sampleHighlight(n, 10 * n))
    const oldFile = await writeHighlightsFile(userDataDir, javaPath, items)
    const oldBytes = await readFile(oldFile, 'utf8')
    const key = keyOf(javaPath)

    // replace the book by one-page.pdf under the same name
    await copyFile(generated('one-page.pdf'), javaPath)
    const first = await launch({ userDataDir })
    const changed = await openAndLoad(first, javaPath)
    expect(changed.status).toBe('changed')
    expect(changed.highlights).toEqual([])
    expect(changed.hiddenCount).toBe(3)
    expect(changed.bookKey).toBe(key)
    expect(await toastTexts(first.window)).toContain(CHANGED_TOAST)
    expect(await readFile(oldFile, 'utf8')).toBe(oldBytes)

    // the original put back: the 3 highlights return
    await first.close({ keepUserData: true })
    await copyFile(original, javaPath)
    const second = await relaunch(first)
    await openPath(second.window, javaPath)
    await expect
      .poll(async () => (await getHighlights(second.window)).highlights.length, { timeout: 15_000 })
      .toBe(3)
    const back = await getHighlights(second.window)
    expect(back.status).toBe('ok')
    expect(back.hiddenCount).toBe(0)
    expect(back.highlights).toEqual(items)
    expect(await readFile(oldFile, 'utf8')).toBe(oldBytes)

    // replaced again; the first add keeps the old file aside and starts fresh
    await second.close({ keepUserData: true })
    await copyFile(generated('one-page.pdf'), javaPath)
    const third = await relaunch(second)
    await openPath(third.window, javaPath)
    await expect
      .poll(async () => (await getHighlights(third.window)).status, { timeout: 15_000 })
      .toBe('changed')
    const added = await addViaStore(third.window, textInput(1, 'First on the new file.'))

    const listing = await highlightsListing(userDataDir)
    const asideNames = listing.filter((name) => name.startsWith(`${key}.changed-`))
    expect(asideNames).toHaveLength(1)
    expect(asideNames[0]).toMatch(new RegExp(`^${key}\\.changed-\\d{8}-\\d{6}(-\\d+)?\\.json$`))
    const asideBytes = await readFile(join(highlightsFolder(userDataDir), asideNames[0] as string), 'utf8')
    expect(asideBytes).toBe(oldBytes)
    const fresh = JSON.parse(await readFile(oldFile, 'utf8'))
    expect(fresh.highlights).toEqual([added])
    expect(fresh.book).toEqual(await bookIdentity(javaPath))
    expect(fresh.book.pageCount).toBe(1)

    const after = await getHighlights(third.window)
    expect(after.status).toBe('ok')
    expect(after.hiddenCount).toBe(0)
    expect(after.highlights).toEqual([added])
    await expectBlocked(third.app, 0)
  })
})
