import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import { copyFile, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expectInnerSize, expectNoPageErrors, expectShown, setContentSize, waitRendered } from './helpers/book-spread'
import { bookIdentity, keyOf } from './helpers/highlights-file'
import { generated, book } from './helpers/fixtures'
import { launchApp, logLines, logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import { backKey, dispatchKeys, forwardKey, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage, toastTexts } from './helpers/open-book'
import {
  blockOcrFolder,
  cer,
  forceOcr,
  getOcrPage,
  holdOcr,
  ocrBookFolder,
  ocrChip,
  ocrFiles,
  ocrFolder,
  ocrState,
  pagesRead,
  pressToPrerendered,
  readOcrFile,
  readOcrFileText,
  sentences,
  setOcrFailure,
  sentenceText,
  sleep,
  waitOcrDone,
  watchOcrChip,
  wordUnion
} from './helpers/ocr'
import { doubleClickAt } from './helpers/record'
import { copyToTemp } from './helpers/reopen'
import { recentCards } from './helpers/library'
import { renderedPages, waitWindowIdle, watchCanvasLog, workingSetByType, writeResult, type WorkingSetByType } from './helpers/render-window'
import { writeBookState } from './helpers/book-state'
import {
  chooseSetting,
  openSettingsWithButton,
  readSettingsFile,
  settingsClose,
  settingsRadio,
  writeSettingsFile
} from './helpers/settings'

const GROUP = 'Read text on scanned pages' as const
const ENGINE_TOAST =
  "Couldn't start text recognition, so scanned pages can't be searched or highlighted as text. " +
  'Everything else works as before.'
const PRODUCTION_CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'"

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

test.describe('OCR for scanned pages', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []

  test.afterEach(async () => {
    for (const launched of launches) await launched.close()
    launches.length = 0
    for (const folder of folders) await rm(folder, { recursive: true, force: true })
    folders.length = 0
  })

  /** Launches the app in `userDataDir` (a new folder by default); closed after the test. */
  // The setting defaults to Automatically (F-020): a first launch in a folder seeds 'auto' anyway, unless `auto` is false (then the default applies).
  async function launch(userDataDir?: string, auto = true): Promise<LaunchedApp> {
    const dir = userDataDir ?? (await newUserData())
    if (auto && (await readSettingsFile(dir)) === null) await writeSettingsFile(dir, { schemaVersion: 1, ocr: 'auto' })
    const launched = await launchApp({ userDataDir: dir })
    launches.push(launched)
    return launched
  }
  /** Closes a launch but keeps its user-data folder (a relaunch follows). */
  async function closeKeeping(launched: LaunchedApp): Promise<void> {
    await launched.close({ keepUserData: true })
    launches.splice(launches.indexOf(launched), 1)
  }
  async function copyOf(fixture: string, name: string): Promise<string> {
    const { dir, path } = await copyToTemp(generated(fixture), name)
    folders.push(dir)
    return path
  }
  async function newUserData(): Promise<string> {
    const dir = await makeUserDataDir()
    folders.push(dir)
    return dir
  }
  async function expectOpened(launched: LaunchedApp, path: string): Promise<void> {
    expect(await openPath(launched.window, path)).toBe('opened')
    await waitRendered(launched.window, 1)
  }

  test('F019_AC1_readsShownSpreadFirstAccuratelyAndCaches', async () => {
    test.setTimeout(240_000)
    const userDataDir = await newUserData()
    const path = await copyOf('ocr-text.pdf', 'ocr-text.pdf')
    await writeBookState(userDataDir, path, 2)
    const launched = await launch(userDataDir)
    const { window } = launched
    await watchOcrChip(window)
    expect(await openPath(window, path)).toBe('opened')
    await expectShown(window, [2, 3])

    await waitOcrDone(window, 4, 60_000)
    const read = await pagesRead(launched)
    expect(read.length, 'four pages were read').toBe(4)
    expect([2, 3], `the first page read was ${read[0]}`).toContain(read[0])

    // The chip showed its progress while it worked, and is gone now.
    const chip = await ocrChip(window)
    expect(chip.texts.length, 'the chip showed').toBeGreaterThan(0)
    for (const text of chip.texts) expect(text).toMatch(/^Reading scanned pages · \d of 4$/)
    expect(chip.visible).toBe(false)

    // Accuracy: S1 and S2 on page 2, S4 on the /Rotate 90 page 4.
    const page2 = await getOcrPage(window, 2)
    const page4 = await getOcrPage(window, 4)
    expect(page2).not.toBeNull()
    expect(page4).not.toBeNull()
    if (page2 === null || page4 === null) return
    const SENTENCES = await sentences()
    for (const [id, ocrPage] of [['S1', page2], ['S2', page2], ['S4', page4]] as const) {
      const sentence = SENTENCES[id]
      const rate = cer(sentenceText(ocrPage, sentence), sentence.text)
      expect(rate, `${id}: character error rate (${sentenceText(ocrPage, sentence)})`).toBeLessThanOrEqual(0.02)
    }

    // S1's word boxes, united, lie within 4 PDF units of its line box.
    const s1 = SENTENCES.S1.lines[0]
    const union = wordUnion(page2, s1.box)
    expect(union, 'S1 has word boxes').not.toBeNull()
    for (let i = 0; i < 4; i++) {
      expect(Math.abs((union ?? [])[i] - s1.box[i]), `S1 box edge ${i}: ${JSON.stringify(union)}`).toBeLessThanOrEqual(4)
    }

    // The cache: page-1 ... page-4 with the format, language and the book's identity.
    const identity = await bookIdentity(path)
    expect(await ocrFiles(userDataDir, path)).toEqual(['page-1.json', 'page-2.json', 'page-3.json', 'page-4.json'])
    for (let n = 1; n <= 4; n++) {
      const file = await readOcrFile(userDataDir, path, n)
      expect(file, `page-${n}.json`).toMatchObject({
        format: 1,
        lang: 'eng',
        page: n,
        book: { fingerprint: identity.fingerprint, pageCount: 4, fileSize: identity.fileSize }
      })
    }
    await expectNoPageErrors(launched)
  })

  test('F019_AC1_onlyScannedPagesAreRead_mixedAndTextBooks', async () => {
    test.setTimeout(180_000)
    const mixed = await launch()
    await watchOcrChip(mixed.window)
    expect(await openPath(mixed.window, generated('mixed-scanned.pdf'))).toBe('opened')
    await waitOcrDone(mixed.window, 3, 90_000)
    await sleep(2000)
    expect((await pagesRead(mixed)).sort(), 'only pages 3, 4 and 6 are read').toEqual([3, 4, 6])
    expect((await ocrState(mixed.window)).total).toBe(3)

    // A book of text pages: nothing is read, and no worker is ever made.
    const text = await launch()
    await expectOpened(text, generated('two-pages.pdf'))
    await sleep(4000)
    const state = await ocrState(text.window)
    expect(state).toMatchObject({ total: 0, done: 0, running: false, workerAlive: false, recognitions: 0 })
    expect(await pagesRead(text)).toEqual([])
    // The page kind was read (something did happen): both pages are text.
    expect(await renderedPages(text.window)).toContain(1)
  })

  test('F019_AC2_offSwitchStopsStartsAndIsKept', async () => {
    test.setTimeout(240_000)
    const userDataDir = await newUserData()
    const path = await copyOf('scanned.pdf', 'scanned.pdf')
    let launched = await launch(userDataDir)
    let { window } = launched
    await watchOcrChip(window)

    // Off, set in Settings, before the book opens: nothing is read. The launch starts on Automatically.
    await openSettingsWithButton(window)
    await expect(settingsRadio(window, GROUP, 'Automatically')).toBeChecked()
    await chooseSetting(window, GROUP, 'Off')
    await settingsClose(window).click()
    await expectOpened(launched, path)
    await sleep(4000)
    expect(await ocrState(window)).toMatchObject({ recognitions: 0, workerAlive: false, running: false })
    expect((await ocrChip(window)).texts).toEqual([])
    expect(await ocrFiles(userDataDir, path)).toEqual([])

    // Back to Automatically: recognition starts within 2 s.
    await openSettingsWithButton(window)
    await chooseSetting(window, GROUP, 'Automatically')
    await settingsClose(window).click()
    await expect.poll(async () => (await ocrState(window)).running, { timeout: 2000 }).toBe(true)

    // Off during the run: at most the running page finishes; the worker is gone within 2 s.
    await openSettingsWithButton(window)
    await chooseSetting(window, GROUP, 'Off')
    await settingsClose(window).click()
    const before = (await ocrFiles(userDataDir, path)).length
    await expect.poll(async () => (await ocrState(window)).workerAlive, { timeout: 2000 }).toBe(false)
    await sleep(3000)
    const after = await ocrFiles(userDataDir, path)
    expect(after.length, 'at most one more page was saved').toBeLessThanOrEqual(before + 1)
    expect(after.length, 'not all six pages were read').toBeLessThan(6)
    const state = await ocrState(window)
    expect(state.running).toBe(false)
    const recognitions = state.recognitions
    await sleep(3000)
    expect((await ocrState(window)).recognitions, 'no further page started').toBe(recognitions)

    // The choice is kept after a restart.
    expect((await readSettingsFile(userDataDir))?.['ocr']).toBe('off')
    await closeKeeping(launched)
    launched = await launch(userDataDir)
    window = launched.window
    await openSettingsWithButton(window)
    await expect(settingsRadio(window, GROUP, 'Off')).toBeChecked()
    await settingsClose(window).click()
    // D20 (batch-5): the start opens nothing; the last book is first in Recent. Open it from there.
    expect(await getOpenBook(window)).toBeNull()
    await doubleClickAt(window, recentCards(window).first())
    await expect.poll(async () => (await getOpenBook(window))?.fileName ?? null, { timeout: 30_000 }).toBe('scanned.pdf')
    await waitRendered(window, 1)
    await sleep(4000)
    expect((await ocrState(window)).recognitions).toBe(0)
    expect((await ocrState(window)).workerAlive).toBe(false)
  })

  test('F019_AC3_cacheReusedReplacedDamagedUnwritable', async () => {
    test.setTimeout(600_000)
    const userDataDir = await newUserData()
    const path = await copyOf('ocr-text.pdf', 'book.pdf')

    // A full run.
    let launched = await launch(userDataDir)
    await expectOpened(launched, path)
    await waitOcrDone(launched.window, 4, 60_000)
    expect(await ocrFiles(userDataDir, path)).toHaveLength(4)
    await closeKeeping(launched)

    // Restart and reopen: nothing is read again, and the page is there within 1 s of being shown.
    launched = await launch(userDataDir)
    expect(await openPath(launched.window, path)).toBe('opened')
    await waitRendered(launched.window, 1)
    const found = await launched.window.evaluate(async () => {
      const hook = (globalThis as unknown as { __bookReaderTest: { getOcrPage(n: number): Promise<unknown> } })
        .__bookReaderTest
      const timeout = new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 1000))
      return (await Promise.race([hook.getOcrPage(2), timeout])) === 'timeout' ? 'timeout' : 'found'
    })
    expect(found, 'getOcrPage(2) within 1 s').toBe('found')
    expect((await getOcrPage(launched.window, 2))?.lines.length).toBeGreaterThan(0)
    await sleep(4000)
    expect((await ocrState(launched.window)).recognitions).toBe(0)
    await closeKeeping(launched)

    // The copy is replaced by scanned.pdf under the same name: its pages are read, files overwritten.
    await copyFile(generated('scanned.pdf'), path)
    launched = await launch(userDataDir)
    await expectOpened(launched, path)
    await waitOcrDone(launched.window, 6, 90_000)
    const identity = await bookIdentity(path)
    expect(identity.pageCount).toBe(6)
    for (let n = 1; n <= 6; n++) {
      expect(await readOcrFile(userDataDir, path, n), `page-${n}.json`).toMatchObject({
        book: { fingerprint: identity.fingerprint, pageCount: 6, fileSize: identity.fileSize }
      })
    }
    await closeKeeping(launched)

    // A damaged page file, then one of another format: only that page is read again.
    const valid = JSON.parse((await readOcrFileText(userDataDir, path, 2)) ?? 'null') as Record<string, unknown>
    const others = new Map<number, string | null>()
    for (const n of [1, 3, 4, 5, 6]) others.set(n, await readOcrFileText(userDataDir, path, n))
    const pageTwo = join(ocrBookFolder(userDataDir, path), 'page-2.json')
    for (const [label, content] of [
      ['damaged', '{broken'],
      ['format 2', JSON.stringify({ ...valid, format: 2 })]
    ] as const) {
      await writeFile(pageTwo, content, 'utf8')
      launched = await launch(userDataDir)
      await expectOpened(launched, path)
      await waitOcrDone(launched.window, 1, 60_000)
      expect((await ocrState(launched.window)).recognitions, `${label}: one page read again`).toBe(1)
      expect(await readOcrFile(userDataDir, path, 2), `${label}: page 2 rewritten`).toMatchObject({
        format: 1,
        lang: 'eng',
        page: 2
      })
      for (const n of [1, 3, 4, 5, 6]) {
        expect(await readOcrFileText(userDataDir, path, n), `${label}: page-${n}.json untouched`).toBe(others.get(n))
      }
      await closeKeeping(launched)
    }

    // The cache can't be written (`ocr\<key>` is a file): pages are still read and used, no toast,
    // one log line, and the blocking file is still there.
    await rm(ocrFolder(userDataDir), { recursive: true, force: true })
    const blocker = await blockOcrFolder(userDataDir, path, 'not a folder')
    launched = await launch(userDataDir)
    await expectOpened(launched, path)
    await waitOcrDone(launched.window, 6, 90_000)
    expect((await getOcrPage(launched.window, 2))?.lines.length, 'the result is used this session').toBeGreaterThan(0)
    expect(await toastTexts(launched.window)).toEqual([])
    await expect
      .poll(async () => (await logLines(launched, "cache couldn't be written")).length, { timeout: 10_000 })
      .toBe(1)
    await sleep(500)
    expect(await logLines(launched, "cache couldn't be written")).toHaveLength(1)
    expect(await readFile(blocker, 'utf8')).toBe('not a folder')
  })

  test('F019_AC4_pagingPrerenderedAndUnder1GB @slow', SERIAL, async () => {
    test.setTimeout(15 * 60_000)
    const launched = await launch()
    const { app, window } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    await holdOcr(window, true)
    expect(await openPath(window, book('javabook.pdf'))).toBe('opened')
    await waitRendered(window, 1)
    await watchCanvasLog(window)
    await forceOcr(window, range(1, 60))
    await holdOcr(window, false)
    await expect.poll(async () => (await ocrState(window)).total).toBe(60)
    await expect
      .poll(async () => {
        const rendered = await renderedPages(window)
        return rendered.includes(2) && rendered.includes(3)
      }, { timeout: 30_000 })
      .toBe(true)

    // Five presses of the arrow, one per 500 ms: every turn lands on canvases that were ready.
    for (const pages of [[2, 3], [4, 5], [6, 7], [8, 9], [10, 11]]) {
      await pressToPrerendered(window, 'ArrowRight', pages)
    }

    // No OCR render is active 200 ms after a press.
    for (let press = 0; press < 5; press++) {
      await window.keyboard.press('ArrowRight')
      await window.waitForTimeout(200)
      expect((await ocrState(window)).ocrRenderActive, `OCR render active 200 ms after press ${press + 1}`).toBe(false)
      await window.waitForTimeout(300)
    }

    // 50 spreads at one press per 250 ms: the combined working set stays below 1.2 GB (1,229 MB) with OCR
    // running (learner decision 2026-11-27; quiet-machine peak was 1,167 MB). The name keeps "1GB" for history.
    const samples: number[] = []
    const byTypes: WorkingSetByType[] = [] // F-032 AC-6: the per-process split of each sample
    const sampleNow = async () => {
      const { total, byType } = await workingSetByType(app)
      samples.push(total)
      byTypes.push(byType)
    }
    let finished = false
    const pressing = dispatchKeys(
      window,
      Array.from({ length: 50 }, (_, i) => ({ key: 'ArrowRight', repeat: false, atMs: i * 250 }))
    ).finally(() => {
      finished = true
    })
    while (!finished) {
      await sampleNow()
      await sleep(2000)
    }
    await pressing
    await sampleNow()
    await writeResult('ocr-memory', { samples, byType: byTypes })
    for (const [i, mb] of samples.entries()) expect(mb, `working set at sample ${i}: ${samples.join(', ')}`).toBeLessThan(1229)

    // OCR did work, once paging settled.
    await expect.poll(async () => (await ocrState(window)).done, { timeout: 180_000 }).toBeGreaterThan(0)
    expect((await requests(app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  })

  test('F019_AC4_scannedTurnsPrerenderedAndWorkerEnds_bothDirections', SERIAL, async () => {
    test.setTimeout(300_000)
    const launched = await launch()
    const { app, window } = launched
    await setContentSize(app, 1600, 900)
    await expectInnerSize(window, 1600, 900)
    await watchCanvasLog(window)
    await expectOpened(launched, generated('scanned.pdf'))
    for (const direction of ['ltr', 'rtl'] as const) {
      await setDirection(window, direction)
      await setCurrentPage(window, 2)
      await expectShown(window, [2, 3])
      await waitWindowIdle(window, range(1, 5))
      // Page 6 is read now.
      await forceOcr(window, [6])
      await expect.poll(async () => (await ocrState(window)).running, { timeout: 5000 }).toBe(true)
      await pressToPrerendered(window, forwardKey(direction), [4, 5])
      await pressToPrerendered(window, backKey(direction), [2, 3])
    }

    // When the queue is empty the worker stays for 30 s, then goes.
    await expect
      .poll(async () => {
        const state = await ocrState(window)
        return state.total > 0 && !state.running && state.done === state.total
      }, { timeout: 120_000 })
      .toBe(true)
    const emptyAt = Date.now()
    expect((await ocrState(window)).workerAlive, 'the worker is there right after the queue emptied').toBe(true)
    await sleep(Math.max(0, 25_000 - (Date.now() - emptyAt)))
    expect((await ocrState(window)).workerAlive, 'the worker is still there at 25 s').toBe(true)
    await expect.poll(async () => (await ocrState(window)).workerAlive, { timeout: 7000 }).toBe(false)
    await expectNoPageErrors(launched)
  })

  test('F019_AC5_noNetworkNoIndexedDbExactCsp', async () => {
    test.setTimeout(180_000)
    const path = await copyOf('ocr-text.pdf', 'ocr-text.pdf')
    const launched = await launch()
    const { app, window } = launched
    await expectOpened(launched, path)
    await waitOcrDone(window, 4, 60_000)

    const log = await requests(app)
    expect(log.blocked, 'no blocked request').toEqual([])
    expect(log.allowed.some((url) => url.includes('/ocr/')), 'the engine loaded its files from the app').toBe(true)
    const appUrl = pathToFileURL(join(__dirname, '..', 'out')).href.toLowerCase()
    for (const url of log.allowed) {
      expect(/^(file:|blob:|data:)/i.test(url), `allowed request is local: ${url}`).toBe(true)
      if (/^file:/i.test(url) && !url.toLowerCase().startsWith(appUrl)) {
        // A file of the app, whatever the spelling of the drive letter and slashes.
        expect(decodeURIComponent(url).toLowerCase().replace(/\\/g, '/'), url).toContain('/out/renderer/')
      }
    }
    const databases = (await window.evaluate(`indexedDB.databases()`)) as unknown[]
    expect(databases).toEqual([])
    const policy = (await window.evaluate(
      `document.querySelector('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')`
    )) as string
    expect(policy.replace(/\s+/g, ' ').trim()).toBe(PRODUCTION_CSP)
    await expectNoPageErrors(launched)
  })

  test('F019_AC6_engineAndPageFailuresNoTextInLog', async () => {
    test.setTimeout(300_000)
    // One page fails: skipped, not cached, the others are read, and it is tried again next time.
    const userDataDir = await newUserData()
    const path = await copyOf('ocr-text.pdf', 'ocr-text.pdf')
    let launched = await launch(userDataDir)
    await watchOcrChip(launched.window)
    await holdOcr(launched.window, true)
    await setOcrFailure(launched.window, { page: 3 })
    expect(await openPath(launched.window, path)).toBe('opened')
    await waitRendered(launched.window, 1)
    await holdOcr(launched.window, false)
    await expect
      .poll(async () => {
        const state = await ocrState(launched.window)
        return state.done === 3 && state.failed === 1 && !state.running
      }, { timeout: 60_000 })
      .toBe(true)
    expect(await ocrFiles(userDataDir, path)).toEqual(['page-1.json', 'page-2.json', 'page-4.json'])
    expect(await toastTexts(launched.window)).toEqual([])
    // The chip's tooltip, while it showed, said that a page couldn't be read.
    expect((await ocrChip(launched.window)).tooltips.join(' | ')).toContain("1 page couldn't be read.")
    // No word of S1 longer than 5 letters is in the log (D10).
    expect((await logText(launched)).toLowerCase()).not.toContain('quietly')
    await closeKeeping(launched)

    launched = await launch(userDataDir)
    await expectOpened(launched, path)
    await waitOcrDone(launched.window, 1, 60_000)
    expect(await ocrFiles(userDataDir, path)).toHaveLength(4)
    expect((await pagesRead(launched)).includes(3)).toBe(true)
    expect((await logText(launched)).toLowerCase()).not.toContain('quietly')
    await closeKeeping(launched)

    // The engine can't start: one toast per session, no chip, paging works.
    const first = await launch()
    await watchOcrChip(first.window)
    await setOcrFailure(first.window, { engine: true })
    await expectOpened(first, generated('scanned.pdf'))
    await expect.poll(() => toastTexts(first.window), { timeout: 30_000 }).toEqual([ENGINE_TOAST])
    await first.window.keyboard.press('ArrowRight')
    await expectShown(first.window, [2, 3])
    expect((await ocrChip(first.window)).texts).toEqual([])
    // Another scanned book in the same session: no second toast.
    const second = await copyOf('scanned.pdf', 'second-scanned.pdf')
    expect(await openPath(first.window, second)).toBe('opened')
    await waitRendered(first.window, 1)
    await sleep(3000)
    expect((await toastTexts(first.window)).filter((text) => text === ENGINE_TOAST)).toHaveLength(1)
    expect((await ocrChip(first.window)).texts).toEqual([])
    expect((await getOpenBook(first.window))?.fileName).toBe('second-scanned.pdf')
  })

  test('F019_AC6_ocrSaveRefusalsWriteNothing', async () => {
    test.setTimeout(180_000)
    const userDataDir = await newUserData()
    const path = await copyOf('ocr-text.pdf', 'ocr-text.pdf')
    const launched = await launch(userDataDir)
    const { window } = launched
    await holdOcr(window, true)
    await expectOpened(launched, path)
    const key = keyOf(path)
    const valid = { engine: 'test', lines: [{ words: [{ text: 'Hello', rect: [10, 10, 50, 30], conf: 90 }] }] }

    const save = (bookKey: string, page: number, result: unknown): Promise<'resolved' | 'rejected'> =>
      window.evaluate(
        async ({ k, p, r }) => {
          const api = (globalThis as unknown as {
            bookReader: { ocrSave(k: string, p: number, r: unknown): Promise<void> }
          }).bookReader
          try {
            await api.ocrSave(k, p, r)
            return 'resolved' as const
          } catch {
            return 'rejected' as const
          }
        },
        { k: bookKey, p: page, r: result }
      )
    // Over 1 MB with every other rule met.
    const long = {
      text: 'a'.repeat(100),
      rect: [-99999.1234567891, -99999.1234567892, 99999.1234567893, 99999.1234567894],
      conf: 99.1234567891
    }
    const huge = {
      engine: 'test',
      lines: Array.from({ length: 5 }, () => ({ words: Array.from({ length: 1000 }, () => long) }))
    }
    const bad: Array<[string, string, number, unknown]> = [
      ['unknown key', 'f'.repeat(32), 2, valid],
      ['page 0', key, 0, valid],
      ['page 5', key, 5, valid],
      ['U+202E word', key, 2, { engine: 'test', lines: [{ words: [{ text: 'a‮b', rect: [10, 10, 50, 30], conf: 90 }] }] }],
      ['over 1 MB', key, 2, huge],
      ['a string', key, 2, 'nope'],
      ['null', key, 2, null]
    ]
    for (const [label, bookKey, page, result] of bad) {
      const before = (await logLines(launched, 'refused')).length
      expect(await save(bookKey, page, result), label).toBe('rejected')
      await expect
        .poll(async () => (await logLines(launched, 'refused')).length, { timeout: 10_000, message: `${label}: one log line` })
        .toBe(before + 1)
      const line = (await logLines(launched, 'refused')).at(-1) ?? ''
      expect(line, label).toContain('[ocr]')
      expect(line.toLowerCase(), `${label}: no text in the log`).not.toContain('hello')
    }
    await sleep(500)
    expect((await logLines(launched, 'refused')).length, 'one line per refusal').toBe(bad.length)
    await expect(stat(ocrBookFolder(userDataDir, path))).rejects.toThrow()
    expect(await ocrFiles(userDataDir, path)).toEqual([])

    // A valid save through the same door works (the refusals above are real refusals).
    expect(await save(key, 2, valid)).toBe('resolved')
    expect(await ocrFiles(userDataDir, path)).toEqual(['page-2.json'])
    expect(await readOcrFile(userDataDir, path, 2)).toMatchObject({ format: 1, lang: 'eng', page: 2 })
  })
})
