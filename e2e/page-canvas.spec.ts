import { expect, test } from '@playwright/test'
import { generated } from './helpers/fixtures'
import { harness, openOk, type Harness } from './helpers/harness'
import { launchApp, openHarness, type LaunchedApp } from './helpers/launch'

// PageCanvas's contract (F-002 "Data and interfaces"), through the render harness.
// A fresh app per test: before the fix an invalid size crashes the whole renderer.
test.describe('PageCanvas contract', () => {
  let launched: LaunchedApp
  let h: Harness

  test.beforeEach(async () => {
    launched = await launchApp()
    await openHarness(launched.window)
    h = harness(launched.window)
    await openOk(h, generated('rotated.pdf')) // 4 pages
  })
  test.afterEach(async () => {
    await launched.close()
  })

  /** Mounts the pages without waiting: `show` waits for "not loading", which never comes here. */
  const mount = (pages: Array<{ pageNumber: number; cssWidth: number; cssHeight: number }>) =>
    h.inPage<number>(`h.show(${JSON.stringify(pages)}).catch(() => {}); return 0`)

  test('pageCanvas_invalidSizeStartsNoRender', async () => {
    const invalid = [
      { cssWidth: 0, cssHeight: 0 },
      { cssWidth: -300, cssHeight: 400 },
      { cssWidth: 300, cssHeight: -400 },
      { cssWidth: Number.NaN, cssHeight: 400 },
      { cssWidth: 300, cssHeight: Number.NaN }
    ]
    await mount(invalid.map((size) => ({ pageNumber: 1, ...size })))

    // The loading placeholder stays for each slot, the app is still there, and nothing rendered.
    await expect(launched.window.locator('[data-testid="page-placeholder"]')).toHaveCount(5)
    await expect(launched.window.getByText('Render harness')).toBeVisible()
    await launched.window.waitForTimeout(500)
    const slots = await h.slots()
    expect(slots).toHaveLength(5)
    for (const slot of slots) {
      expect(slot.state).toBe('loading')
      expect(slot.renders).toBe(0)
      expect(slot.canvas).toBeNull()
    }
    await expect(launched.window.locator('[data-testid="page-error"]')).toHaveCount(0)
  })

  test('pageCanvas_pageOutsideRangeShowsErrorPlaceholder', async () => {
    await mount([
      { pageNumber: 0, cssWidth: 300, cssHeight: 400 },
      { pageNumber: 5, cssWidth: 300, cssHeight: 400 }
    ])
    await expect(launched.window.getByText("Page 0 couldn't be displayed")).toBeVisible()
    await expect(launched.window.getByText("Page 5 couldn't be displayed")).toBeVisible()
    const slots = await h.slots()
    expect(slots.map((s) => s.state)).toEqual(['error', 'error'])
  })

  test('pageCanvas_rendersWhenSizeBecomesValidWhileMounted', async () => {
    await mount([{ pageNumber: 1, cssWidth: 0, cssHeight: 0 }])
    const slotLocator = launched.window.locator('[data-slot]')
    await expect(launched.window.locator('[data-testid="page-placeholder"]')).toHaveCount(1)
    const before = await h.slots()
    expect(before[0].state).toBe('loading')
    expect(before[0].renders).toBe(0)

    // Mark the DOM element, so a remount can be told from a prop change.
    await slotLocator.evaluate((el) => {
      ;(el as unknown as Record<string, unknown>).__mounted = true
    })

    const slots = await h.update([{ pageNumber: 1, cssWidth: 300, cssHeight: 400 }])
    expect(slots).toHaveLength(1)
    expect(slots[0].state).toBe('rendered')
    expect(slots[0].renders).toBe(1)
    expect(slots[0].canvas?.cssWidth).toBe(300)
    expect(slots[0].canvas?.cssHeight).toBe(400)
    const marked = await slotLocator.evaluate(
      (el) => (el as unknown as Record<string, unknown>).__mounted === true
    )
    expect(marked, 'the slot element was replaced (remounted)').toBe(true)
  })

  // Round 2, finding 1: valid size S, then an invalid one, then S again. The slot must go through
  // "loading" for the second render; it must not say "rendered" while the canvas is being redrawn.
  test('pageCanvas_validInvalidSameValidSizeRendersAgainThroughLoading', async () => {
    const valid = { pageNumber: 1, cssWidth: 300, cssHeight: 400 }
    const first = await h.show([valid])
    expect(first[0].state).toBe('rendered')
    expect(first[0].renders).toBe(1)

    // Invalid size: `update` waits for "not loading", which never comes, so don't wait for it.
    await h.inPage<number>(
      `h.update([{ pageNumber: 1, cssWidth: 0, cssHeight: 0 }]).catch(() => {}); return 0`
    )
    await expect(launched.window.locator('[data-testid="page-placeholder"]')).toHaveCount(1)
    await expect(launched.window.locator('[data-testid="page-canvas"]')).toHaveAttribute(
      'data-state',
      'loading'
    )

    // Back to the same valid size, watching every write to the canvas size and every state change.
    const result = await h.inPage<{
      writesWhileRendered: number
      writes: number
      statesAtUpdate: string[]
      stateAtUpdate: string
      inkAtUpdate: number
    }>(`
      const root = document.querySelector('[data-slot]')
      let writes = 0
      let writesWhileRendered = 0
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === 'attributes' && (record.attributeName === 'width' || record.attributeName === 'height')) {
            writes++
            const pageCanvas = root.querySelector('[data-testid="page-canvas"]')
            if (pageCanvas.dataset.state === 'rendered') writesWhileRendered++
          }
        }
      })
      observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['width', 'height', 'data-state'] })
      const slots = await h.update([{ pageNumber: 1, cssWidth: 300, cssHeight: 400 }])
      await new Promise((resolve) => setTimeout(resolve, 500))
      observer.disconnect()
      return {
        writes,
        writesWhileRendered,
        statesAtUpdate: slots[0].states,
        stateAtUpdate: slots[0].state,
        inkAtUpdate: slots[0].canvas ? slots[0].canvas.inkShare : -1
      }
    `)

    // update() resolves only after the second render has finished: it saw the canvas being
    // redrawn (at least one size write), and none of those writes happened while the slot said
    // "rendered".
    expect(result.writes, 'the second render never touched the canvas before update resolved').toBeGreaterThan(0)
    expect(
      result.writesWhileRendered,
      'the canvas was cleared and redrawn while data-state was "rendered"'
    ).toBe(0)
    expect(result.stateAtUpdate).toBe('rendered')
    expect(result.inkAtUpdate, 'the page is not blank when update resolves').toBeGreaterThan(0)

    // The slot went loading, rendered, loading, rendered: two renders, and a loading in between.
    const slots = await h.slots()
    expect(slots[0].states).toEqual(['loading', 'rendered', 'loading', 'rendered'])
    expect(slots[0].renders).toBe(2)
    expect(slots[0].state).toBe('rendered')
    expect(slots[0].canvas?.pixelWidth).toBe(300)
    expect(slots[0].canvas?.inkShare ?? 0).toBeGreaterThan(0)
  })

  test('pageCanvas_renderedCanvasHasAccessibleName', async () => {
    await h.show([
      { pageNumber: 2, cssWidth: 400, cssHeight: 300 },
      { pageNumber: 3, cssWidth: 300, cssHeight: 400 }
    ])
    for (const n of [2, 3]) {
      const canvas = launched.window.locator(`[data-page-number="${n}"] canvas`)
      await expect(canvas).toHaveAttribute('role', 'img')
      await expect(canvas).toHaveAttribute('aria-label', `Page ${n}`)
    }
    await expect(launched.window.getByRole('img', { name: 'Page 2' })).toBeVisible()
  })
})
