import { expect, test } from '@playwright/test'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { join, win32 } from 'node:path'
import { book } from './helpers/fixtures'
import {
  addViaPreload,
  addViaStore,
  getHighlights,
  removeViaPreload,
  restoreViaPreload,
  settledHighlights,
  textInput
} from './helpers/highlights'
import {
  highlightsFilePath,
  highlightsFolder,
  highlightsListing,
  keyOf,
  readHighlightsFile,
  sampleHighlight,
  writeHighlightsFile
} from './helpers/highlights-file'
import { launchApp, logLines, logText, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { openPath, toastTexts } from './helpers/open-book'
import { copyToTemp } from './helpers/reopen'
import { expectBlocked } from './helpers/saved'

const DEEPWORK = 'DeepWork.pdf'
const RAHULA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'

test.describe('highlight data errors', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []

  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    const launched = await launchApp(options)
    launches.push(launched)
    if (options?.userDataDir === undefined) folders.push(launched.userDataDir)
    return launched
  }
  const prepareUserData = async (): Promise<string> => {
    const dir = await makeUserDataDir()
    folders.push(dir)
    return dir
  }
  const copyBook = async (source: string, name: string): Promise<string> => {
    const copy = await copyToTemp(source, name)
    folders.push(copy.dir)
    return copy.path
  }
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

  test('F007_AC5_limitToastAndMainRefuses', async () => {
    const bookPath = await copyBook(book(DEEPWORK), DEEPWORK)
    const userDataDir = await prepareUserData()
    const items = Array.from({ length: 5000 }, (_, i) => sampleHighlight(i + 1, 1 + (i % 190)))
    await writeHighlightsFile(userDataDir, bookPath, items)
    const bytes = await readHighlightsFile(userDataDir, bookPath)

    const launched = await launch({ userDataDir })
    const opened = await openAndLoad(launched, bookPath)
    expect(opened.status).toBe('ok')
    expect(opened.highlights).toHaveLength(5000)

    // from the UI's path (the store): rejected with the toast, main not asked
    await expect(addViaStore(launched.window, textInput(5, 'The 5,001st.'))).rejects.toThrow()
    expect(await toastTexts(launched.window)).toContain(
      '"DeepWork.pdf" already has 5,000 highlights, the most Book Reader keeps for one book.'
    )
    // straight to main: refused too
    await expect(
      addViaPreload(launched.window, opened.bookKey as string, textInput(5, 'The 5,001st.'))
    ).rejects.toThrow()

    expect(await readHighlightsFile(userDataDir, bookPath)).toBe(bytes)
    expect((await getHighlights(launched.window)).highlights).toHaveLength(5000)
    await expectBlocked(launched.app, 0)
  })

  test('F007_AC6_damagedFileKeptAside', async () => {
    const bookPath = await copyBook(book(RAHULA), 'Rahula.pdf')
    const userDataDir = await prepareUserData()
    await writeHighlightsFile(userDataDir, bookPath, [], { raw: '{broken' })
    const key = keyOf(bookPath)

    const launched = await launch({ userDataDir })
    const opened = await openAndLoad(launched, bookPath)
    expect(opened.status).toBe('ok')
    expect(opened.highlights).toEqual([])

    const aside = (await highlightsListing(userDataDir)).filter((name) =>
      new RegExp(`^${key}\\.corrupt-\\d{8}-\\d{6}(-\\d+)?\\.json$`).test(name)
    )
    expect(aside).toHaveLength(1)
    expect(await readFile(join(highlightsFolder(userDataDir), aside[0] as string), 'utf8')).toBe('{broken')
    expect(await toastTexts(launched.window)).toContain(
      'Couldn\'t read the highlights for "Rahula.pdf". They were kept aside and the book opens without them.'
    )
    await expectBlocked(launched.app, 0)
  })

  test('F007_AC6_newerVersionReadOnly', async () => {
    const bookPath = await copyBook(book(RAHULA), 'Rahula.pdf')
    const userDataDir = await prepareUserData()
    const items = [sampleHighlight(1, 2), sampleHighlight(2, 5)]
    await writeHighlightsFile(userDataDir, bookPath, items, { schemaVersion: 999 })
    const bytes = await readHighlightsFile(userDataDir, bookPath)

    const launched = await launch({ userDataDir })
    const opened = await openAndLoad(launched, bookPath)
    expect(opened.status).toBe('ok')
    expect(opened.readOnly).toBe(true)
    expect(opened.highlights).toEqual(items)
    expect(await toastTexts(launched.window)).toContain(
      'The highlights for "Rahula.pdf" were saved by a newer version of Book Reader. You can see them but not change them.'
    )

    const key = opened.bookKey as string
    await expect(addViaPreload(launched.window, key, textInput(4, 'Not allowed.'))).rejects.toThrow()
    await expect(removeViaPreload(launched.window, key, items[0]?.id)).rejects.toThrow()
    await expect(
      restoreViaPreload(launched.window, key, [sampleHighlight(9, 6)])
    ).rejects.toThrow()
    expect(await readHighlightsFile(userDataDir, bookPath)).toBe(bytes)
    await expectBlocked(launched.app, 0)
  })

  test('F007_AC6_failedSaveRejectsThenOnlyGoodAddAfterRestart', async () => {
    const bookPath = await copyBook(book(RAHULA), 'Rahula.pdf')
    const first = await launch()
    const opened = await openAndLoad(first, bookPath)
    expect(opened.status).toBe('ok')
    const key = opened.bookKey as string

    // the write goes through `<key>.json.tmp`; a folder of that name makes it fail
    const tmpFolder = `${highlightsFilePath(first.userDataDir, bookPath)}.tmp`
    await mkdir(tmpFolder, { recursive: true })
    await expect(addViaStore(first.window, textInput(2, 'failed-one'))).rejects.toThrow()
    expect(await toastTexts(first.window)).toContain(
      'Couldn\'t save the highlights for "Rahula.pdf". Your last change wasn\'t saved.'
    )
    const unchanged = await getHighlights(first.window)
    expect(unchanged.status).toBe('ok')
    expect(unchanged.highlights).toEqual([])
    expect(await readHighlightsFile(first.userDataDir, bookPath)).toBeNull()

    await rm(tmpFolder, { recursive: true, force: true })
    const good = await addViaStore(first.window, textInput(3, 'good-one'))
    expect(good.text).toBe('good-one')

    await first.close({ keepUserData: true })
    const second = await launch({ userDataDir: first.userDataDir, reload: false })
    await openPath(second.window, bookPath)
    await expect
      .poll(async () => (await getHighlights(second.window)).highlights.length, { timeout: 15_000 })
      .toBe(1)
    const loaded = await getHighlights(second.window)
    expect(loaded.bookKey).toBe(key)
    expect(loaded.highlights.map((h) => (h.kind === 'text' ? h.text : null))).toEqual(['good-one'])
    await expectBlocked(second.app, 0)
  })

  test('F007_AC7_invalidItemKeptAndLogClean', async () => {
    const bookPath = await copyBook(book(RAHULA), 'Rahula.pdf')
    const userDataDir = await prepareUserData()
    const good = [sampleHighlight(1, 2), sampleHighlight(2, 3)]
    const invalid = { ...sampleHighlight(3, 4), page: 'x' }
    await writeHighlightsFile(userDataDir, bookPath, [good[0], invalid, good[1]])

    const launched = await launch({ userDataDir })
    const opened = await openAndLoad(launched, bookPath)
    expect(opened.status).toBe('ok')
    expect(opened.highlights).toEqual(good)
    const key = opened.bookKey as string

    // the invalid item stays in the file, unchanged, next to 3 valid ones
    const added = await addViaPreload(launched.window, key, textInput(5, 'plain text'))
    const saved = JSON.parse((await readHighlightsFile(userDataDir, bookPath)) ?? 'null') as {
      highlights: unknown[]
    }
    expect(saved.highlights).toHaveLength(4)
    expect(saved.highlights).toContainEqual(invalid)
    expect(saved.highlights).toContainEqual(added)
    expect(saved.highlights).toContainEqual(good[0])
    expect(saved.highlights).toContainEqual(good[1])

    // D10: the text and the path never reach main.log
    const secret = await addViaPreload(launched.window, key, textInput(6, 'zebra-quartz-7'))
    await removeViaPreload(launched.window, key, secret.id)
    await restoreViaPreload(launched.window, key, [secret])
    await expect(
      addViaPreload(launched.window, key, textInput(6, `zebra-quartz-7${'x'.repeat(2001 - 14)}`))
    ).rejects.toThrow()

    // something was logged (the refusal), and nothing it holds is the text or the path
    await expect
      .poll(async () => (await logLines(launched, '[highlights]')).length, { timeout: 10_000 })
      .toBeGreaterThan(0)
    const log = await logText(launched)
    expect(log).not.toContain('zebra-quartz-7')
    expect(log).not.toContain(bookPath)
    expect(log).not.toContain(win32.resolve(bookPath))
    await expectBlocked(launched.app, 0)
  })
})
