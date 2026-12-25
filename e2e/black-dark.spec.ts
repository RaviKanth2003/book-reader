// F-052: Dark is completely black, in both looks. e2e code has no DOM types: page-side code is a string.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { expect, test, type Page } from '@playwright/test'
import { expectNoPageErrors, type Box } from './helpers/book-spread'
import { SHORTCUT as CONTENTS_SHORTCUT, contentsPanel, openContents } from './helpers/contents-panel'
import { canvasFilters } from './helpers/detail'
import { generated } from './helpers/fixtures'
import { writeHighlightsFile, sampleHighlight } from './helpers/highlights-file'
import { addNoteButton, COLORS, noteEditor, selectHighlight } from './helpers/highlight-notes'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import { addFolderFromEmpty, bookCards, libraryScope } from './helpers/library'
import { linkPoint, openPeek } from './helpers/link-peek'
import { openLinksBook, stubOpenExternal } from './helpers/links'
import { CLASSIC, JAPANESE, rootTokens, type ThemeKey } from './helpers/look'
import { popupOf } from './helpers/meaning'
import { blur, goToInput } from './helpers/navigation'
import { openPath, setCurrentPage } from './helpers/open-book'
import { currentMarkPage, openSearch, searchBox, searchMarkBoxes, typeQuery, waitSearchDone } from './helpers/search'
import { writeSettingsFile } from './helpers/settings'
import {
  deleteButton,
  dragAcross,
  highlightBoxes,
  highlightButton,
  highlightTextSpec,
  highlightText,
  openBookAt,
  pageRect,
  screenshotRegion,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'
import {
  canvasFilter,
  chooseTheme,
  computed,
  contrastRatio,
  expectThemeApplied,
  pageBox,
  pageLuminance,
  percentile,
  pixelLuminances,
  readingArea,
  relativeLuminance,
  tokenValue,
  waitNewSpreadRendered
} from './helpers/themes'
import { zoomToPercent } from './helpers/zoom'

type Look = 'classic' | 'japanese'
const LOOKS: readonly Look[] = ['classic', 'japanese']
const BLACK = 'rgb(0, 0, 0)'
const HIGHLIGHT_TEXT_PDF = 'highlight-text.pdf'

// ---- launching -----------------------------------------------------------------------------

const launches: LaunchedApp[] = []
const library = libraryScope()

/** A launch with settings.json written first: `theme` (Dark unless given) and `look`, OCR off. */
async function launch(look: Look = 'classic', theme: ThemeKey = 'dark', userDataDir?: string): Promise<LaunchedApp> {
  const dir = userDataDir ?? (await makeUserDataDir())
  await writeSettingsFile(dir, { schemaVersion: 1, theme, look, ocr: 'off' })
  const launched = await launchApp({ userDataDir: dir })
  launches.push(launched)
  return launched
}

test.afterEach(async () => {
  for (const launched of launches.reverse()) await launched.close()
  launches.length = 0
  await library.cleanup()
})

// ---- page-side reads -------------------------------------------------------------------------

/** The pixels of a window region: [r, g, b] each. */
async function pixels(window: Page, region: Box): Promise<Array<[number, number, number]>> {
  return decode(await screenshotRegion(window, region))
}
async function decode(png: Buffer): Promise<Array<[number, number, number]>> {
  const image = await loadImage(png)
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  const { data } = context.getImageData(0, 0, image.width, image.height)
  const out: Array<[number, number, number]> = []
  for (let i = 0; i < data.length; i += 4) out.push([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0])
  return out
}

const channelMax = (values: Array<[number, number, number]>): number =>
  values.reduce((max, [r, g, b]) => Math.max(max, r, g, b), 0)

const rgbOf = (value: string): [number, number, number] => {
  const [r, g, b] = value.match(/\d+(\.\d+)?/g)!.map(Number)
  return [r!, g!, b!]
}

interface Surface {
  background: string
  borders: Array<{ width: string; style: string; color: string }>
  shadow: string
}

/** Background, the four borders (top, right, bottom, left) and box-shadow of the element the script returns. */
function surfaceOf(window: Page, find: string): Promise<Surface | null> {
  return window.evaluate(`(() => {
    const el = (() => { ${find} })()
    if (!el) return null
    const cs = getComputedStyle(el)
    return {
      background: cs.backgroundColor,
      borders: ['Top', 'Right', 'Bottom', 'Left'].map((side) => ({
        width: cs['border' + side + 'Width'], style: cs['border' + side + 'Style'], color: cs['border' + side + 'Color']
      })),
      shadow: cs.boxShadow
    }
  })()`) as Promise<Surface | null>
}

const bySelector = (selector: string): string => `return document.querySelector(${JSON.stringify(selector)})`

/** A 1px `--border` line: a border on all four sides, or an outer box-shadow ring. */
const hasEdge = (surface: Surface, border: string): boolean =>
  surface.borders.every((b) => b.width === '1px' && b.style === 'solid' && b.color === border) ||
  surface.shadow.split(/,(?![^(]*\))/).some((part) => part.trim() === `${border} 0px 0px 0px 1px`)

/** Switches the look in the page (a CSS switch only), so an open floating thing can be read in both. */
async function setLookAttribute(window: Page, look: Look): Promise<void> {
  await window.evaluate(`document.documentElement.setAttribute('data-look', ${JSON.stringify(look)})`)
}

/** In both looks: the element has `token`'s background and a 1px `--border` line or ring. */
async function expectFloating(window: Page, what: string, find: string, token = '--surface-raised'): Promise<void> {
  for (const look of LOOKS) {
    await setLookAttribute(window, look)
    const background = await tokenValue(window, 'backgroundColor', token)
    const border = await tokenValue(window, 'color', '--border')
    if (token === '--surface') expect(background, `${look}: --surface is black`).toBe(BLACK)
    else expect(background, `${look}: --surface-raised is not black`).not.toBe(BLACK)
    await expect
      .poll(async () => (await surfaceOf(window, find))?.background, { message: `${look}: background of ${what}` })
      .toBe(background)
    await expect
      .poll(
        async () => {
          const s = await surfaceOf(window, find)
          return s !== null && hasEdge(s, border) ? 'edge' : JSON.stringify(s)
        },
        { message: `${look}: 1px --border line or ring around ${what}` }
      )
      .toBe('edge')
  }
  await setLookAttribute(window, 'classic')
}

test.describe('black dark theme', () => {
  // Catches: Dark left tinted (in either look), one black token forgotten (toolbar, panel, reading
  // area), or Light / Sepia backgrounds changed by the same edit.
  test('F052_AC1_blackEverywhereBothLooks', async () => {
    test.setTimeout(240_000)
    for (const look of LOOKS) {
      const launched = await launch(look)
      const { window } = launched
      await expectThemeApplied(window, 'Dark')
      const expectBlack = async (what: string, selectors: string[]) => {
        for (const selector of selectors) {
          await expect
            .poll(() => computed(window, selector, 'backgroundColor'), { message: `${look}, ${what}: ${selector}` })
            .toBe(BLACK)
        }
      }
      await expectBlack('no book', ['body', 'main[aria-label="Reading area"]', 'header'])

      expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
      await waitNewSpreadRendered(window, null)
      await openContents(window)
      await expect(contentsPanel(window)).toBeVisible()
      await expectBlack('two-pages.pdf', ['body', 'main[aria-label="Reading area"]', 'header', '[data-testid="contents-panel"]'])
      await expect(readingArea(window)).toHaveCSS('background-color', BLACK)

      // A pixel of the indicator row, left of the pill (the row itself, no control there).
      const point = (await window.evaluate(`(() => {
        const row = document.querySelector('[data-testid="page-indicator"]').parentElement
        const r = row.getBoundingClientRect()
        const x = r.left + 8, y = r.top + r.height / 2
        const hit = document.elementFromPoint(x, y)
        return { x, y, control: Boolean(hit && hit.closest('button, [role="slider"], canvas')) }
      })()`)) as { x: number; y: number; control: boolean }
      expect(point.control, `${look}: the sampled point is outside the row's controls`).toBe(false)
      await window.mouse.move(2, 2)
      await expect
        .poll(async () => (await pixels(window, { x: point.x, y: point.y, width: 1, height: 1 }))[0], {
          message: `${look}: indicator row pixel`
        })
        .toEqual([0, 0, 0])

      for (const [theme, name] of [['light', 'Light'], ['sepia', 'Sepia']] as const) {
        await chooseTheme(window, name)
        await expectThemeApplied(window, name)
        const names = ['--bg', '--surface', '--reading-bg']
        const table = (look === 'japanese' ? JAPANESE : CLASSIC)[theme]
        expect(await rootTokens(window, names), `${look} ${name} is unchanged`).toEqual(
          Object.fromEntries(names.map((n) => [n, table[n]]))
        )
      }
      await expectNoPageErrors(launched)
    }
  })

  // Catches: LOOK_BACKGROUNDS left at the tinted colours (a grey frame before first paint).
  test('F052_AC2_blackBeforeFirstPaint', async () => {
    for (const look of LOOKS) {
      const userDataDir = await makeUserDataDir()
      const first = await launch(look, 'dark', userDataDir)
      await first.close({ keepUserData: true })
      launches.pop()
      const second = await launchApp({ userDataDir })
      launches.push(second)
      const background = await second.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.getBackgroundColor()
      )
      expect(background?.toLowerCase(), `${look}: window background`).toBe('#000000')
    }
  })

  // Catches: the old invert(0.88) (grey paper), invert(1) without the brightness cap (glare), a black
  // shadow instead of the --border ring (page edge lost), a filter missing on the detail canvas.
  test('F052_AC3_textPageBlackPaperAndEdge', async () => {
    test.setTimeout(120_000)
    const launched = await launch()
    const { window } = launched
    await window.emulateMedia({ reducedMotion: 'reduce' })
    await openBookAt(launched, generated('one-page.pdf'))
    await waitNewSpreadRendered(window, null)
    await window.mouse.move(2, 2)
    const filter = await tokenValue(window, 'filter', '--page-filter')
    expect(filter, 'Dark text-page filter').not.toBe('none')
    expect(await canvasFilter(window, 1)).toBe(filter)

    const png = await pageBox(window, 1).screenshot()
    const rect = await pageRect(window, 1)
    const margin = await pixels(window, { x: rect.x + 10, y: rect.y + 10, width: 1, height: 1 })
    expect(channelMax(margin), 'paper in the margin, largest channel').toBeLessThanOrEqual(2)
    expect(channelMax(await decode(png)), 'no page pixel above 224').toBeLessThanOrEqual(224)
    const lum = await pixelLuminances(png)
    expect(contrastRatio(percentile(lum, 99.9), percentile(lum, 50)), 'text against paper').toBeGreaterThanOrEqual(7)

    // The 1px --border ring: in the computed style, and on screen just outside each side.
    const border = await tokenValue(window, 'color', '--border')
    const surface = await surfaceOf(window, bySelector('[data-testid="spread-page"]'))
    expect(surface?.shadow, 'the page box ring').toContain(`${border} 0px 0px 0px 1px`)
    const want = rgbOf(border)
    const midX = Math.round(rect.x + rect.width / 2)
    const midY = Math.round(rect.y + rect.height / 2)
    const sides: Array<[string, Box]> = [
      ['left', { x: Math.floor(rect.x) - 2, y: midY, width: 2, height: 1 }],
      ['right', { x: Math.ceil(rect.x + rect.width), y: midY, width: 2, height: 1 }],
      ['top', { x: midX, y: Math.floor(rect.y) - 2, width: 1, height: 2 }],
      ['bottom', { x: midX, y: Math.ceil(rect.y + rect.height), width: 1, height: 2 }]
    ]
    for (const [side, region] of sides) {
      const found = await pixels(window, region)
      expect(
        found.some((p) => p.every((c, i) => Math.abs(c - want[i]!) <= 3)),
        `${side}: a --border pixel just outside the page, got ${JSON.stringify(found)}`
      ).toBe(true)
    }

    await zoomToPercent(window, 300)
    await expect
      .poll(() => canvasFilters(window, 1), { timeout: 30_000, message: 'both canvases above fit' })
      .toEqual({ backdrop: filter, detail: filter })
    await expectNoPageErrors(launched)
  })

  // Catches: scans still only dimmed (the old brightness/contrast string), a scanned page inverted
  // without the token, a first frame without the filter, or Light / Sepia tokens changed.
  test('F052_AC4_scannedPagesInverted', async () => {
    test.setTimeout(180_000)
    const launched = await launch()
    const { window } = launched
    await window.emulateMedia({ reducedMotion: 'reduce' })
    await expectThemeApplied(window, 'Dark')
    const textFilter = await tokenValue(window, 'filter', '--page-filter')
    const scannedFilter = await tokenValue(window, 'filter', '--page-filter-scanned')
    expect(scannedFilter, 'Dark scanned-page filter equals the text-page filter').toBe(textFilter)

    await window.evaluate(`(() => {
      window.__paint = []
      const read = () => {
        document.querySelectorAll('[data-testid="book-view"] [data-testid="page-canvas"] canvas').forEach((c) => {
          const wrapper = c.closest('[data-testid="page-canvas"]')
          const style = getComputedStyle(c)
          window.__paint.push({ page: Number(wrapper.getAttribute('data-page-number')),
            state: wrapper.getAttribute('data-state'), display: style.display,
            visibility: style.visibility, filter: style.filter })
        })
      }
      new MutationObserver(read).observe(document.body, { subtree: true, childList: true, attributes: true })
    })()`)
    expect(await openPath(window, generated('scanned.pdf'))).toBe('opened')
    await blur(window)
    const seen = new Set<number>()
    let previous: number[] | null = null
    for (let i = 0; i < 6 && !seen.has(6); i++) {
      if (previous !== null) await window.keyboard.press('ArrowRight')
      previous = await waitNewSpreadRendered(window, previous)
      for (const n of previous) {
        seen.add(n)
        const luminance = await pageLuminance(await pageBox(window, n).screenshot())
        expect(luminance, `scanned.pdf page ${n}: mean luminance`).toBeLessThanOrEqual(0.1)
      }
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6])
    const records = (await window.evaluate(`window.__paint`)) as Array<{
      page: number
      state: string
      display: string
      visibility: string
      filter: string
    }>
    const painted = records.filter((r) => r.visibility === 'visible' && r.display !== 'none')
    expect(painted.length).toBeGreaterThan(0)
    const wrong = painted.filter((r) => r.filter !== scannedFilter)
    expect(wrong.slice(0, 3), `${wrong.length} of ${painted.length} visible records have another filter`).toEqual([])

    expect(await openPath(window, generated('mixed-scanned.pdf'))).toBe('opened')
    await setCurrentPage(window, 2)
    await expect.poll(() => canvasFilter(window, 3), { timeout: 30_000, message: 'page 3 filter' }).toBe(scannedFilter)
    await expect(pageBox(window, 3)).toHaveAttribute('data-page-kind', 'scanned')
    await expect(pageBox(window, 3)).toHaveAttribute('data-state', 'rendered')
    await window.mouse.move(2, 2)
    const rect = await pageRect(window, 3)
    const paper = await pixels(window, { x: rect.x + 10, y: rect.y + 10, width: 4, height: 4 })
    expect(channelMax(paper), 'paper of the scanned page 3, largest channel').toBeLessThanOrEqual(16)

    for (const [name, filter] of [['Light', 'none'], ['Sepia', 'sepia(0.35) brightness(0.97)']] as const) {
      await chooseTheme(window, name)
      await expectThemeApplied(window, name)
      for (const token of ['--page-filter', '--page-filter-scanned']) {
        expect(await tokenValue(window, 'filter', token), `${name} ${token}`).toBe(filter)
      }
    }
    await expectNoPageErrors(launched)
  })

  // Catches: a floating thing left with only the invisible black shadow (no --border ring), the
  // Meaning card still tinted, or a panel without its line.
  test('F052_AC5_floatingThingsHaveEdges', async () => {
    test.setTimeout(240_000)
    const folder = await library.folder({ 'a.pdf': generated('one-page.pdf') })
    const launched = await launch()
    const { window, app } = launched
    await stubOpenExternal(app) // no browser can ever open

    await addFolderFromEmpty(app, window, folder.dir)
    await expect(bookCards(window)).toHaveCount(1, { timeout: 20_000 })
    await window.mouse.move(2, 2)
    await expectFloating(window, 'a Library card', bySelector('[data-book-card] > span'))

    // The focus ring a keyboard user sees is --focus-ring, not another token.
    await window.keyboard.press('Tab')
    for (const look of LOOKS) {
      await setLookAttribute(window, look)
      const ring = await tokenValue(window, 'color', '--focus-ring')
      await expect
        .poll(
          () =>
            window.evaluate(`(() => {
              const cs = getComputedStyle(document.activeElement)
              return { style: cs.outlineStyle, color: cs.outlineColor }
            })()`),
          { message: `${look}: the focused control's ring` }
        )
        .toEqual({ style: 'solid', color: ring })
    }
    await setLookAttribute(window, 'classic')

    const spec = await highlightTextSpec()
    await openBookAt(launched, generated(HIGHLIGHT_TEXT_PDF), { page: 2 })
    await waitTextLayers(window, [2, 3])
    const s1 = spec.sentences.S1.lines[0].text
    await dragAcross(window, 2, await waitTextBoxes(window, 2, s1))
    await expect(highlightButton(window)).toBeVisible()
    await expectFloating(
      window,
      'the highlight pill',
      `let el = Array.from(document.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === 'Highlight' || b.textContent.trim() === 'Highlight')
       while (el && getComputedStyle(el).position !== 'absolute') el = el.parentElement
       return el`
    )
    await window.keyboard.press('Escape')
    await window.evaluate(`window.getSelection().removeAllRanges()`)

    await highlightText(window, 2, spec.sentences.S2.lines[0].text)
    const id = (await highlightBoxes(window, 2))[0]!.id
    await selectHighlight(window, 2, id)
    await addNoteButton(window).click()
    await expect(noteEditor(window)).toBeVisible()
    await expectFloating(window, 'the note editor', bySelector('[data-testid="note-editor"]'))
    await window.keyboard.press('Escape')
    await expect(noteEditor(window)).toHaveCount(0)

    await selectHighlight(window, 2, id)
    await deleteButton(window).click()
    await expect(window.getByTestId('toast').first()).toBeVisible()
    await expectFloating(window, 'a toast', bySelector('[data-testid="toast"]'))

    await dragAcross(window, 2, await waitTextBoxes(window, 2, 'quick'))
    await window.keyboard.press('d')
    await expect(popupOf(window)).toBeVisible({ timeout: 15_000 })
    await expectFloating(window, 'the Meaning card', bySelector('[data-testid="meaning-popup"]'), '--surface')
    await window.keyboard.press('Escape')
    await expect(popupOf(window)).toHaveCount(0)
    await window.evaluate(`window.getSelection().removeAllRanges()`)

    await openSearch(window)
    await expectFloating(window, 'the search box', bySelector('[data-testid="search-box"]'))
    await window.keyboard.press('Escape')
    await expect(searchBox(window)).toHaveCount(0)

    await openContents(window)
    await expect(contentsPanel(window)).toBeVisible()
    for (const look of LOOKS) {
      await setLookAttribute(window, look)
      const border = await tokenValue(window, 'color', '--border')
      await expect
        .poll(async () => (await surfaceOf(window, bySelector('[data-testid="contents-panel"]')))?.borders[3], {
          message: `${look}: the panel's line on its reading-area side`
        })
        .toEqual({ width: '1px', style: 'solid', color: border })
    }
    await setLookAttribute(window, 'classic')
    await window.keyboard.press(CONTENTS_SHORTCUT)
    await expect(contentsPanel(window)).toHaveCount(0)

    await blur(window)
    await window.keyboard.press('Control+g')
    await expect(goToInput(window)).toBeVisible()
    await expectFloating(window, 'the go-to dialog', bySelector('[data-testid="go-to-page"]'))
    await window.keyboard.press('Escape')

    await openLinksBook(launched)
    await openPeek(window, await linkPoint(window, 1, 0))
    await expectFloating(window, 'the link peek popup', bySelector('[data-testid="link-peek"]'))
    await expectNoPageErrors(launched)
  })

  // Catches: search or selection strengths left at today's values (band under 2:1), a current match
  // so strong its text is unreadable or so weak it looks like the others, a lost coral outline, two
  // colours that look the same, or Light / Sepia search and selection changed by the Dark rule.
  test('F052_AC6_highlightsSearchSelection', async () => {
    test.setTimeout(240_000)
    const spec = await highlightTextSpec()
    const { S1, S2, S3 } = spec.sentences
    const lines = [S1.lines[0], S2.lines[0], S2.lines[1], S3.lines[0], S3.lines[1]]
    const items = lines.map((line, i) => ({
      ...sampleHighlight(i + 1, line.page),
      rects: [[...line.box]],
      text: line.text,
      color: COLORS[i]
    }))
    const book = generated(HIGHLIGHT_TEXT_PDF)

    /** Luminance of the blank paper in the middle of page `n` (no text there on pages 2 and 3). */
    const paperOf = async (window: Page, n: number): Promise<number> => {
      const rect = await pageRect(window, n)
      const png = await screenshotRegion(window, { x: rect.x + rect.width * 0.2, y: rect.y + rect.height * 0.55, width: 40, height: 20 })
      return percentile(await pixelLuminances(png), 50)
    }
    /** The band's contrast against the paper and its lightest text's contrast against the band. */
    const measure = async (window: Page, n: number, box: Box, what: string): Promise<number> => {
      const rect = await pageRect(window, n)
      const png = await screenshotRegion(window, {
        x: rect.x + box.x + 1,
        y: rect.y + box.y + 1,
        width: box.width - 2,
        height: box.height - 2
      })
      const values = await pixelLuminances(png)
      const band = percentile(values, 50)
      const againstPaper = contrastRatio(band, await paperOf(window, n))
      expect(againstPaper, `${what}: band against the paper`).toBeGreaterThanOrEqual(2)
      expect(contrastRatio(percentile(values, 100), band), `${what}: text against the band`).toBeGreaterThanOrEqual(4.5)
      return againstPaper
    }
    const settle = async (window: Page) => {
      await window.mouse.move(2, 2)
      await window.waitForTimeout(700)
    }

    for (const look of LOOKS) {
      const dir = await makeUserDataDir()
      await writeHighlightsFile(dir, book, items)
      const marked = await launch(look, 'dark', dir)
      await openBookAt(marked, book, { page: 2 })
      await settle(marked.window)
      const colours = new Set<string>()
      for (const n of [2, 3]) {
        await expect
          .poll(async () => (await highlightBoxes(marked.window, n)).length, { timeout: 15_000 })
          .toBe(lines.filter((l) => l.page === n).length)
        for (const drawn of await highlightBoxes(marked.window, n)) {
          await measure(marked.window, n, drawn.rects[0]!, `${look}: highlight ${drawn.id.slice(-2)}`)
        }
        const backgrounds = (await marked.window.evaluate(`Array.from(document.querySelectorAll(
          '[data-testid="highlight-layer"][data-page="${n}"] [data-testid="highlight-rect"]'
        )).map((el) => getComputedStyle(el).backgroundColor)`)) as string[]
        backgrounds.forEach((c) => colours.add(c))
      }
      expect(colours.size, `${look}: five different highlight colours`).toBe(5)

      const plain = await launch(look)
      const { window } = plain
      await openBookAt(plain, book, { page: 2 })
      await waitTextLayers(window, [2])
      await openSearch(window)
      await typeQuery(window, 'two')
      await waitSearchDone(window)
      await currentMarkPage(window)
      await settle(window)
      const marks = (await searchMarkBoxes(window)).filter((m) => m.page === 2)
      const current = marks.find((m) => m.current)
      const other = marks.find((m) => !m.current)
      expect(current, `${look}: a current match`).toBeDefined()
      expect(other, `${look}: another match`).toBeDefined()
      const otherBand = await measure(window, 2, other!, `${look}: other search match`)
      const currentBand = await measure(window, 2, current!, `${look}: current search match`)
      expect(currentBand - otherBand, `${look}: current band above an other match's`).toBeGreaterThanOrEqual(0.15)
      const coral = await tokenValue(window, 'color', '--coral')
      const outline = await window.evaluate(`(() => {
        const cs = getComputedStyle(document.querySelector('[data-testid="search-mark"][data-current="true"]'))
        return { width: cs.outlineWidth, style: cs.outlineStyle, color: cs.outlineColor }
      })()`)
      expect(outline, `${look}: the current match's outline`).toEqual({ width: '2px', style: 'solid', color: coral })
      await window.keyboard.press('Escape')
      await expect(searchBox(window)).toHaveCount(0)

      const boxes = await waitTextBoxes(window, 2, S1.lines[0].text)
      await dragAcross(window, 2, boxes)
      await expect.poll(() => window.evaluate(`String(window.getSelection())`)).toContain('quick brown fox')
      await settle(window)
      await measure(window, 2, boxes[0]!, `${look}: selected sentence`)

      /** The selection's computed fill and the fill of `--accent` at `percent`. */
      const selectionAt = (percent: number) =>
        window.evaluate(`(() => {
          const span = document.querySelector('[data-page="2"] .textLayer span')
          const probe = document.createElement('div')
          probe.style.backgroundColor = 'color-mix(in srgb, var(--accent) ${percent}%, transparent)'
          document.body.appendChild(probe)
          const want = getComputedStyle(probe).backgroundColor
          probe.remove()
          return { got: getComputedStyle(span, '::selection').backgroundColor, want }
        })()`) as Promise<{ got: string; want: string }>
      // Dark's strength is exactly 42 % (45 % still passes both ratios above).
      const dark = await selectionAt(42)
      expect(dark.got, `${look} Dark: the selection strength`).toBe(dark.want)

      // Light and Sepia keep their search fills and their 35% selection.
      for (const [name, hit, strong] of [
        ['Light', '#ff7a5933', '#ff7a5966'],
        ['Sepia', '#e8684a33', '#e8684a66']
      ] as const) {
        await chooseTheme(window, name)
        await expectThemeApplied(window, name)
        expect(await rootTokens(window, ['--search-hit', '--search-hit-current'])).toEqual({
          '--search-hit': hit,
          '--search-hit-current': strong
        })
        const { got, want } = await selectionAt(35)
        expect(got, `${look} ${name}: the selection strength`).toBe(want)
      }
      await expectNoPageErrors(plain)
    }
  })

  // Catches: a placeholder left tinted, without the --border ring, or a canvas shown unfiltered
  // (white) while page 8 loads.
  test('F052_AC7_placeholders', async () => {
    test.setTimeout(120_000)
    const launched = await launch()
    const { window } = launched
    await expectThemeApplied(window, 'Dark')
    const raised = await tokenValue(window, 'backgroundColor', '--surface-raised')
    const border = await tokenValue(window, 'color', '--border')
    const danger = await tokenValue(window, 'color', '--danger')
    const filter = await tokenValue(window, 'filter', '--page-filter')
    expect(filter).not.toBe('none')

    await window.evaluate(`(() => {
      window.__loading = []
      window.__canvases = []
      const read = () => {
        document.querySelectorAll('[data-testid="page-canvas"][data-page-number="8"]').forEach((wrapper) => {
          if (wrapper.getAttribute('data-state') !== 'loading') return
          const placeholder = wrapper.querySelector('[data-testid="page-placeholder"]')
          if (placeholder) window.__loading.push({
            background: getComputedStyle(placeholder).backgroundColor,
            shadow: getComputedStyle(wrapper.closest('[data-page]')).boxShadow
          })
          wrapper.querySelectorAll('canvas').forEach((c) => {
            const s = getComputedStyle(c)
            if (s.visibility === 'visible' && s.display !== 'none') window.__canvases.push(s.filter)
          })
        })
      }
      new MutationObserver(read).observe(document.body, { subtree: true, childList: true, attributes: true })
    })()`)

    expect(await openPath(window, generated('broken-page.pdf'))).toBe('opened')
    await setCurrentPage(window, 8)
    await expect(pageBox(window, 8)).toHaveAttribute('data-state', 'rendered', { timeout: 30_000 })
    const loading = (await window.evaluate(`window.__loading`)) as Array<{ background: string; shadow: string }>
    expect(loading.length, 'a loading placeholder of page 8 was seen').toBeGreaterThan(0)
    for (const record of loading) {
      expect(record.background, 'page 8 loading: background').toBe(raised)
      expect(record.shadow, 'page 8 loading: the page box ring').toContain(`${border} 0px 0px 0px 1px`)
    }
    const canvases = (await window.evaluate(`window.__canvases`)) as string[]
    expect(canvases.filter((f) => f !== filter), 'visible canvases of page 8 carry the filter').toEqual([])

    await setCurrentPage(window, 7)
    const error = window.getByTestId('page-error')
    await expect(error).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(() => computed(window, '[data-testid="page-error"]', 'backgroundColor'), { message: 'error background' })
      .toBe(BLACK)
    await expect.poll(() => computed(window, '[data-testid="page-error"] svg', 'color')).toBe(danger)
    // The sentence is --text (a red sentence would pass the 4.5:1 below).
    const text = await tokenValue(window, 'color', '--text')
    await expect.poll(() => computed(window, '[data-testid="page-error"] p', 'color'), { message: 'sentence' }).toBe(text)
    for (const selector of ['[data-testid="page-error"] svg', '[data-testid="page-error"] p']) {
      const [r, g, b] = rgbOf((await computed(window, selector, 'color'))!)
      expect(contrastRatio(relativeLuminance(r, g, b), 0), `${selector} against black`).toBeGreaterThanOrEqual(4.5)
    }
    const box = await surfaceOf(
      window,
      `return document.querySelector('[data-testid="page-error"]').closest('[data-page]')`
    )
    expect(box?.shadow, 'error: the page box ring').toContain(`${border} 0px 0px 0px 1px`)
  })
})
