// F-037: Back after a jump. Fixtures: outline.pdf (8 pages; labels Cover, i, ii, 1-5; at 1600 x 900
// the spreads are [1] [2, 3] [4, 5] [6, 7] [8]; page 6 is labelled "3", page 4 "1", page 2 "i"),
// links.pdf (5 pages, no labels; page 1's first link goes to page 3, page 3's first link to page 1,
// page 1's third link is the web link), highlight-text.pdf (4 pages: [1] [2, 3] [4]), two-pages.pdf,
// rtl.pdf (12 pages), DeepWork.pdf (190 pages, no labels).
import { expect, test } from '@playwright/test'
import {
  altLeft,
  altRight,
  backButton,
  backButtonNamed,
  closeLaunched,
  expectBackButton,
  expectHistory,
  expectNoBackButton,
  goToAndWait,
  launchTracked
} from './helpers/back-after-jump'
import { expectInnerSize, expectShown, setContentSize } from './helpers/book-spread'
import { expectCurrentPage, writeBookState } from './helpers/book-state'
import { openContents, outlinePdf, rowButton } from './helpers/contents-panel'
import { book, generated } from './helpers/fixtures'
import { addViaStore, textInput } from './helpers/highlights'
import { openPanel, rowButtonOf } from './helpers/highlights-panel'
import { makeUserDataDir, logLines } from './helpers/launch'
import { libraryState, recentCard } from './helpers/library'
import {
  clickLink,
  clickWebLink,
  expectDialogClosed,
  expectDialogOpen,
  openLinksBook,
  sendLinkDialogInput
} from './helpers/links'
import { arrow, blur, dispatchWheel, indicator, setDirection } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { doubleClickAt } from './helpers/record'
import { openSearch, typeQuery, waitSearchDone } from './helpers/search'
import {
  chooseSetting,
  openSettingsWithKey,
  settingsButton,
  settingsClose,
  settingsDialog
} from './helpers/settings'
import { openBookAt } from './helpers/text-highlighter'
import { THEME_NAMES, tokenValue } from './helpers/themes'

const OUTLINE = outlinePdf()
const HT = generated('highlight-text.pdf')
const RTL = generated('rtl.pdf')
const TWO = generated('two-pages.pdf')
const DEEP = book('DeepWork.pdf')

test.afterEach(async () => {
  await closeLaunched()
})

/** Opens outline.pdf (1600 x 900 unless sized) on `page`, ready for keys. */
async function openOutline(page = 2) {
  const launched = await launchTracked()
  await openBookAt(launched, OUTLINE, { page })
  await blur(launched.window)
  return launched
}

