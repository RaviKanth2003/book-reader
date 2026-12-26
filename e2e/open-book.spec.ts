import { expect, test } from '@playwright/test'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dialogCalls, stubOpenDialog } from './helpers/dialog'
import { ALLA_PRIMA, book, generated } from './helpers/fixtures'
import { expectedWindowTitle } from './helpers/titles'
import { launchApp, requests, type LaunchedApp } from './helpers/launch'
import { libraryState } from './helpers/library'
import {
  expectNativeTitle,
  expectOpenBook,
  getOpenBook,
  loadingSeen,
  nativeTitle,
  openPath,
  openPathTimed,
  pageStates,
  setCurrentPage,
  setReadDelay,
  watchLoadingIndicator,
  watchPageStates
} from './helpers/open-book'

const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const JAVA = 'java precisely.pdf'
const SPRING = 'Build+Your+API+with+Spring.pdf'
const EFFECTIVE_JAVA = 'Effective Java (2017, Addison-Wesley).pdf'

const PDF_FILTER = [{ name: 'PDF', extensions: ['pdf'] }]

const openButton = (l: LaunchedApp) => l.window.getByRole('button', { name: 'Open', exact: true })
const bigOpenButton = (l: LaunchedApp) =>
  l.window.getByRole('button', { name: 'Open a file', exact: true })
const toasts = (l: LaunchedApp) => l.window.getByTestId('toast')
const errorMessages = (l: LaunchedApp) => l.messages.filter((m) => m.type === 'error')

/** The page-canvas box and the reading area box (CSS pixels, window coordinates). */
async function boxes(l: LaunchedApp) {
  const area = await l.window.locator('main[aria-label="Reading area"]').boundingBox()
  const page = await l.window.locator('[data-testid="spread-page"] [data-testid="page-canvas"]').boundingBox()
  if (!area || !page) throw new Error('the reading area or the page is not on screen')
  return { area, page }
}

