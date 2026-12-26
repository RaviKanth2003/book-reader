import { expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { book, generated } from './helpers/fixtures'
import { launchApp, logLines, logText, makeUserDataDir, storageFolder, type LaunchedApp } from './helpers/launch'
import { blur } from './helpers/navigation'
import { getOpenBook, openPath, setCurrentPage } from './helpers/open-book'
import { canvasLog, watchCanvasLog } from './helpers/render-window'
import { expectBlocked, getSaved, writeStorageFile } from './helpers/saved'
import { closeSettings, openSettingsWithKey, settingsRadio } from './helpers/settings'
import {
  THEME_NAMES,
  canvasFilter,
  chooseTheme,
  computed,
  contrastRatio,
  expectThemeApplied,
  expectThemeChosen,
  htmlTheme,
  pageBox,
  pageLuminance,
  percentile,
  pixelLuminances,
  readingArea,
  shownNumbers,
  tabToTheme,
  themeValue,
  tokenValue,
  waitNewSpreadRendered
} from './helpers/themes'
import { RAIL } from './helpers/view-menu'

const DEEPWORK = 'DeepWork.pdf'
const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const OUT = join('test-results', 'f005')

test.describe('themes', () => {
  const launches: LaunchedApp[] = []
  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    // F-020: the default is 'auto'; these tests don't test OCR, so it stays off
    const launched = await launchApp({ ocr: 'off', ...options })
    launches.push(launched)
    return launched
  }
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close()
    launches.length = 0
  })

  /** The kind F-024 gives page `n` of the open book (through the test hook). */
  const pageKind = (window: LaunchedApp['window'], n: number): Promise<string> =>
    window.evaluate(
      (page) =>
        (
          globalThis as unknown as {
            __bookReaderTest: { getPageKind(n: number): Promise<string> }
          }
        ).__bookReaderTest.getPageKind(page),
      n
    )

  test('F005_AC1_themeControlNoBook', async () => {
    const { window, app } = await launch()
    // The group holds exactly the three named choices (spec UI): with no book, Settings' Theme radios.
    // (Merged here from F005_AC1_themeNamesAreTheThreeButtons, e2e pruning 2026-11-27: same launch.)
    await openSettingsWithKey(window)
    const group = window.getByRole('group', { name: 'Theme', exact: true })
    await expect(group).toHaveCount(1)
    await expect(group.getByRole('radio')).toHaveCount(3)
    for (const name of THEME_NAMES) {
      await expect(settingsRadio(window, 'Theme', name)).toHaveCount(1)
    }
    await closeSettings(window)
    // Mouse: Sepia, Dark, Light in turn.
    for (const name of ['Sepia', 'Dark', 'Light'] as const) {
      await chooseTheme(window, name)
      await expectThemeApplied(window, name)
      if (name === 'Sepia') {
        await expect
          .poll(() => computed(window, RAIL, 'backgroundColor'))
          .toBe('rgb(243, 234, 211)')
      }
    }
    // Keyboard: with no book the theme is Settings' radio group: Tab to the checked one, arrows choose.
    await openSettingsWithKey(window)
    const light = settingsRadio(window, 'Theme', 'Light')
    for (let i = 0; i < 15 && (await light.and(window.locator(':focus')).count()) === 0; i++) {
      await window.keyboard.press('Tab')
    }
    await expect(light).toBeFocused()
    await expect(light).toBeChecked()
    for (const [key, name] of [
      ['ArrowRight', 'Sepia'],
      ['ArrowRight', 'Dark'],
      ['ArrowLeft', 'Sepia'],
      ['ArrowLeft', 'Light']
    ] as const) {
      await window.keyboard.press(key)
      await expectThemeApplied(window, name)
      await expect(settingsRadio(window, 'Theme', name)).toBeChecked()
    }
    await expectBlocked(app, 0)
  })

  test('F005_AC1_themeControlWithBookOpen', async () => {
    const { window, app } = await launch()
    expect(await openPath(window, book(BUDDHA))).toBe('opened')
    await setCurrentPage(window, 3)
    await waitNewSpreadRendered(window, null)
    const pageBefore = (await getOpenBook(window))?.currentPage
    expect(pageBefore).toBe(3)

    for (const name of ['Sepia', 'Dark', 'Light'] as const) {
      await chooseTheme(window, name)
      await expectThemeApplied(window, name)
    }
    // Space and Enter on a focused theme button select the theme and do not turn the page.
    await tabToTheme(window, 'Sepia')
    await window.keyboard.press('Space')
    await expectThemeApplied(window, 'Sepia')
    expect((await getOpenBook(window))?.currentPage).toBe(3)
    await tabToTheme(window, 'Dark')
    await window.keyboard.press('Space')
    await expectThemeApplied(window, 'Dark')
    expect((await getOpenBook(window))?.currentPage).toBe(3)
    await tabToTheme(window, 'Light')
    await window.keyboard.press('Enter')
    await expectThemeApplied(window, 'Light')
    expect((await getOpenBook(window))?.currentPage).toBe(3)
    await expectBlocked(app, 0)
  })

  test('F005_AC2_sepiaSurvivesRestart', async () => {
    const first = await launch()
    await chooseTheme(first.window, 'Sepia')
    await expectThemeApplied(first.window, 'Sepia')
    await expect
      .poll(async () => {
        try {
          const text = await readFile(join(storageFolder(first.userDataDir), 'settings.json'), 'utf8')
          return (JSON.parse(text) as { theme?: unknown }).theme
        } catch {
          return null
        }
      })
      .toBe('sepia')
    await first.close({ keepUserData: true })

    const second = await launch({ userDataDir: first.userDataDir })
    // The window's own background (from creation, no Light frame): Sepia's --bg.
    const background = await second.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.getBackgroundColor()
    )
    expect(background?.toLowerCase()).toBe('#d8cdb4')
    expect(await htmlTheme(second.window)).toBe('sepia')
    await expectThemeChosen(second.window, 'Sepia')
    await expectThemeApplied(second.window, 'Sepia')
    await expectBlocked(second.app, 0)
  })

  test('F005_AC2_invalidThemeFallsBackToLight', async () => {
    const userDataDir = await makeUserDataDir()
    await writeStorageFile(
      userDataDir,
      'settings.json',
      JSON.stringify({ schemaVersion: 1, theme: 'purple', testA: 'kept' })
    )
    const launched = await launch({ userDataDir })
    expect(await htmlTheme(launched.window)).toBe('light')
    await expectThemeApplied(launched.window, 'Light')
    const background = await launched.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.getBackgroundColor()
    )
    expect(background?.toLowerCase()).toBe('#d5d7d3')
    const saved = await getSaved(launched.window, 'settings')
    expect(saved.data['testA']).toBe('kept')
    expect(saved.data['theme']).toBe('light')
    // The log names the field, never the bad value.
    await expect.poll(async () => (await logLines(launched, 'theme')).length).toBeGreaterThan(0)
    expect(await logText(launched)).not.toContain('purple')
    await expectBlocked(launched.app, 0)
  })

  test('F005_AC3_darkPagesAndInterface', async () => {
    test.setTimeout(240_000)
    const { window, app } = await launch()
    await window.emulateMedia({ reducedMotion: 'reduce' })
    await chooseTheme(window, 'Dark')
    await expectThemeApplied(window, 'Dark')
    expect(await tokenValue(window, 'backgroundColor', '--reading-bg')).not.toBe('rgba(0, 0, 0, 0)')
    expect(await openPath(window, book(DEEPWORK))).toBe('opened')
    await blur(window)

    const textFilter = await tokenValue(window, 'filter', '--page-filter')
    const scannedFilter = await tokenValue(window, 'filter', '--page-filter-scanned')
    expect(textFilter, 'Dark text-page filter').not.toBe('none')
    const records: Array<{ spread: number; page: number; kind: string; luminance: number }> = []
    await mkdir(OUT, { recursive: true })
    try {
      let previous: number[] | null = null
      for (let spread = 1; spread <= 10; spread++) {
        if (spread > 1) await window.keyboard.press('ArrowRight')
        const shown: number[] = await waitNewSpreadRendered(window, previous)
        previous = shown
        // The interface follows Dark's tokens on every spread.
        expect(await computed(window, RAIL, 'backgroundColor'), `rail, spread ${spread}`).toBe(
          await tokenValue(window, 'backgroundColor', '--surface')
        )
        await expect(readingArea(window)).toHaveCSS(
          'background-color',
          await tokenValue(window, 'backgroundColor', '--reading-bg')
        )
        for (const n of shown) {
          const kind = await pageKind(window, n)
          const luminance = await pageLuminance(await pageBox(window, n).screenshot())
          records.push({ spread, page: n, kind, luminance })
          const filter = await canvasFilter(window, n)
          if (kind === 'text') {
            expect(luminance, `spread ${spread}, text page ${n}: mean luminance`).toBeLessThanOrEqual(0.25)
            expect(filter, `spread ${spread}, text page ${n}: filter`).toBe(textFilter)
          } else {
            // Scanned pages (F-052: inverted like text pages): the scanned-page token; luminance recorded only.
            expect(filter, `spread ${spread}, scanned page ${n}: filter`).toBe(scannedFilter)
          }
        }
      }
    } finally {
      await writeFile(join(OUT, 'ac3.json'), JSON.stringify(records, null, 2), 'utf8')
    }
    expect(records.length).toBeGreaterThan(0)
    await expectBlocked(app, 0)
  })

  test('F005_AC3_darkTextContrast', async () => {
    const { window, app } = await launch()
    await window.emulateMedia({ reducedMotion: 'reduce' })
    await chooseTheme(window, 'Dark')
    await expectThemeApplied(window, 'Dark')
    expect(await openPath(window, generated('one-page.pdf'))).toBe('opened')
    await waitNewSpreadRendered(window, null)
    const values = await pixelLuminances(await pageBox(window, 1).screenshot())
    const background = percentile(values, 50)
    const text = percentile(values, 99.9)
    expect(text, 'text is lighter than the page background in Dark').toBeGreaterThan(background)
    expect(contrastRatio(text, background)).toBeGreaterThanOrEqual(4.5)
    await expectBlocked(app, 0)
  })

  test('F005_AC4_textPageFilterPerTheme', async () => {
    const { window, app } = await launch()
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await waitNewSpreadRendered(window, null)
    await watchCanvasLog(window)
    const mark = (await canvasLog(window)).length

    const seen = new Map<string, string>()
    for (const name of ['Sepia', 'Dark', 'Light'] as const) {
      await chooseTheme(window, name)
      await expectThemeApplied(window, name)
      const token = await tokenValue(window, 'filter', '--page-filter')
      seen.set(name, token)
      for (const n of await shownNumbers(window)) {
        await expect.poll(() => canvasFilter(window, n), { message: `${name}: page ${n} filter` }).toBe(token)
      }
    }
    expect(seen.get('Light')).toBe('none')
    expect(seen.get('Sepia')).not.toBe('none')
    expect(seen.get('Dark')).not.toBe('none')
    expect(seen.get('Dark')).not.toBe(seen.get('Sepia'))
    // Only the filter changed: no page was loaded or drawn again.
    await window.waitForTimeout(400)
    const later = await canvasLog(window, mark)
    expect(later.filter((e) => e.state === 'started' || e.state === 'loading')).toEqual([])
    await expectBlocked(app, 0)
  })

  test('F005_AC4_placeholdersUseThemeTokens', async () => {
    test.setTimeout(120_000)
    const { window, app } = await launch()
    await mkdir(OUT, { recursive: true })
    // Installed before any book opens: records the loading placeholder's background when it appears.
    await window.evaluate(`(() => {
      window.__placeholders = []
      const record = (node) => {
        if (!(node instanceof Element)) return
        const found = node.matches('[data-testid="page-placeholder"]')
          ? [node]
          : Array.from(node.querySelectorAll('[data-testid="page-placeholder"]'))
        for (const el of found) window.__placeholders.push(getComputedStyle(el).backgroundColor)
      }
      new MutationObserver((records) => {
        for (const r of records) r.addedNodes.forEach(record)
      }).observe(document.body, { childList: true, subtree: true })
    })()`)

    for (const name of ['Sepia', 'Dark', 'Light'] as const) {
      await chooseTheme(window, name)
      await expectThemeApplied(window, name)
      const raised = await tokenValue(window, 'backgroundColor', '--surface-raised')
      const surface = await tokenValue(window, 'backgroundColor', '--surface')
      const danger = await tokenValue(window, 'color', '--danger')

      // A book that is not the next one, so opening two-pages.pdf below loads it fresh.
      expect(await openPath(window, generated('one-page.pdf'))).toBe('opened')
      await waitNewSpreadRendered(window, null)
      await window.evaluate(`window.__placeholders.length = 0`)
      expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
      await waitNewSpreadRendered(window, null)
      const loading = (await window.evaluate(`window.__placeholders`)) as string[]
      expect(loading.length, `${name}: a loading placeholder was seen`).toBeGreaterThan(0)
      for (const background of loading) {
        expect(background, `${name}: loading placeholder background`).toBe(raised)
      }

      expect(await openPath(window, generated('broken-page.pdf'))).toBe('opened')
      await setCurrentPage(window, 7)
      await expect(window.getByTestId('page-error')).toBeVisible()
      await expect
        .poll(() => computed(window, '[data-testid="page-error"]', 'backgroundColor'), {
          message: `${name}: error placeholder background`
        })
        .toBe(surface)
      await expect
        .poll(() => computed(window, '[data-testid="page-error"] svg', 'color'), {
          message: `${name}: error icon color`
        })
        .toBe(danger)
      await window.screenshot({ path: join(OUT, `placeholders-${themeValue(name)}.png`) })
    }
    await expectBlocked(app, 0)
  })

  test('F005_AC5_mixedScannedFilters', async () => {
    const { window, app } = await launch()
    await window.emulateMedia({ reducedMotion: 'reduce' })
    await chooseTheme(window, 'Dark')
    await expectThemeApplied(window, 'Dark')
    expect(await openPath(window, generated('mixed-scanned.pdf'))).toBe('opened')
    await setCurrentPage(window, 2)
    const shown = await waitNewSpreadRendered(window, null)
    expect(shown).toEqual([2, 3])

    const textFilter = await tokenValue(window, 'filter', '--page-filter')
    const scannedFilter = await tokenValue(window, 'filter', '--page-filter-scanned')
    expect(scannedFilter, 'the two tokens are equal in Dark').toBe(textFilter)
    await expect(pageBox(window, 2)).toHaveAttribute('data-page-kind', 'text')
    await expect(pageBox(window, 3)).toHaveAttribute('data-page-kind', 'scanned')
    expect(await canvasFilter(window, 2)).toBe(textFilter)
    expect(await canvasFilter(window, 3)).toBe(scannedFilter)
    await expectBlocked(app, 0)
  })

  test('F005_AC5_scannedFirstPaintFilter', async () => {
    test.setTimeout(120_000)
    const { window, app } = await launch()
    await window.emulateMedia({ reducedMotion: 'reduce' })
    await chooseTheme(window, 'Dark')
    await expectThemeApplied(window, 'Dark')
    const scannedFilter = await tokenValue(window, 'filter', '--page-filter-scanned')
    expect(scannedFilter, 'Dark scanned-page filter').not.toBe('none')

    // Before opening: on every mutation, record each painted canvas's visibility and filter.
    await window.evaluate(`(() => {
      window.__paint = []
      const read = () => {
        document.querySelectorAll('[data-testid="book-view"] [data-testid="page-canvas"] canvas').forEach((c) => {
          const wrapper = c.closest('[data-testid="page-canvas"]')
          const style = getComputedStyle(c)
          window.__paint.push({
            page: Number(wrapper.getAttribute('data-page-number')),
            state: wrapper.getAttribute('data-state'),
            display: style.display,
            visibility: style.visibility,
            filter: style.filter
          })
        })
      }
      new MutationObserver(read).observe(document.body, { subtree: true, childList: true, attributes: true })
    })()`)

    expect(await openPath(window, generated('scanned.pdf'))).toBe('opened')
    await blur(window)
    let previous = await waitNewSpreadRendered(window, null)
    while (!previous.includes(6)) {
      await window.keyboard.press('ArrowRight')
      previous = await waitNewSpreadRendered(window, previous)
    }
    for (let n = 1; n <= 6; n++) expect(await pageKind(window, n), `page ${n} kind`).toBe('scanned')

    const records = (await window.evaluate(`window.__paint`)) as Array<{
      page: number
      state: string
      display: string
      visibility: string
      filter: string
    }>
    // A canvas that is not displayed (display: none) can't paint a frame; every other canvas
    // that is visible must already carry the scanned-page filter.
    const painted = records.filter((r) => r.visibility === 'visible' && r.display !== 'none')
    const wrong = painted.filter((r) => r.filter !== scannedFilter)
    expect(wrong.slice(0, 3), `${wrong.length} of ${painted.length} visible records have another filter`).toEqual([])
    const pages = new Set(painted.filter((r) => r.state === 'rendered').map((r) => r.page))
    expect([...pages].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6])
    await expectBlocked(app, 0)
  })
})
