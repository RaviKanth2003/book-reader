import { expect, test } from '@playwright/test'
import { expectNoPageErrors, shownPages } from './helpers/book-spread'
import { generated } from './helpers/fixtures'
import { launchApp, requests, type LaunchedApp } from './helpers/launch'
import {
  clickLink,
  expectCurrentPage,
  linkAt,
  linkCenter,
  linkDialogState,
  linkRects,
  openedUrls,
  openLinksBook,
  scrollPointIntoView,
  stubOpenExternal,
  LINKS_PDF
} from './helpers/links'
import { setDirection } from './helpers/navigation'
import { getOpenBook, toastTexts } from './helpers/open-book'
import { zoomToPercent } from './helpers/zoom'

// Both directions and both zooms, each once (e2e pruning 2026-11-27): LTR at fit spread, RTL at
// 200 %. The link boxes are placed per page box (unit-tested in linkBox), so the other two
// pairs repeated the same check.
const DIRECTIONS = ['ltr', 'rtl'] as const
const ZOOM_FOR: Record<(typeof DIRECTIONS)[number], null | 200> = { ltr: null, rtl: 200 }

test.describe('links in PDFs', () => {
  const launches: LaunchedApp[] = []
  const launch = async (): Promise<LaunchedApp> => {
    const launched = await launchApp()
    launches.push(launched)
    await stubOpenExternal(launched.app) // no browser can ever open
    await openLinksBook(launched)
    return launched
  }
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  for (const direction of DIRECTIONS) {
    for (const zoom of [ZOOM_FOR[direction]]) {
      test(`F025_AC2_internalLinksFollowed_${direction}_${zoom === null ? 'fitSpread' : `${zoom}pct`}`, async () => {
        test.setTimeout(180_000)
        const launched = await launch()
        const { window, app } = launched
        await setDirection(window, direction)
        if (zoom !== null) await zoomToPercent(window, zoom)

        for (const target of [3, 5]) {
          await expectCurrentPage(window, 1)
          await clickLink(launched, 1, target === 3 ? 0 : 1)
          await expectCurrentPage(window, target)
          await expect
            .poll(async () => (await shownPages(window)).some((p) => p.page === target), { timeout: 15_000 })
            .toBe(true)
          // Page 3's (and page 5's) link back to page 1.
          await clickLink(launched, target, 0)
          await expectCurrentPage(window, 1)
          await expect
            .poll(async () => (await shownPages(window)).some((p) => p.page === 1), { timeout: 15_000 })
            .toBe(true)
        }

        expect((await getOpenBook(window))?.currentPage).toBe(1)
        expect((await requests(app)).blocked).toEqual([])
        expect((await linkDialogState(app)).open).toBe(false)
        await expectNoPageErrors(launched)
      })
    }
  }

  test('F025_AC6_hoverCursorAndTooltip', async () => {
    test.setTimeout(120_000)
    const launched = await launch()
    const { window, app } = launched
    const { view, links } = await linkRects(generated(LINKS_PDF), 1)

    // Page 3's link: pointer cursor and the name "Go to page 3" (links.pdf has no page labels). F-045: it
    // can peek, so it has no title (the browser tooltip would cover the preview).
    const toPage3 = await scrollPointIntoView(window, 1, view, links[0].rect)
    await expect.poll(() => linkAt(window, toPage3), { timeout: 15_000 }).not.toBeNull()
    await window.mouse.move(toPage3.x, toPage3.y)
    expect(await linkAt(window, toPage3)).toEqual({
      target: 'page',
      title: null,
      label: 'Go to page 3',
      cursor: 'pointer'
    })

    // The web link shows its address.
    const toWeb = await scrollPointIntoView(window, 1, view, links[2].rect)
    await window.mouse.move(toWeb.x, toWeb.y)
    expect(await linkAt(window, toWeb)).toEqual({
      target: 'web',
      title: 'https://example.com/',
      label: expect.stringContaining('example.com'),
      cursor: 'pointer'
    })

    // A click on the page well away from every link area does nothing.
    const width = view[2] - view[0]
    const height = view[3] - view[1]
    const spots = [
      [0.5, 0.95],
      [0.9, 0.5],
      [0.5, 0.5]
    ]
    let outside: { x: number; y: number } | null = null
    for (const [fx, fy] of spots) {
      const pdfX = view[0] + width * fx
      const pdfY = view[1] + height * (1 - fy)
      const clear = links.every(
        ({ rect }) => pdfX < rect[0] - 20 || pdfX > rect[2] + 20 || pdfY < rect[1] - 20 || pdfY > rect[3] + 20
      )
      if (clear) {
        outside = await linkCenter(window, 1, view, [pdfX, pdfY, pdfX, pdfY])
        break
      }
    }
    expect(outside, 'a spot on page 1 away from all links').not.toBeNull()
    const spot = outside as { x: number; y: number }
    expect(await linkAt(window, spot)).toBeNull()
    await stubOpenExternal(app)
    const toastsBefore = await toastTexts(window)
    await window.mouse.click(spot.x, spot.y)
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect((await getOpenBook(window))?.currentPage).toBe(1)
    expect((await linkDialogState(app)).open).toBe(false)
    expect(await openedUrls(app)).toEqual([])
    expect(await toastTexts(window)).toEqual(toastsBefore)

    // ... while a click on a link area does act (so "nothing happens" above means something).
    await window.mouse.move(toPage3.x, toPage3.y)
    await window.mouse.click(toPage3.x, toPage3.y)
    await expectCurrentPage(window, 3)
    await expectNoPageErrors(launched)
  })
})
