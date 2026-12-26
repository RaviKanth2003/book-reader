import { expect, test } from '@playwright/test'
import { expectedWindowTitle } from './helpers/titles'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { cancelDrag, dragFiles, dropFiles } from './helpers/drop'
import { book } from './helpers/fixtures'
import { launchApp, requests, type LaunchedApp } from './helpers/launch'
import {
  expectNativeTitle,
  expectOpenBook,
  getOpenBook,
  nativeTitle,
  openPath,
  setCurrentPage
} from './helpers/open-book'

const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const JAVA = 'java precisely.pdf'
const SPRING = 'Build+Your+API+with+Spring.pdf'
const DROP_MESSAGE = 'Drop one PDF file to open it.'
const FIXTURES_MD = resolve(__dirname, '..', 'test-fixtures', 'FIXTURES.md')

test.describe('drop a book', () => {
  let launched: LaunchedApp
  let tempDir: string

  test.beforeEach(async () => {
    launched = await launchApp()
    tempDir = await mkdtemp(join(tmpdir(), 'book-reader-e2e-drop-'))
  })
  test.afterEach(async () => {
    await launched.close()
    await rm(tempDir, { recursive: true, force: true })
  })

  const toasts = () => launched.window.getByTestId('toast')
  /** Waits for exactly one toast with the drop message, then dismisses it. */
  async function expectDropMessageAndDismiss(): Promise<void> {
    await expect(toasts()).toHaveCount(1)
    await expect(toasts().first().locator('p')).toHaveText(DROP_MESSAGE)
    await toasts().first().getByRole('button', { name: 'Dismiss' }).click()
    await expect(toasts()).toHaveCount(0)
  }

  test('F001_AC3_dropOpensBook', async () => {
    const { app, window } = launched
    const path = book(BUDDHA)
    const urlBefore = window.url()

    await dropFiles(launched, [path])

    await expectOpenBook(window, { path, fileName: BUDDHA, pageCount: 65, currentPage: 1 })
    await expectNativeTitle(app, await expectedWindowTitle(book(BUDDHA)))
    expect(window.url()).toBe(urlBefore)
    expect(app.windows()).toHaveLength(1)
    expect((await requests(app)).blocked).toEqual([])
    await expect(toasts()).toHaveCount(0)
  })

  test('F001_AC4_dropNonPdfShowsMessage', async () => {
    const { app, window } = launched

    await dropFiles(launched, [FIXTURES_MD])
    await expect(toasts()).toHaveCount(1)
    await expect(toasts().first().locator('p')).toHaveText(DROP_MESSAGE)
    expect(await getOpenBook(window)).toBeNull()
    expect(await nativeTitle(app)).toBe('Book Reader')
    await toasts().first().getByRole('button', { name: 'Dismiss' }).click()
    await expect(toasts()).toHaveCount(0)

    // Control: a PDF dropped the same way opens.
    const path = book(BUDDHA)
    await dropFiles(launched, [path])
    await expectOpenBook(window, { path, fileName: BUDDHA, pageCount: 65, currentPage: 1 })

    // With a book open at page 40, a bad drop shows the message and leaves the book alone.
    await setCurrentPage(window, 40)
    await dropFiles(launched, [FIXTURES_MD])
    await expectDropMessageAndDismiss()
    expect(await getOpenBook(window)).toEqual({
      path,
      fileName: BUDDHA,
      pageCount: 65,
      currentPage: 40
    })
    await expectNativeTitle(app, await expectedWindowTitle(book(BUDDHA)))
  })

  test('F001_AC4_dropShortcutShowsMessage', async () => {
    const { window } = launched
    const shortcut = join(tempDir, 'Book.pdf.lnk')
    await writeFile(shortcut, 'not really a shortcut')

    await dropFiles(launched, [shortcut])
    await expectDropMessageAndDismiss()
    expect(await getOpenBook(window)).toBeNull()

    // Control: the drop route works for a real PDF.
    const path = book(BUDDHA)
    await dropFiles(launched, [path])
    await expectOpenBook(window, { path, fileName: BUDDHA, pageCount: 65, currentPage: 1 })
  })

  test('F001_AC4_dropFolderShowsMessage', async () => {
    const { window } = launched
    const folders = [join(tempDir, 'Books'), join(tempDir, 'Books.pdf')]
    for (const folder of folders) await mkdir(folder)

    for (const folder of folders) {
      await dropFiles(launched, [folder])
      await expectDropMessageAndDismiss()
      expect(await getOpenBook(window)).toBeNull()
    }

    // Control: the drop route works for a real PDF.
    const path = book(BUDDHA)
    await dropFiles(launched, [path])
    await expectOpenBook(window, { path, fileName: BUDDHA, pageCount: 65, currentPage: 1 })
  })

  test('F001_AC4_dropSeveralFilesShowsMessage', async () => {
    const { window } = launched
    await dropFiles(launched, [book(BUDDHA), book(JAVA)])
    await expectDropMessageAndDismiss()
    expect(await getOpenBook(window)).toBeNull()

    // Control: one of them alone opens.
    await dropFiles(launched, [book(JAVA)])
    await expectOpenBook(window, {
      path: book(JAVA),
      fileName: JAVA,
      pageCount: 119,
      currentPage: 1
    })
  })

  test('F001_AC6_replaceViaDrop', async () => {
    const { app, window } = launched
    expect(await openPath(window, book(JAVA))).toBe('opened')
    await setCurrentPage(window, 5)
    expect((await getOpenBook(window))?.currentPage).toBe(5)
    // A drag begun while pages render can leave the drop zone up: the backlog test
    // dropZone_goesWhenTheDragLeavesWhilePagesRender.
    await expect(window.locator('[data-testid="spread-page"] [data-testid="page-canvas"][data-state="rendered"]')).toHaveCount(2)

    const next = book(SPRING)
    await dropFiles(launched, [next])

    await expectOpenBook(window, { path: next, fileName: SPRING, pageCount: 106, currentPage: 1 })
    await expectNativeTitle(app, await expectedWindowTitle(book(SPRING)))
  })

  test('dropZone_highlightedWhileDragging', async () => {
    const { window } = launched
    const zone = window.getByTestId('drop-zone')
    await expect(zone).toHaveCount(0)

    await dragFiles(launched, [book(BUDDHA)])
    await expect(zone).toBeVisible()
    await expect(zone).toContainText('Drop to open')

    await cancelDrag(launched)
    await expect(zone).toBeHidden()
    // Nothing was dropped: no book, no message.
    expect(await getOpenBook(window)).toBeNull()
    await expect(window.getByTestId('toast')).toHaveCount(0)
  })
})