test.describe('Back after a jump', () => {
  // wrong implementation caught: a source that doesn't record (one case each), one click that
  // records twice (Contents through followLink AND jumpTo: history [2, 2]), a jump inside the
  // shown spread that records, a label that is the PDF number
  test('F037_AC1_eachSourceRecordsOneJump', async () => {
    test.setTimeout(300_000)

    // Contents row "Chapter 2 Orchid" (page 6), from page 2
    {
      const { window } = await openOutline(2)
      await openContents(window)
      await rowButton(window, 'Chapter 2 Orchid').click()
      await expectCurrentPage(window, 6)
      await expectShown(window, [6, 7])
      await expectBackButton(window, 'Back to page i')
      await expectHistory(window, [2]) // one click, one entry
    }

    // search for "Page 6", accept the hit
    {
      const { window } = await openOutline(2)
      await openSearch(window)
      await typeQuery(window, 'Page 6')
      await waitSearchDone(window)
      await window.keyboard.press('Enter')
      await expectCurrentPage(window, 6)
      await expectShown(window, [6, 7])
      await expectBackButton(window, 'Back to page i')
      await expectHistory(window, [2])
    }

    // go-to "3" (the label of page 6)
    {
      const { window } = await openOutline(2)
      await goToAndWait(window, '3', 6)
      await expectShown(window, [6, 7])
      await expectBackButton(window, 'Back to page i')
      await expectHistory(window, [2])
    }

    // go-to "ii" (page 3, already shown): no origin, no button
    {
      const { window } = await openOutline(2)
      await goToAndWait(window, 'ii', 3)
      await expectShown(window, [2, 3])
      await expectNoBackButton(window)
      await expectHistory(window, [])
    }

    // links.pdf (no labels): page 1's link to page 3
    {
      const launched = await launchTracked()
      await openLinksBook(launched)
      await expectCurrentPage(launched.window, 1)
      await clickLink(launched, 1, 0)
      await expectCurrentPage(launched.window, 3)
      await expectShown(launched.window, [2, 3])
      await expectBackButton(launched.window, 'Back to page 1')
      await expectHistory(launched.window, [1])
    }

    // highlights-panel row on page 3 of highlight-text.pdf, from page 1
    {
      const launched = await launchTracked()
      await openBookAt(launched, HT, { page: 1 })
      const added = await addViaStore(launched.window, textInput(3, 'A sentence on page three.'))
      await openPanel(launched.window)
      await rowButtonOf(launched.window, added.id).click()
      await expectCurrentPage(launched.window, 3)
      await expectShown(launched.window, [2, 3])
      await expectBackButton(launched.window, 'Back to page 1')
      await expectHistory(launched.window, [1])
    }
  })

  // wrong implementation caught: a Back that does nothing / records itself / skips the on-screen
  // rule (target = newest entry even when it is shown) / pushes the same origin twice / a button
  // that stays when the target is on screen / Alt+Left that works only for the button
  test('F037_AC2_backReturnsAndWalksTrail', async () => {
    test.setTimeout(300_000)

    // click and key: one jump 2 -> 6, then Back both ways
    {
      const { window } = await openOutline(2)
      await goToAndWait(window, '3', 6)
      await expectBackButton(window, 'Back to page i')
      await backButton(window).click()
      await expectCurrentPage(window, 2)
      await expectNoBackButton(window)
      await expectHistory(window, []) // the Back added no entry

      await goToAndWait(window, '3', 6)
      await expectHistory(window, [2])
      await blur(window)
      await window.keyboard.press('Alt+ArrowLeft')
      await expectCurrentPage(window, 2)
      await expectNoBackButton(window)
      await expectHistory(window, [])
    }

    // A -> B -> C -> D (pages 2, 4, 6, 8), then three Backs: C, B, A, and the button is gone
    {
      const { window } = await openOutline(2)
      await goToAndWait(window, '1', 4) // 2 -> 4
      await goToAndWait(window, '3', 6) // 4 -> 6
      await goToAndWait(window, '5', 8) // 6 -> 8
      await expectHistory(window, [2, 4, 6])
      await expectBackButton(window, 'Back to page 3') // page 6

      await blur(window)
      await window.keyboard.press('Alt+ArrowLeft')
      await expectCurrentPage(window, 6)
      await expectBackButton(window, 'Back to page 1') // page 4
      await expectHistory(window, [2, 4])
      await window.keyboard.press('Alt+ArrowLeft')
      await expectCurrentPage(window, 4)
      await expectBackButton(window, 'Back to page i') // page 2
      await expectHistory(window, [2])
      await window.keyboard.press('Alt+ArrowLeft')
      await expectCurrentPage(window, 2)
      await expectNoBackButton(window)
      await expectHistory(window, [])
    }

    // the origin on screen: 2 -> 6, then turn back to [2, 3] with the arrow keys
    {
      const { window } = await openOutline(2)
      await goToAndWait(window, '3', 6)
      await expectHistory(window, [2])
      await blur(window)
      await window.keyboard.press('ArrowLeft') // [4, 5]
      await expectShown(window, [4, 5])
      await expectBackButton(window, 'Back to page i')
      await window.keyboard.press('ArrowLeft') // [2, 3]
      await expectShown(window, [2, 3])
      await expectNoBackButton(window) // the only entry is on screen
      await window.keyboard.press('Alt+ArrowLeft') // changes nothing
      await window.waitForTimeout(300)
      await expectShown(window, [2, 3])
      expect((await getOpenBook(window))?.currentPage).toBe(2)
      await expectHistory(window, [2]) // turning pages never changes the history

      await window.keyboard.press('ArrowRight') // [4, 5]
      await expectShown(window, [4, 5])
      await expectBackButton(window, 'Back to page i') // back again
      await window.keyboard.press('ArrowLeft') // [2, 3]
      await expectShown(window, [2, 3])
      await goToAndWait(window, '5', 8) // 2 -> 8: the same origin is not pushed twice
      await expectHistory(window, [2])
    }

    // history [2, 6] with [6, 7] shown: Alt+Left goes to 2 and the entry on screen goes too
    {
      const { window } = await openOutline(2)
      await goToAndWait(window, '3', 6) // 2 -> 6
      await goToAndWait(window, '5', 8) // 6 -> 8
      await expectHistory(window, [2, 6])
      await blur(window)
      await window.keyboard.press('ArrowLeft') // [6, 7], current page 6
      await expectShown(window, [6, 7])
      await expectBackButton(window, 'Back to page i') // 6 is on screen and passed over
      await window.keyboard.press('Alt+ArrowLeft')
      await expectCurrentPage(window, 2)
      await expectHistory(window, [])
      await expectNoBackButton(window)
    }
  })

  // wrong implementation caught: recording in setCurrentPage (every move records), or in the wheel /
  // Home / End handlers; one real jump at the end proves the history works at all
  test('F037_AC3_notJumps', async () => {
    test.setTimeout(240_000)
    const { window } = await openOutline(1)
    const steps: Array<[() => Promise<unknown>, number[]]> = [
      [() => window.keyboard.press('ArrowRight'), [2, 3]],
      [() => window.keyboard.press('PageDown'), [4, 5]],
      [() => window.keyboard.press('Space'), [6, 7]],
      [() => dispatchWheel(window, [{ deltaY: 100, atMs: 0 }]), [8]],
      [() => window.keyboard.press('Home'), [1]],
      [() => window.keyboard.press('End'), [8]],
      [() => window.keyboard.press('ArrowLeft'), [6, 7]],
      [() => window.keyboard.press('PageUp'), [4, 5]]
    ]
    for (const [act, shown] of steps) {
      await act()
      await expectShown(window, shown) // it moved ...
      await expectHistory(window, []) // ... and recorded nothing
      await expectNoBackButton(window)
    }
    // a real jump records, so the checks above could fail
    await goToAndWait(window, '5', 8)
    await expectHistory(window, [4])
    await expectBackButton(window, 'Back to page 1')
  })

  // wrong implementation caught: a key that fires with Shift/Ctrl, on a repeat, an Alt+Right that
  // goes forward, a key mirrored in rtl, a key ignored with focus in the go-to input or on a
  // button, one that acts under settings or the link question, an Alt+arrow left unprevented,
  // history keys that change the URL
  test('F037_AC4_backKeyRules', async () => {
    test.setTimeout(420_000)

    // no book open: prevented, nothing else happens, the URL is the same
    {
      const launched = await launchTracked()
      const { window } = launched
      await window.evaluate(() =>
        (globalThis as unknown as { history: { pushState(a: unknown, b: string, c: string): void } }).history.pushState(
          {},
          '',
          '#probe'
        )
      )
      const url = window.url()
      expect(url.endsWith('#probe')).toBe(true)
      expect(await getOpenBook(window)).toBeNull()
      expect((await altLeft(window)).prevented).toBe(true)
      expect((await altRight(window)).prevented).toBe(true)
      await window.keyboard.press('Alt+ArrowLeft')
      await window.keyboard.press('Alt+ArrowRight')
      await window.waitForTimeout(200)
      expect(window.url()).toBe(url)
      expect(await getOpenBook(window)).toBeNull()
      await expectNoBackButton(window)
    }

    // ltr, outline.pdf
    {
      const { window } = await openOutline(2)
      // no target: nothing changes, the key is prevented, and plain ArrowLeft still pages
      expect((await altLeft(window)).prevented).toBe(true)
      expect((await altRight(window)).prevented).toBe(true)
      expect((await getOpenBook(window))?.currentPage).toBe(2)
      await window.keyboard.press('ArrowLeft')
      await expectCurrentPage(window, 1)
      await window.keyboard.press('ArrowRight')
      await expectCurrentPage(window, 2)
      await expectHistory(window, [])

      await goToAndWait(window, '3', 6) // 2 -> 6, history [2]
      await expectHistory(window, [2])
      const nothing: Array<[string, () => Promise<{ prevented: boolean }>]> = [
        ['Alt+Shift+Left', () => altLeft(window, { shiftKey: true })],
        ['Ctrl+Alt+Left', () => altLeft(window, { ctrlKey: true })],
        ['Alt+Right', () => altRight(window)],
        ['Alt+Left repeat', () => altLeft(window, { repeat: true })]
      ]
      for (const [name, send] of nothing) {
        expect((await send()).prevented, `${name} is prevented`).toBe(true)
        await window.waitForTimeout(150)
        expect((await getOpenBook(window))?.currentPage, `${name} changes nothing`).toBe(6)
        await expectHistory(window, [2])
      }

      // with focus in the go-to input
      await blur(window)
      await window.keyboard.press('Control+g')
      await expect(window.getByRole('textbox', { name: 'Go to page' })).toBeFocused()
      expect((await altLeft(window)).prevented).toBe(true)
      await expectCurrentPage(window, 2)
      await expectHistory(window, [])
      await window.keyboard.press('Escape')

      // with focus on a button
      await goToAndWait(window, '3', 6)
      await arrow(window, 'Next spread').focus()
      await expect(arrow(window, 'Next spread')).toBeFocused()
      expect((await altLeft(window)).prevented).toBe(true)
      await expectCurrentPage(window, 2)
      await expectHistory(window, [])

      // not while settings is open
      await goToAndWait(window, '3', 6)
      await openSettingsWithKey(window)
      expect((await altLeft(window)).prevented).toBe(true)
      await window.waitForTimeout(200)
      expect((await getOpenBook(window))?.currentPage).toBe(6)
      await expectHistory(window, [2])
      await settingsClose(window).click()
      // the dialog hides before its close event clears modalOpen; the focus return is in that
      // handler, so wait for it or Alt+Left can still be ignored under load
      await expect(settingsButton(window)).toBeFocused()
      await blur(window)
      expect((await altLeft(window)).prevented).toBe(true)
      await expectCurrentPage(window, 2)
      await expectHistory(window, [])
    }

    // rtl.pdf: the same page result, the key is not mirrored
    {
      const launched = await launchTracked()
      const { window } = launched
      await openBookAt(launched, RTL, { page: 2, direction: 'rtl' })
      await blur(window)
      await goToAndWait(window, '6', 6)
      await expectHistory(window, [2])
      expect((await altRight(window)).prevented).toBe(true) // would be "back" if the key were mirrored
      await window.waitForTimeout(150)
      expect((await getOpenBook(window))?.currentPage).toBe(6)
      expect((await altLeft(window)).prevented).toBe(true)
      await expectCurrentPage(window, 2)
      await expectHistory(window, [])
      await expectNoBackButton(window)
    }

    // the link question (F-028) open: links.pdf, 1 -> 3 -> 1 leaves history [1, 3] with page 1 shown
    {
      const launched = await launchTracked()
      const { window, app } = launched
      await openLinksBook(launched)
      await clickLink(launched, 1, 0)
      await expectCurrentPage(window, 3)
      await clickLink(launched, 3, 0)
      await expectCurrentPage(window, 1)
      await expectHistory(window, [1, 3])
      await expectBackButton(window, 'Back to page 3')
      await clickWebLink(launched)
      await expectDialogOpen(app, 'https://example.com/')
      await window.keyboard.press('Alt+ArrowLeft')
      expect((await altLeft(window)).prevented).toBe(true)
      await window.waitForTimeout(300)
      expect((await getOpenBook(window))?.currentPage).toBe(1)
      await expectHistory(window, [1, 3])
      await sendLinkDialogInput(app, 'escape')
      await expectDialogClosed(app)
      await blur(window)
      await window.keyboard.press('Alt+ArrowLeft')
      await expectCurrentPage(window, 3)
      await expectHistory(window, [1])
    }
  })

  // wrong implementation caught: a history that survives another book, a Back button or key that
  // works with no book / under the library, a reset that never happens when the first book returns
  test('F037_AC5_historyBelongsToOneBook', async () => {
    test.setTimeout(240_000)
    const { window } = await openOutline(2)
    await goToAndWait(window, '3', 6)
    await expectHistory(window, [2])
    await expectBackButton(window, 'Back to page i')

    // the library over the open book: no button, the key does nothing
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    await expectNoBackButton(window)
    expect((await altLeft(window)).prevented).toBe(true)
    await window.waitForTimeout(200)
    expect((await getOpenBook(window))?.currentPage).toBe(6)
    await expectHistory(window, [2])
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
    await expectBackButton(window, 'Back to page i')

    // back through the open book's own card (it opens nothing): the history is kept
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    await expectNoBackButton(window)
    await doubleClickAt(window, recentCard(window, 'outline'))
    await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
    expect((await getOpenBook(window))?.currentPage).toBe(6)
    await expectHistory(window, [2])
    await expectBackButton(window, 'Back to page i')

    // another book: empty history, no button, the key does nothing
    expect(await openPath(window, TWO)).toBe('opened')
    await expectCurrentPage(window, 1)
    await expectHistory(window, [])
    await expectNoBackButton(window)
    expect((await altLeft(window)).prevented).toBe(true)
    await window.waitForTimeout(200)
    expect((await getOpenBook(window))?.fileName).toBe('two-pages.pdf')
    expect((await getOpenBook(window))?.currentPage).toBe(1)

    // the first book again: still empty (the history was dropped with the book)
    expect(await openPath(window, OUTLINE)).toBe('opened')
    await expectHistory(window, [])
    await expectNoBackButton(window)
    expect((await altLeft(window)).prevented).toBe(true)
    expect((await getOpenBook(window))?.fileName).toBe('outline.pdf')
  })

  // wrong implementation caught: a label that is the PDF number (no labels / offset ignored), an
  // accessible name that differs from the text, a button out of the Tab order or without the focus
  // ring, a button on the wrong side, a layout that overlaps or wraps at 640 x 480
  test('F037_AC7_labelAndLook', async () => {
    test.setTimeout(480_000)

    // no page labels (DeepWork.pdf): the PDF number
    {
      const launched = await launchTracked()
      await openBookAt(launched, DEEP, { page: 1 })
      await setCurrentPage(launched.window, 7)
      await goToAndWait(launched.window, '40', 40)
      await expectBackButton(launched.window, 'Back to page 7')
      await expect(backButton(launched.window)).toHaveAttribute('title', 'Back to page 7 (Alt+Left)')
      await expectHistory(launched.window, [7])
    }

    // an offset (F-040): highlight-text.pdf with pageOffset 2 written before launch; page 3 is "1"
    {
      const userDataDir = await makeUserDataDir()
      await writeBookState(userDataDir, HT, 3, { pageOffset: 2 })
      const launched = await launchTracked({ userDataDir })
      await openBookAt(launched, HT, { page: 3 })
      await goToAndWait(launched.window, '2', 4) // the label of page 4
      await expectBackButton(launched.window, 'Back to page 1')
      await expect(backButton(launched.window)).toHaveAttribute('title', 'Back to page 1 (Alt+Left)')
      await expectHistory(launched.window, [3])
    }

    // labels, Tab and the focus ring, the side in both directions
    {
      const launched = await openOutline(2)
      const { window } = launched
      await goToAndWait(window, '3', 6)
      await expectBackButton(window, 'Back to page i')
      await expect(backButton(window)).toHaveAttribute('title', 'Back to page i (Alt+Left)')
      expect((await backButton(window).textContent())?.trim()).toBe('Back to page i')

      // reachable with Tab, with the focus ring
      await blur(window)
      let reached = false
      for (let i = 0; i < 40 && !reached; i++) {
        await window.keyboard.press('Tab')
        reached = await backButton(window).evaluate(
          (el) => el === (el.ownerDocument as unknown as { activeElement: unknown }).activeElement
        )
      }
      expect(reached, 'the Back button is reachable with Tab').toBe(true)
      const ring = (await window.evaluate(`(() => {
        const s = getComputedStyle(document.activeElement)
        return [s.outlineStyle, s.outlineWidth, s.outlineColor]
      })()`)) as string[]
      expect(ring[0]).toBe('dashed')
      expect(ring[1]).toBe('2px')
      expect(ring[2], 'focus ring colour').toBe(await tokenValue(window, 'color', '--focus-ring'))

      for (const direction of ['ltr', 'rtl'] as const) {
        await setDirection(window, direction)
        await expectBackButton(window, 'Back to page i')
        const back = await backButton(window).boundingBox()
        const pill = await indicator(window).boundingBox()
        if (back === null || pill === null) throw new Error('the button and the indicator must be on screen')
        if (direction === 'ltr') expect(back.x + back.width, 'left of the pill in ltr').toBeLessThanOrEqual(pill.x)
        else expect(back.x, 'right of the pill in rtl').toBeGreaterThanOrEqual(pill.x + pill.width)
      }
      await setDirection(window, 'ltr')

      // no log line holds the page label or the title (D10)
      const lines = launched.messages.filter((m) => m.text.includes('[jump]')).map((m) => m.text)
      lines.push(...(await logLines(launched, '[jump]')))
      for (const line of lines) {
        expect(line).not.toContain('Cover')
        expect(line).not.toContain('outline')
      }
    }

    // 640 x 480 in every theme: one line between the arrow strips, no overlap (label "Cover")
    {
      const launched = await launchTracked()
      const { window, app } = launched
      await setContentSize(app, 640, 480)
      await expectInnerSize(window, 640, 480)
      expect(await openPath(window, OUTLINE)).toBe('opened')
      await expectCurrentPage(window, 1)
      await expectShown(window, [1])
      await blur(window)
      await goToAndWait(window, '3', 6) // 1 -> 6 (single-page mode at this width)
      await expectBackButton(window, 'Back to page Cover')
      for (const theme of THEME_NAMES) {
        // the toolbar Theme group is hidden below 800 px (F-013): choose it in Settings
        await openSettingsWithKey(window)
        await chooseSetting(window, 'Theme', theme)
        await settingsClose(window).click()
        await expect(settingsDialog(window)).toBeHidden()
        await blur(window)
        await expectBackButton(window, 'Back to page Cover')
        const back = await backButtonNamed(window, 'Back to page Cover').boundingBox()
        const pill = await indicator(window).boundingBox()
        const previous = await arrow(window, 'Previous spread').boundingBox()
        const next = await arrow(window, 'Next spread').boundingBox()
        if (back === null || pill === null || previous === null || next === null) {
          throw new Error(`${theme}: boxes must be on screen`)
        }
        expect(
          Math.abs(back.y + back.height / 2 - (pill.y + pill.height / 2)),
          `${theme}: one line`
        ).toBeLessThanOrEqual(4)
        expect(back.x + back.width, `${theme}: no overlap with the pill`).toBeLessThanOrEqual(pill.x)
        expect(back.x, `${theme}: right of the previous strip`).toBeGreaterThanOrEqual(previous.x + previous.width)
        expect(pill.x + pill.width, `${theme}: left of the next strip`).toBeLessThanOrEqual(next.x)
        expect(back.height, `${theme}: a single line of text`).toBeLessThan(48)
      }
    }
  })
})
