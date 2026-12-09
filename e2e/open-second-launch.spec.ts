import { expect, test } from '@playwright/test'
import { expectedWindowTitle } from './helpers/titles'
import { book } from './helpers/fixtures'
import { launchApp, secondLaunch, type LaunchedApp } from './helpers/launch'
import {
  expectNativeTitle,
  expectOpenBook,
  getOpenBook,
  openPath,
  setCurrentPage
} from './helpers/open-book'

const JAVA = 'java precisely.pdf'
const SPRING = 'Build+Your+API+with+Spring.pdf'

test.describe('second launch', () => {
  let launched: LaunchedApp

  test.beforeEach(async () => {
    launched = await launchApp()
  })
  test.afterEach(async () => {
    await launched.close()
  })

  test('F001_AC6_replaceViaSecondLaunch', async () => {
    const { app, window } = launched
    expect(await openPath(window, book(JAVA))).toBe('opened')
    await setCurrentPage(window, 5)
    expect((await getOpenBook(window))?.currentPage).toBe(5)

    const next = book(SPRING)
    await secondLaunch(launched, [next])

    await expectOpenBook(window, { path: next, fileName: SPRING, pageCount: 106, currentPage: 1 })
    await expectNativeTitle(app, await expectedWindowTitle(book(SPRING)))
    await expect(window.getByTestId('toast')).toHaveCount(0)
  })
})
