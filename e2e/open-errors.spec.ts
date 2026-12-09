import { expect, test } from '@playwright/test'
import { expectedWindowTitle } from './helpers/titles'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { book, generated } from './helpers/fixtures'
import { launchApp, type LaunchedApp } from './helpers/launch'
import {
  expectNativeTitle,
  getOpenBook,
  openPath,
  setCurrentPage
} from './helpers/open-book'

const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'

test.describe('open errors keep the open book', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  /** Buddha open at page 40; opening `path` fails with exactly one toast saying `message`. */
  async function expectFailureKeepsBook(path: string, message: string): Promise<void> {
    const { app, window } = launched
    const buddha = book(BUDDHA)
    expect(await openPath(window, buddha)).toBe('opened')
    await setCurrentPage(window, 40)

    expect(await openPath(window, path)).toBe('failed')

    const toasts = window.getByTestId('toast')
    await expect(toasts).toHaveCount(1)
    await expect(toasts.first().locator('p')).toHaveText(message)
    await expect(toasts.first()).toHaveAttribute('data-tone', 'error')
    expect(await getOpenBook(window)).toEqual({
      path: buddha,
      fileName: BUDDHA,
      pageCount: 65,
      currentPage: 40
    })
    await expectNativeTitle(app, await expectedWindowTitle(book(BUDDHA)))
    await expect(window.getByTestId('loading-indicator')).toHaveCount(0)
  }

  test('F001_AC5_notPdfKeepsOpenBook', async () => {
    await expectFailureKeepsBook(generated('not-a-pdf.pdf'), '"not-a-pdf.pdf" isn\'t a PDF file.')
  })

  test('F001_AC5_damagedKeepsOpenBook', async () => {
    await expectFailureKeepsBook(
      generated('corrupt.pdf'),
      '"corrupt.pdf" is damaged and can\'t be opened.'
    )
  })

  test('F001_AC5_passwordKeepsOpenBook', async () => {
    await expectFailureKeepsBook(
      generated('password.pdf'),
      '"password.pdf" is password-protected. Password-protected PDFs aren\'t supported yet.'
    )
  })

  test('F001_AC5_unreadableKeepsOpenBook', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'book-reader-e2e-gone-'))
    try {
      const gone = join(dir, 'gone.pdf')
      await writeFile(gone, '%PDF-1.4\n')
      await rm(gone) // created, then deleted: the path is valid but the file is missing
      await expectFailureKeepsBook(
        gone,
        '"gone.pdf" couldn\'t be read. It may have been moved, deleted or opened by another program.'
      )
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  test('F001_AC5_ownerPasswordOpens', async () => {
    const { app, window } = launched
    const path = generated('owner-password.pdf')

    expect(await openPath(window, path)).toBe('opened')

    expect(await getOpenBook(window)).toEqual({
      path,
      fileName: 'owner-password.pdf',
      pageCount: 3,
      currentPage: 1
    })
    await expectNativeTitle(app, await expectedWindowTitle(path))
    await expect(window.getByTestId('toast')).toHaveCount(0)
  })
})

test.describe('open errors pile up (batch-6)', () => {
  let launched: LaunchedApp
  test.beforeEach(async () => {
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('batch6_repeatedFailureOneToastThatFades', async () => {
    const { window } = launched
    for (let i = 0; i < 3; i++) expect(await openPath(window, generated('password.pdf'))).toBe('failed')
    const toasts = window.getByTestId('toast')
    await expect(toasts).toHaveCount(1)
    // Gone without a click.
    await expect(toasts).toHaveCount(0, { timeout: 11_000 })
  })
})
