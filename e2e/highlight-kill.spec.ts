import { expect, test } from '@playwright/test'
import { expectNoPageErrors } from './helpers/book-spread'
import { book } from './helpers/fixtures'
import { getHighlights } from './helpers/highlights'
import { requests } from './helpers/launch'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { copyToTemp, killApp } from './helpers/reopen'
import { pageKind } from './helpers/render-window'
import { SERIAL } from './helpers/serial'
import {
  dragAcross,
  drawnUnion,
  expectBoxClose,
  firstSpanText,
  getHighlightSelection,
  highlightBoxes,
  highlightButton,
  highlightSession,
  openBookAt,
  union,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'

const DEEPWORK = 'DeepWork.pdf'
const PAGE = 20

test.describe('highlight survives a kill', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  test('F008_AC6_survivesKill1sAfter', SERIAL, async () => {
    test.setTimeout(240_000)
    const copy = await copyToTemp(book(DEEPWORK), DEEPWORK)
    session.track(copy.dir)
    const first = await session.launch()
    const { window } = first
    await openBookAt(first, copy.path, { page: PAGE })
    expect(
      await pageKind(window, PAGE),
      `DeepWork.pdf page ${PAGE} must be a text page (getPageKind), or this test cannot highlight on it`
    ).toBe('text')
    await waitTextLayers(window, [PAGE])

    // Drag the first text line of the page and click "Highlight".
    const text = await firstSpanText(window, PAGE)
    expect(text, `the text layer of page ${PAGE} has a first line`).not.toBe('')
    const boxes = await waitTextBoxes(window, PAGE, text)
    await dragAcross(window, PAGE, boxes)
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    await highlightButton(window).click()
    const before = await drawnUnion(window, PAGE)
    expectBoxClose(before, union(await waitTextBoxes(window, PAGE, text)), 1, 'the highlight before the kill')
    expect((await getHighlights(window)).highlights).toHaveLength(1)

    // 1 s later the main process is killed (no quit handlers).
    await window.waitForTimeout(1000)
    await killApp(first.app)
    await first.close({ keepUserData: true })

    // Restart: opening the book (D20: the start shows the Library) shows page 20 again and the
    // highlight is drawn in the same place.
    const second = await session.launch({ userDataDir: first.userDataDir, reload: false })
    expect(await openPath(second.window, copy.path)).toBe('opened')
    await expect
      .poll(async () => (await getOpenBook(second.window))?.currentPage ?? null, {
        timeout: 60_000,
        message: 'opening the book shows page 20 again'
      })
      .toBe(PAGE)
    await openBookAt(second, copy.path, { page: PAGE })
    await setCurrentPage(second.window, PAGE)
    await expect.poll(async () => (await highlightBoxes(second.window, PAGE)).length, { timeout: 30_000 }).toBe(1)
    expectBoxClose(await drawnUnion(second.window, PAGE), before, 1, 'the highlight after the restart')
    expect((await requests(second.app)).blocked).toEqual([])
    await expectNoPageErrors(second)
  })
})