test.describe('open a book', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F001_AC1_emptyStateAndTitle', async () => {
    const { app, window } = launched
    await expect(bigOpenButton(launched)).toHaveCount(1)
    await expect(bigOpenButton(launched)).toBeVisible()
    await expect(openButton(launched)).toHaveCount(0)
    await expect(window.getByText('or drop a PDF here')).toBeVisible()
    expect(await nativeTitle(app)).toBe('Book Reader')
    expect(await window.title()).toBe('Book Reader')
    expect(await getOpenBook(window)).toBeNull()
  })

  test('F001_AC1_buttonsAndCtrlOUsePdfFilter', async () => {
    const { app, window } = launched
    await stubOpenDialog(app, null)

    await expect(bigOpenButton(launched)).toBeVisible()
    await bigOpenButton(launched).click()
    await expect.poll(async () => (await dialogCalls(app)).length).toBe(1)

    // Focus on the page body, then the shortcut.
    await window.evaluate(`document.activeElement && document.activeElement.blur()`)
    await window.keyboard.press('Control+o')
    await expect.poll(async () => (await dialogCalls(app)).length).toBe(2)

    for (const call of await dialogCalls(app)) expect(call.filters).toEqual(PDF_FILTER)

    // Cancelling changes nothing and shows no message.
    expect(await getOpenBook(window)).toBeNull()
    await expect(toasts(launched)).toHaveCount(0)
    expect(await nativeTitle(app)).toBe('Book Reader')
    await expect(bigOpenButton(launched)).toBeVisible()
  })

  test('F001_AC2_dialogOpensBook', async () => {
    const { app, window } = launched
    const path = book(BUDDHA)
    await stubOpenDialog(app, path)

    const openAFile = window.getByRole('button', { name: 'Open a file', exact: true })
    await expect(openAFile).toBeVisible()
    await openAFile.click()

    await expectOpenBook(window, { path, fileName: BUDDHA, pageCount: 65, currentPage: 1 })
    await expectNativeTitle(app, await expectedWindowTitle(book(BUDDHA)))
    expect(await window.title()).toBe(await expectedWindowTitle(book(BUDDHA)))
    await expect(openAFile).toHaveCount(0)
    // Open is on the Library and on Ctrl+O (F-061): with the page focused, one more call to the dialog.
    const calls = (await dialogCalls(app)).length
    await window.evaluate(`document.activeElement && document.activeElement.blur()`)
    await window.keyboard.press('Control+o')
    await expect.poll(async () => (await dialogCalls(app)).length).toBe(calls + 1)
    expect((await requests(app)).blocked).toEqual([])
    await expect(toasts(launched)).toHaveCount(0)
    expect(errorMessages(launched)).toEqual([])
  })

  test('F001_AC2_loadingIndicator', async () => {
    const { app, window } = launched
    await setReadDelay(app, 1500)

    const opening = openPath(window, book(BUDDHA))
    opening.catch(() => undefined) // reported by the await below

    const indicator = window.getByTestId('loading-indicator')
    await expect(indicator).toBeVisible({ timeout: 1200 })
    await expect(indicator).toContainText(BUDDHA)

    expect(await opening).toBe('opened')
    await expect(indicator).toHaveCount(0)
    expect((await getOpenBook(window))?.pageCount).toBe(65)
  })

  test('F001_AC2_largeFileShowsLoadingIndicator', async () => {
    const { window } = launched
    await watchLoadingIndicator(window)

    // No stub, no delay: the real 61 MB book. Whether the indicator shows depends on how long
    // this PC takes (a warm disk cache can be under 300 ms), so the assertion follows the time.
    const { outcome, ms } = await openPathTimed(window, book(ALLA_PRIMA))
    expect(outcome).toBe('opened')

    const seen = await loadingSeen(window)
    test.info().annotations.push({
      type: 'open-time',
      description: `${Math.round(ms)} ms, indicator seen ${seen.length} time(s)`
    })
    console.log(`alla-prima open: ${Math.round(ms)} ms, indicator sightings: ${seen.length}`)

    if (ms > 400) {
      expect(seen.length, `open took ${ms} ms but no indicator appeared`).toBeGreaterThan(0)
      expect(seen.some((text) => text.includes(ALLA_PRIMA))).toBe(true)
    } else if (ms < 250) {
      expect(seen, `open took only ${ms} ms but the indicator appeared`).toEqual([])
    } // between 250 and 400 ms: no claim either way (timer and frame jitter)

    expect((await getOpenBook(window))?.pageCount).toBe(329)
    await expect(toasts(launched)).toHaveCount(0)
    await expect(window.getByTestId('loading-indicator')).toHaveCount(0)
  })

  test('F001_AC2_namesWithSpacesAndUpperCase', async () => {
    const { app, window } = launched
    expect(await openPath(window, book(EFFECTIVE_JAVA))).toBe('opened')
    await expectNativeTitle(app, await expectedWindowTitle(book(EFFECTIVE_JAVA)))
    expect((await getOpenBook(window))?.pageCount).toBe(413)

    const dir = await mkdtemp(join(tmpdir(), 'book-reader-e2e-upper-'))
    try {
      const upper = join(dir, 'Upper Case.PDF')
      await copyFile(generated('one-page.pdf'), upper)
      expect(await openPath(window, upper)).toBe('opened')
      await expectNativeTitle(app, 'Upper Case — Book Reader')
      expect(await getOpenBook(window)).toEqual({
        path: upper,
        fileName: 'Upper Case.PDF',
        pageCount: 1,
        currentPage: 1
      })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  test('F001_AC6_replaceViaButton', async () => {
    const { app, window } = launched
    expect(await openPath(window, book(JAVA))).toBe('opened')
    await setCurrentPage(window, 5)
    expect((await getOpenBook(window))?.currentPage).toBe(5)

    const next = book(SPRING)
    await stubOpenDialog(app, next)
    // with a book open, "Open a file" is in the Library's header
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    await expect(bigOpenButton(launched)).toHaveCount(1)
    await bigOpenButton(launched).click()
    await expect.poll(async () => (await dialogCalls(app)).length).toBe(1)
    expect((await dialogCalls(app))[0]?.filters).toEqual(PDF_FILTER)

    await expectOpenBook(window, { path: next, fileName: SPRING, pageCount: 106, currentPage: 1 })
    await expectNativeTitle(app, await expectedWindowTitle(book(SPRING)))
  })

  test('F001_AC6_replaceViaCtrlO', async () => {
    const { app, window } = launched
    expect(await openPath(window, book(JAVA))).toBe('opened')
    await setCurrentPage(window, 5)
    expect((await getOpenBook(window))?.currentPage).toBe(5)

    const next = book(SPRING)
    await stubOpenDialog(app, next)
    await window.evaluate(`document.activeElement && document.activeElement.blur()`)
    await window.keyboard.press('Control+o')

    await expectOpenBook(window, { path: next, fileName: SPRING, pageCount: 106, currentPage: 1 })
    await expectNativeTitle(app, await expectedWindowTitle(book(SPRING)))
  })

  test('F001_AC6_sameBookChangesNothing', async () => {
    const { app, window } = launched
    const java = book(JAVA)
    expect(await openPath(window, java)).toBe('opened')
    await setCurrentPage(window, 7)

    expect(await openPath(window, java)).toBe('unchanged')
    expect((await getOpenBook(window))?.currentPage).toBe(7)

    // The same file chosen in the dialog, in capitals.
    await stubOpenDialog(app, java.toUpperCase())
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    await expect(bigOpenButton(launched)).toHaveCount(1)
    await bigOpenButton(launched).click()
    await expect.poll(async () => (await dialogCalls(app)).length).toBe(1)
    await window.waitForTimeout(1000) // a re-open would have finished by now
    expect((await getOpenBook(window))?.currentPage).toBe(7)
    expect((await getOpenBook(window))?.fileName).toBe(JAVA)
    await expect(toasts(launched)).toHaveCount(0)

    // Control: another book does replace it, at page 1.
    expect(await openPath(window, book(SPRING))).toBe('opened')
    expect((await getOpenBook(window))?.currentPage).toBe(1)
  })

  test('F001_AC6_latestOpenWins', async () => {
    const { app, window } = launched
    const indicator = window.getByTestId('loading-indicator')

    // (1) The earlier open is slower than the later one.
    await setReadDelay(app, 1500)
    const slow = openPath(window, book(JAVA))
    slow.catch(() => undefined)
    await expect(indicator).toBeVisible({ timeout: 2000 }) // its read has started with the delay
    await setReadDelay(app, 0)
    expect(await openPath(window, book(SPRING))).toBe('opened')
    expect(await slow).toBe('superseded')
    expect((await getOpenBook(window))?.fileName).toBe(SPRING)
    await expectNativeTitle(app, await expectedWindowTitle(book(SPRING)))

    // (2) The earlier open finishes first: it still loses.
    await setReadDelay(app, 1000)
    const first = openPath(window, book(BUDDHA))
    first.catch(() => undefined)
    await expect(indicator).toBeVisible({ timeout: 2000 })
    await setReadDelay(app, 2000)
    const second = openPath(window, book(JAVA))
    second.catch(() => undefined)
    expect(await first).toBe('superseded')
    expect(await second).toBe('opened')
    expect((await getOpenBook(window))?.fileName).toBe(JAVA)
    await expectNativeTitle(app, await expectedWindowTitle(book(JAVA)))
    await expect(indicator).toHaveCount(0)
  })

  test('bookView_replacedWhenAnotherBookOpens', async () => {
    const { app, window } = launched
    expect(await openPath(window, book(BUDDHA))).toBe('opened')
    const first = window.locator('[data-testid="spread-page"] [data-testid="page-canvas"][data-state="rendered"]')
    await expect(first).toHaveCount(1)
    await window.evaluate(
      `document.querySelector('[data-testid="spread-page"] [data-testid="page-canvas"]').setAttribute('data-old', '1')`
    )
    await watchPageStates(window)

    expect(await openPath(window, book(JAVA))).toBe('opened')

    await expect(window.locator('[data-old]')).toHaveCount(0)
    const fresh = window.locator('[data-testid="spread-page"] [data-testid="page-canvas"][data-state="rendered"]')
    await expect(fresh).toHaveCount(1)
    await expect(window.locator('[data-testid="spread-page"] [data-testid="page-canvas"]')).toHaveCount(1)
    await expect(window.locator('[data-testid="spread-page"] [data-testid="page-canvas"]')).toHaveAttribute('data-page-number', '1')
    expect(await getOpenBook(window)).toMatchObject({ fileName: JAVA, currentPage: 1 })
    await expectNativeTitle(app, await expectedWindowTitle(book(JAVA)))

    // The canvas holds the new page: some pixels are far from white.
    const inkShare = await window.evaluate(`(() => {
      const canvas = document.querySelector('[data-testid="spread-page"] [data-testid="page-canvas"] canvas')
      const ctx = canvas.getContext('2d')
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
      let ink = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] < 223 || data[i + 1] < 223 || data[i + 2] < 223) ink++
      }
      return ink / (data.length / 4)
    })()`)
    expect(inkShare as number).toBeGreaterThan(0)

    const log = await pageStates(window)
    expect(log.states).not.toContain('error')
    expect(log.errors).toBe(0)
    expect(errorMessages(launched)).toEqual([])
  })

  test('bookView_refitsOnResize', async () => {
    const { app, window } = launched
    expect(await openPath(window, book(BUDDHA))).toBe('opened')
    const rendered = window.locator('[data-testid="spread-page"] [data-testid="page-canvas"][data-state="rendered"]')
    await expect(rendered).toHaveCount(1)

    const resize = (width: number, height: number) =>
      app.evaluate(
        ({ BrowserWindow }, size) => {
          BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height)
        },
        { width, height }
      )
    // One measurement: plain numbers, never an assertion, so it can be polled mid-resize.
    const measure = async () => {
      const { area, page } = await boxes(launched)
      return { area, page }
    }
    // The bounds the page must keep inside the reading area (24 px padding, 1 px slack).
    const expectInsideArea = async () => {
      const { area, page } = await measure()
      expect(page.y).toBeGreaterThanOrEqual(area.y + 24 - 1)
      expect(page.y + page.height).toBeLessThanOrEqual(area.y + area.height - 24 + 1)
      expect(page.x).toBeGreaterThanOrEqual(area.x + 24 - 1)
      expect(page.x + page.width).toBeLessThanOrEqual(area.x + area.width - 24 + 1)
      return page.height
    }
    // Polls a returned value (the rounded page height) until it has changed from `previous` and
    // two samples 100 ms apart agree, i.e. the resize has settled. Then the bounds are asserted
    // once, exactly as before.
    const settledHeight = async (previous: number) => {
      await expect
        .poll(
          async () => {
            // A page that is briefly not on screen counts as "not settled".
            const height = () =>
              measure().then(
                (m) => Math.round(m.page.height),
                () => -1
              )
            const first = await height()
            await window.waitForTimeout(100)
            const second = await height()
            return first === second && first !== previous ? first : -1
          },
          { timeout: 15_000 }
        )
        .not.toBe(-1)
      return expectInsideArea()
    }

    const initial = await expectInsideArea()
    await resize(1000, 700)
    const small = await settledHeight(Math.round(initial))
    await expect(rendered).toHaveCount(1)

    await resize(1400, 1000)
    const large = await settledHeight(Math.round(small))
    expect(large).toBeGreaterThan(small)
    await expect(rendered).toHaveCount(1)
  })

  test('readBook_refusesPathsNotChosenByUser', async () => {
    const { window } = launched
    const unchosen = book(BUDDHA)
    const txt = join(tmpdir(), 'not-a-book.txt')

    const read = (path: string) =>
      window.evaluate(async (target) => {
        const api = (
          globalThis as unknown as {
            bookReader: {
              readBook(p: string): Promise<{ ok: boolean; reason?: string; bytes?: Uint8Array }>
            }
          }
        ).bookReader
        const result = await api.readBook(target)
        return { ok: result.ok, reason: result.reason, size: result.bytes?.byteLength ?? 0 }
      }, path)

    expect(await read(unchosen)).toMatchObject({ ok: false, reason: 'unreadable' })
    expect(await read(txt)).toMatchObject({ ok: false, reason: 'not-pdf' })

    // Control: once the test hook allows the path, the same call reads the file.
    const allowed = await window.evaluate(async (target) => {
      const e2e = (
        globalThis as unknown as { bookReaderE2E: { allowOpenPath(p: string): Promise<boolean> } }
      ).bookReaderE2E
      return e2e.allowOpenPath(target)
    }, unchosen)
    expect(allowed).toBe(true)
    const result = await read(unchosen)
    expect(result.ok).toBe(true)
    expect(result.size).toBeGreaterThan(1000)
  })
})
