import { expect, test } from '@playwright/test'
import { SERIAL } from './helpers/serial'
import {
  BOOK_PAGES,
  book,
  generated
} from './helpers/fixtures'
import {
  expectBookRendersSharp,
  fitPage,
  harness,
  openOk,
  pngBase64,
  type Harness
} from './helpers/harness'
import { launchApp, openHarness, type LaunchedApp } from './helpers/launch'

const QUICK_BOOK = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'

test.describe('render pages at the default device scale factor', () => {
  let launched: LaunchedApp
  let h: Harness

  test.beforeAll(async () => {
    launched = await launchApp()
    await openHarness(launched.window)
    h = harness(launched.window)
  })
  test.afterAll(async () => {
    await launched.close()
  })

  test('F002_AC1_quickBookRendersSharp', async () => {
    const { sizes } = await expectBookRendersSharp(h, book(QUICK_BOOK), 65)

    // The loading placeholder shows before the page is drawn, and the slot ends 'rendered'.
    const page = fitPage(sizes, 1, 1000)
    const [report] = await h.show([page])
    expect(report.states[0]).toBe('loading')
    expect(report.placeholderSeenWhileLoading).toBe(true)
    expect(report.state).toBe('rendered')
  })

  test('F002_AC1_pageLabels', async () => {
    await openOk(h, book('DeepWork.pdf'))
    expect(await h.pageLabels()).toBeNull()

    await openOk(h, book('Effective Java (2017, Addison-Wesley).pdf'))
    const labels = await h.pageLabels()
    expect(labels).toHaveLength(413)
    expect(labels?.[12]).toBe('xii') // page 13
    expect(labels?.[21]).toBe('1') // page 22
  })

  test('F002_AC1_allBooksRender @slow', async () => {
    test.setTimeout(30 * 60_000)
    // Opt-in (BOOK_READER_FULL=1): the Playwright config filters this test out otherwise.
    for (const [name, pages] of Object.entries(BOOK_PAGES)) {
      await expectBookRendersSharp(h, book(name), pages)
    }
  })

  test('F002_AC5_rotatedPagesMatchReference', async () => {
    expect(await h.devicePixelRatio()).toBe(1)
    await openOk(h, generated('rotated.pdf'))
    const { sizes } = await h.pageSizes()
    expect(sizes[1]).toEqual({ width: 400, height: 300 })
    expect(sizes[3]).toEqual({ width: 400, height: 300 })

    // cssWidth 300, height from the page's ratio after rotation: 400, 225, 400, 225.
    const pages = sizes.map((size, i) => ({
      pageNumber: i + 1,
      cssWidth: 300,
      cssHeight: Math.round((300 * size.height) / size.width)
    }))
    expect(pages.map((p) => p.cssHeight)).toEqual([400, 225, 400, 225])
    const reports = await h.show(pages)
    for (const report of reports) expect(report.state).toBe('rendered')

    for (let slot = 0; slot < 4; slot++) {
      const diff = await h.compareCanvas(slot, pngBase64(slot + 1), 32)
      expect(diff.width, `page ${slot + 1} width`).toBe(diff.refWidth)
      expect(diff.height, `page ${slot + 1} height`).toBe(diff.refHeight)
      expect(diff.differingShare, `page ${slot + 1} differing share`).toBeLessThanOrEqual(0.01)
    }
  })

  test('F002_AC5_pageSizesFast', SERIAL, async () => {
    await openOk(h, book('javabook.pdf'))
    const { sizes, ms } = await h.pageSizes()
    expect(sizes).toHaveLength(1313)
    expect(ms).toBeLessThan(2000)
    expect(sizes[3].width).toBeGreaterThan(529.5)
    expect(Math.round(sizes[3].width)).toBe(530)
    expect(Math.round(sizes[3].height)).toBe(657)
    expect(Math.round(sizes[4].width)).toBe(531)
    expect(Math.round(sizes[4].height)).toBe(657)
  })
})

test.describe('render pages at device scale factor 1.5', () => {
  let launched: LaunchedApp
  let h: Harness

  test.beforeAll(async () => {
    launched = await launchApp({ args: ['--force-device-scale-factor=1.5'] })
    await openHarness(launched.window)
    h = harness(launched.window)
  })
  test.afterAll(async () => {
    await launched.close()
  })

  test('F002_AC2_hiDpiCanvasSize', async () => {
    expect(await h.devicePixelRatio()).toBe(1.5)
    await openOk(h, book('java precisely.pdf'))
    const [report] = await h.show([{ pageNumber: 1, cssWidth: 600, cssHeight: 800 }])
    expect(report.state).toBe('rendered')
    expect(report.canvas).toMatchObject({
      pixelWidth: 900,
      pixelHeight: 1200,
      cssWidth: 600,
      cssHeight: 800
    })
  })
})

test.describe('render pages when the device pixel ratio changes', () => {
  let launched: LaunchedApp
  let h: Harness

  test.beforeAll(async () => {
    launched = await launchApp({ args: ['--force-device-scale-factor=1'] })
    await openHarness(launched.window)
    h = harness(launched.window)
  })
  test.afterAll(async () => {
    await launched.close()
  })

  test('F002_AC2_dprChangeRerenders', async () => {
    await openOk(h, book('java precisely.pdf'))
    const [before] = await h.show([{ pageNumber: 1, cssWidth: 600, cssHeight: 800 }])
    expect(before.canvas).toMatchObject({ pixelWidth: 600, pixelHeight: 800 })

    // Moving the window to another monitor changes the pixel ratio; emulate it (plan R7).
    const session = await launched.app.context().newCDPSession(launched.window)
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: 0,
      height: 0,
      deviceScaleFactor: 2,
      mobile: false
    })

    await expect
      .poll(async () => (await h.slots())[0]?.canvas?.pixelWidth, { timeout: 15_000 })
      .toBe(1200)
    const [after] = await h.slots()
    expect(after.canvas).toMatchObject({
      pixelWidth: 1200,
      pixelHeight: 1600,
      cssWidth: 600,
      cssHeight: 800
    })
    expect(after.renders).toBe(2)
  })
})
