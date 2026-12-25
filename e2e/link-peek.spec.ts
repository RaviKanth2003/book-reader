// F-045: link peek. Fixture links.pdf (5 pages, no labels): page 1 links to pages 3 and 5 and to
// https://example.com/ (link indexes 0, 1, 2); pages 3 and 5 link back to page 1. At 1600 x 900 the
// spreads are [1] [2, 3] [4, 5].
import { expect, test } from '@playwright/test'
import {
  altLeft,
  backButton,
  closeLaunched,
  expectBackButton,
  expectHistory,
  jumpHistory,
  launchTracked
} from './helpers/back-after-jump'
import { expectNoPageErrors, expectShown, waitRendered } from './helpers/book-spread'
import { writeBookState } from './helpers/book-state'
import { generated } from './helpers/fixtures'
import {
  altClick,
  card,
  edges,
  expectClosed,
  expectDrawn,
  expectPeek,
  freeSpot,
  goButton,
  linkPoint,
  openPeek,
  pauseClock,
  peek,
  setPeekDelay
} from './helpers/link-peek'
import {
  expectCurrentPage,
  expectDialogClosed,
  expectDialogOpen,
  linkAt,
  openLinksBook,
  sendLinkDialogInput,
  stubOpenExternal,
  LINKS_PDF
} from './helpers/links'
import { logText, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { blur, goToInput } from './helpers/navigation'
import { getOpenBook, setCurrentPage } from './helpers/open-book'
import { getHighlightSelection, domSelectionText, waitTextLayers } from './helpers/text-highlighter'
import { selectByDrag } from './helpers/meaning'
import { chooseTheme, computed, THEME_NAMES, tokenValue } from './helpers/themes'
import { setModalOpen, zoomButton, zoomToPercent } from './helpers/zoom'

const URL_EXAMPLE = 'https://example.com/'
const TO_3 = 0
const TO_5 = 1
const TO_WEB = 2
const AWAY = { x: 5, y: 450 }

test.afterEach(async () => {
  await closeLaunched()
})

async function open(options: Parameters<typeof launchTracked>[0] = {}): Promise<LaunchedApp> {
  const launched = await launchTracked(options)
  await stubOpenExternal(launched.app) // no browser can ever open
  await openLinksBook(launched)
  return launched
}

const currentPage = async (launched: LaunchedApp) => (await getOpenBook(launched.window))?.currentPage
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test.describe('link peek', () => {
  // wrong implementation caught: a preview at once or after another rest time, an Alt+click that
  // waits or jumps, a preview that records a jump, a preview for the web link
  test('F045_AC1_restAndAltClickShowPreview', async () => {
    test.setTimeout(180_000)
    const launched = await open()
    const { window, app } = launched
    const to3 = await linkPoint(window, 1, TO_3)
    const toWeb = await linkPoint(window, 1, TO_WEB)
    await window.mouse.move(AWAY.x, AWAY.y)

    await pauseClock(window)
    await window.mouse.move(to3.x, to3.y)
    await window.clock.runFor(499)
    await sleep(300) // real time: anything opened early would have reached the page
    await expect(card(window), 'nothing before 500 ms').toHaveCount(0)
    await window.clock.runFor(2)
    await expectPeek(window, { open: true, page: 3 })
    await window.clock.resume()
    await expectDrawn(window)
    await expect(card(window).getByText('Page 3', { exact: true })).toBeVisible()
    await expect(goButton(window)).toHaveText('Go to page 3')
    // beside the link: close to it, not over it
    const link = await edges(window.locator('[data-testid="page-link"][aria-label="Go to page 3"]'))
    const box = await edges(card(window))
    const gapX = Math.max(box.left - link.right, link.left - box.right)
    const gapY = Math.max(box.top - link.bottom, link.top - box.bottom)
    expect(Math.max(gapX, gapY), 'the card does not cover the link').toBeGreaterThanOrEqual(0)
    expect(Math.max(gapX, gapY), 'the card is beside the link').toBeLessThanOrEqual(16)
    expect(await currentPage(launched)).toBe(1)
    expect(await jumpHistory(window)).toEqual([])

    await window.keyboard.press('Escape')
    await expectClosed(window)
    await window.mouse.move(AWAY.x, AWAY.y)

    // Alt + click: at once
    await pauseClock(window)
    await altClick(window, to3)
    await window.clock.runFor(99)
    await expect(card(window), 'shown within 100 ms').toHaveCount(1)
    await window.clock.resume()
    await expectDrawn(window)
    expect(await currentPage(launched)).toBe(1)
    expect(await jumpHistory(window)).toEqual([])
    await window.keyboard.press('Escape')
    await expectClosed(window)

    // the web link never peeks
    await window.mouse.move(toWeb.x, toWeb.y)
    await sleep(900)
    await expect(card(window)).toHaveCount(0)
    await altClick(window, toWeb)
    await expectDialogOpen(app, URL_EXAMPLE)
    await expect(card(window)).toHaveCount(0)
    await sendLinkDialogInput(app, 'escape')
    await expectDialogClosed(app)
    await expectNoPageErrors(launched)
  })

  // wrong implementation caught (one step each): that closer missing; a preview that closes while the
  // pointer crosses the gap onto it; an Escape that also clears the selection
  test('F045_AC2_everythingCloses', async () => {
    test.setTimeout(240_000)
    const launched = await open()
    const { window } = launched
    const to3 = await linkPoint(window, 1, TO_3)

    // Escape order with a text selection (resting, so no click touches the selection)
    await waitTextLayers(window, [1])
    await selectByDrag(window, 1, 'Contents')
    expect((await linkAt(window, to3))?.target, 'the link is still reachable').toBe('page')
    await window.mouse.move(to3.x, to3.y)
    await expectDrawn(window)
    await window.keyboard.press('Escape')
    await expectClosed(window, 'first Escape closes the preview')
    expect((await getHighlightSelection(window)).selection).toBe('text')
    expect(await domSelectionText(window)).toContain('Contents')
    await window.keyboard.press('Escape')
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBeNull()

    // onto the preview keeps it open; 200 px away closes it
    await window.mouse.move(AWAY.x, AWAY.y)
    await openPeek(window, to3)
    const box = await edges(card(window))
    await window.mouse.move((box.left + box.right) / 2, (box.top + box.bottom) / 2, { steps: 8 })
    await sleep(600)
    await expect(card(window), 'the pointer on the preview keeps it').toHaveCount(1)
    const link = await edges(window.locator('[data-testid="page-link"][aria-label="Go to page 3"]'))
    const away = await freeSpot(window, [box, link], 200)
    await window.mouse.move(away.x, away.y)
    await expectClosed(window, 'the pointer left')

    await openPeek(window, to3)
    await window.keyboard.press('PageDown')
    await expectClosed(window, 'PageDown')
    await expect.poll(() => currentPage(launched)).not.toBe(1)
    await setCurrentPage(window, 1)
    await waitRendered(window, 1)

    await openPeek(window, await linkPoint(window, 1, TO_3))
    await window.mouse.wheel(0, 100)
    await expectClosed(window, 'a wheel turn')
    await sleep(600) // the wheel's own page turn settles
    await setCurrentPage(window, 1)
    await waitRendered(window, 1)

    await openPeek(window, await linkPoint(window, 1, TO_3))
    await window.keyboard.press('Control+=')
    await expectClosed(window, 'Ctrl+=')
    await zoomButton(window, 'Fit spread').click()
    await blur(window)

    await openPeek(window, await linkPoint(window, 1, TO_3))
    await window.keyboard.press('Control+g')
    await expectClosed(window, 'Ctrl+G')
    await expect(goToInput(window)).toBeVisible()
    await window.keyboard.press('Escape')
    await expect(goToInput(window)).toHaveCount(0)

    const again = await linkPoint(window, 1, TO_3)
    await openPeek(window, again)
    const spot = await freeSpot(window, [await edges(card(window))], 20)
    // timers stopped: the leave delay can't close it, so only the press itself can
    await pauseClock(window)
    await window.mouse.move(spot.x, spot.y)
    await sleep(400)
    await expect(card(window), 'still open before the press').toHaveCount(1)
    await window.mouse.down()
    await window.mouse.up()
    await expectClosed(window, 'a click outside')
    await window.clock.resume()
    expect(await currentPage(launched)).toBe(1)

    await openPeek(window, again)
    await window.evaluate(`window.dispatchEvent(new Event('blur'))`)
    await expectClosed(window, 'the window loses focus')
    await expectNoPageErrors(launched)
  })

  // wrong implementation caught: a click or button that jumps twice or records nothing, a preview left
  // after the jump, a rest timer still running after a quick click
  test('F045_AC3_clickAndButtonJumpOnce', async () => {
    test.setTimeout(180_000)
    const launched = await open()
    const { window } = launched
    const jumped = async () => {
      await expectCurrentPage(window, 3)
      await expectShown(window, [2, 3])
      await expectClosed(window)
      await expectHistory(window, [1])
      await expectBackButton(window, 'Back to page 1')
    }
    const goBack = async () => {
      await backButton(window).click()
      await expectCurrentPage(window, 1)
      await waitRendered(window, 1)
      await window.mouse.move(AWAY.x, AWAY.y)
    }

    let to3 = await linkPoint(window, 1, TO_3)
    await openPeek(window, to3)
    await window.mouse.click(to3.x, to3.y)
    await jumped()
    await goBack()

    to3 = await linkPoint(window, 1, TO_3)
    await openPeek(window, to3)
    const button = await edges(goButton(window))
    await window.mouse.move((button.left + button.right) / 2, (button.top + button.bottom) / 2, { steps: 8 })
    await window.mouse.down()
    await window.mouse.up()
    await jumped()
    await goBack()

    // a plain click before 500 ms
    to3 = await linkPoint(window, 1, TO_3)
    await window.mouse.click(to3.x, to3.y)
    await expectCurrentPage(window, 3)
    await sleep(500)
    expect(await peek(window)).toMatchObject({ open: false, canvases: 0 })
    await expect(card(window)).toHaveCount(0)
    await expectHistory(window, [1])
    await expectNoPageErrors(launched)
  })

  // wrong implementation caught: peekability not following the shown pages, a title left on a link
  // that peeks (the browser tooltip covers it), the web link losing its title
  test('F045_AC4_linkBackPeeksAndTitles', async () => {
    test.setTimeout(180_000)
    const launched = await open()
    const { window } = launched
    expect(await linkAt(window, await linkPoint(window, 1, TO_WEB))).toMatchObject({ title: URL_EXAMPLE })
    expect(await linkAt(window, await linkPoint(window, 1, TO_3))).toMatchObject({
      title: null,
      label: 'Go to page 3'
    })

    await setCurrentPage(window, 3)
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)
    const to1 = await linkPoint(window, 3, 0)
    await expect.poll(() => linkAt(window, to1)).toMatchObject({ title: null, label: 'Go to page 1' })
    await window.mouse.move(to1.x, to1.y)
    await expectDrawn(window)
    await expectPeek(window, { open: true, page: 1 })
    await expect(card(window).getByText('Page 1', { exact: true })).toBeVisible()
    expect(await currentPage(launched)).toBe(3)
    await expectNoPageErrors(launched)
  })

  // wrong implementation caught: a picture that grows with the zoom or past its caps, a canvas or a
  // page kept after close, a held page released, a drawing left running after the pointer left
  test('F045_AC5_smallAndReleased', async () => {
    test.setTimeout(300_000)
    const launched = await open()
    const { window } = launched
    const sizes = () =>
      window.evaluate(`(() => {
        const c = document.querySelector('[data-testid="link-peek"] canvas')
        const r = c.getBoundingClientRect()
        return { pixelWidth: c.width, pixelHeight: c.height, cssWidth: r.width, cssHeight: r.height }
      })()`) as Promise<{ pixelWidth: number; pixelHeight: number; cssWidth: number; cssHeight: number }>
    const capped = async () => {
      const s = await sizes()
      expect(s.pixelWidth).toBeLessThanOrEqual(720)
      expect(s.pixelHeight).toBeLessThanOrEqual(960)
      expect(s.cssWidth).toBeLessThanOrEqual(360.5)
      expect(s.cssHeight).toBeLessThanOrEqual(480.5)
      // one of the two caps is reached: the picture is not a thumbnail
      expect(Math.max(s.cssWidth / 360, s.cssHeight / 480)).toBeGreaterThan(0.98)
      return s
    }

    // ten peeks each of page 5 (outside the render window) and page 3 (held by the book view)
    for (const index of [TO_5, TO_3]) {
      const point = await linkPoint(window, 1, index)
      for (let i = 0; i < 10; i++) {
        await openPeek(window, point)
        await window.keyboard.press('Escape')
        await expect(card(window)).toHaveCount(0)
      }
    }
    await expectPeek(window, { open: false, canvases: 0, released: 10 })

    await openPeek(window, await linkPoint(window, 1, TO_3))
    const fit = await capped()
    await window.keyboard.press('Escape')
    await zoomToPercent(window, 200)
    await openPeek(window, await linkPoint(window, 1, TO_3))
    const zoomed = await capped()
    expect(Math.abs(zoomed.cssWidth - fit.cssWidth), 'the zoom does not size the picture').toBeLessThanOrEqual(1)
    expect(Math.abs(zoomed.pixelWidth - fit.pixelWidth)).toBeLessThanOrEqual(2)
    await window.keyboard.press('Escape')
    await expectClosed(window)
    await zoomButton(window, 'Fit spread').click()
    await blur(window)

    // leaving before the drawing finishes cancels it
    await setPeekDelay(window, 2000)
    const cancelled = (await peek(window))?.cancelled ?? Number.NaN
    const to5 = await linkPoint(window, 1, TO_5)
    await altClick(window, to5)
    await expect(card(window)).toBeVisible()
    await sleep(50)
    const spot = await freeSpot(window, [await edges(card(window))], 100)
    await window.mouse.move(spot.x, spot.y)
    await expectClosed(window, 'left early')
    await expectPeek(window, { cancelled: cancelled + 1 })
    await sleep(2500) // past the delay: nothing comes back
    expect(await peek(window)).toMatchObject({ open: false, canvases: 0, cancelled: cancelled + 1 })

    // the book view's own drawing of page 3 was not harmed
    await setCurrentPage(window, 3)
    await expectShown(window, [2, 3])
    await waitRendered(window, 2)
    await expectNoPageErrors(launched)
  })

  // wrong implementation caught: no shimmer or one at once, a picture without the page filter in Sepia
  // or Dark, a fade that ignores reduced motion (or no fade at all)
  test('F045_AC6_shimmerAndThemes', async () => {
    test.setTimeout(180_000)
    const launched = await open()
    const { window } = launched
    const to3 = await linkPoint(window, 1, TO_3)
    const shimmer = card(window).locator('.animate-pulse')
    const animation = () =>
      window.evaluate(`getComputedStyle(document.querySelector('[data-testid="link-peek"]')).animationName`)

    await setPeekDelay(window, 2000)
    await pauseClock(window)
    await altClick(window, to3)
    await expect(card(window)).toHaveCount(1)
    await window.clock.runFor(299)
    await sleep(200)
    await expect(shimmer, 'no shimmer before 300 ms').toHaveCount(0)
    await window.clock.runFor(2)
    await expect(shimmer, 'the shimmer after 300 ms').toBeVisible()
    await window.clock.runFor(2000)
    await window.clock.resume()
    await expectDrawn(window)
    await expect(shimmer).toHaveCount(0)
    await window.keyboard.press('Escape')
    await setPeekDelay(window, 0)

    const filters: string[] = []
    for (const theme of THEME_NAMES) {
      await chooseTheme(window, theme)
      await blur(window)
      const expected = await tokenValue(window, 'filter', '--page-filter')
      filters.push(expected)
      await openPeek(window, to3)
      await expect
        .poll(() => computed(window, '[data-testid="link-peek"] canvas', 'filter'), { message: theme })
        .toBe(expected)
      expect(await animation(), `${theme}: the card fades in`).not.toBe('none')
      await window.keyboard.press('Escape')
      await expectClosed(window)
    }
    expect(new Set(filters).size, 'the three themes differ').toBe(3)

    await window.emulateMedia({ reducedMotion: 'reduce' })
    await openPeek(window, to3)
    expect(await animation(), 'no fade with reduced motion').toBe('none')
    await expectNoPageErrors(launched)
  })

  // wrong implementation caught: the PDF page number in the caption, Alt alone opening, an Escape-only
  // close that leaves the preview on Alt+Left, Ctrl/Shift/Meta + Alt + click peeking or jumping,
  // a preview over Settings or the link question, a label or address in the log
  test('F045_AC7_labelsAndKeys', async () => {
    test.setTimeout(240_000)
    const userDataDir = await makeUserDataDir()
    await writeBookState(userDataDir, generated(LINKS_PDF), 1, { pageOffset: 2 })
    const launched = await open({ userDataDir })
    const { window, app } = launched
    const to3 = await linkPoint(window, 1, TO_3)

    await window.mouse.move(AWAY.x, AWAY.y)
    await window.keyboard.down('Alt')
    await sleep(800)
    await window.keyboard.up('Alt')
    await expect(card(window), 'Alt alone').toHaveCount(0)
    expect(await currentPage(launched)).toBe(1)

    await openPeek(window, to3)
    await expect(card(window).getByText('Page 1', { exact: true })).toBeVisible()
    await expect(goButton(window)).toHaveText('Go to page 1')
    await window.keyboard.press('Escape')

    for (const extra of ['Control', 'Shift', 'Meta'] as const) {
      await window.mouse.move(AWAY.x, AWAY.y)
      await altClick(window, to3, [extra])
      await sleep(900)
      await expect(card(window), `${extra}+Alt+click`).toHaveCount(0)
      expect(await currentPage(launched), `${extra}+Alt+click`).toBe(1)
      expect(await jumpHistory(window)).toEqual([])
    }

    await setModalOpen(window, true)
    await window.mouse.move(AWAY.x, AWAY.y)
    await altClick(window, to3)
    await sleep(900)
    await expect(card(window), 'while a dialog or Settings is open').toHaveCount(0)
    await setModalOpen(window, false)

    await window.mouse.move(AWAY.x, AWAY.y)
    const toWeb = await linkPoint(window, 1, TO_WEB)
    await window.mouse.click(toWeb.x, toWeb.y)
    await expectDialogOpen(app, URL_EXAMPLE)
    await altClick(window, to3)
    await sleep(900)
    await expect(card(window), 'while the link question is open').toHaveCount(0)
    await sendLinkDialogInput(app, 'escape')
    await expectDialogClosed(app)

    // Alt+Left with a preview open: it closes and Back still works
    await window.mouse.move(AWAY.x, AWAY.y)
    await window.mouse.click(to3.x, to3.y)
    await expectCurrentPage(window, 3)
    await expectHistory(window, [1])
    await waitRendered(window, 2)
    await openPeek(window, await linkPoint(window, 3, 0))
    await altLeft(window)
    await expectCurrentPage(window, 1)
    await expectClosed(window, 'Alt+Left')
    await expectHistory(window, [])

    const log = await logText(launched)
    expect(log).not.toContain('example.com')
    expect(log).not.toContain('Go to page')
    await expectNoPageErrors(launched)
  })
})
