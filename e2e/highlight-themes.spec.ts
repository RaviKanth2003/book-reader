import { expect, test } from '@playwright/test'
import { expectNoPageErrors } from './helpers/book-spread'
import { generated } from './helpers/fixtures'
import { requests } from './helpers/launch'
import { waitShownRendered } from './helpers/render-window'
import {
  dragAcross,
  drawnUnion,
  getHighlightSelection,
  highlightButton,
  highlightSession,
  openBookAt,
  pageRect,
  screenshotRegion,
  textLayerCount,
  waitTextBoxes,
  waitTextLayers
} from './helpers/text-highlighter'
import {
  THEME_NAMES,
  chooseTheme,
  contrastRatio,
  expectThemeApplied,
  percentile,
  pixelLuminances,
  tokenValue,
  type ThemeName
} from './helpers/themes'

const HEADING = 'Page 1'

test.describe('highlight themes', () => {
  const session = highlightSession()
  test.afterEach(() => session.cleanup())

  /** The mean relative luminance of every pixel of the PNG. */
  const meanOf = (values: Float64Array): number => values.reduce((sum, v) => sum + v, 0) / values.length

  test('F008_AC5_visibleAndReadableInEveryTheme', async () => {
    test.setTimeout(180_000)
    const launched = await session.launch()
    const { window, app } = launched
    await openBookAt(launched, generated('one-page.pdf'))
    await waitTextLayers(window, [1])
    expect(await textLayerCount(window, 1)).toBeGreaterThan(0)

    // Highlight the heading "Page 1" once; then look at it in each theme.
    const boxes = await waitTextBoxes(window, 1, HEADING)
    await dragAcross(window, 1, boxes)
    await expect.poll(async () => (await getHighlightSelection(window)).selection).toBe('text')
    await highlightButton(window).click()
    const drawn = await drawnUnion(window, 1)
    expect(drawn.width).toBeGreaterThan(10)

    for (const name of THEME_NAMES as readonly ThemeName[]) {
      await chooseTheme(window, name)
      await expectThemeApplied(window, name)
      await waitShownRendered(window, 1)
      // The theme fade and the highlight's 150 ms fade-in are over.
      await window.waitForTimeout(700)
      await window.mouse.move(2, 2)

      const rect = await pageRect(window, 1)
      const box = { x: rect.x + drawn.x, y: rect.y + drawn.y, width: drawn.width, height: drawn.height }
      // A same-size box of bare page beside it (to the right of the heading, on the same row).
      const bare = { ...box, x: box.x + box.width + 30 }
      const highlighted = await pixelLuminances(await screenshotRegion(window, box))
      const plain = await pixelLuminances(await screenshotRegion(window, bare))

      // Visible: the mean luminance differs by at least 0.05 from the bare page.
      const difference = Math.abs(meanOf(highlighted) - meanOf(plain))
      expect(difference, `${name}: mean luminance of the highlight vs bare page`).toBeGreaterThanOrEqual(0.05)

      // Readable: the heading's colour (darkest pixel; the lightest in Dark) against the median pixel.
      const sorted = Float64Array.from(highlighted).sort()
      const text = name === 'Dark' ? sorted[sorted.length - 1] : sorted[0]
      const background = percentile(highlighted, 50)
      expect(contrastRatio(text, background), `${name}: heading contrast on the highlight`).toBeGreaterThanOrEqual(4.5)

      // The layer's styles are the theme's tokens.
      const styles = (await window.evaluate(`(() => {
        const layer = document.querySelector('[data-testid="highlight-layer"][data-page="1"]')
        const rect = layer && layer.querySelector('[data-testid="highlight-rect"]')
        const root = getComputedStyle(document.documentElement)
        return {
          layerFound: Boolean(layer),
          rectFound: Boolean(rect),
          blend: layer ? getComputedStyle(layer).mixBlendMode : null,
          opacity: layer ? getComputedStyle(layer).opacity : null,
          background: rect ? getComputedStyle(rect).backgroundColor : null,
          tokenBlend: root.getPropertyValue('--highlight-blend').trim(),
          tokenOpacity: root.getPropertyValue('--highlight-opacity').trim()
        }
      })()`)) as {
        layerFound: boolean
        rectFound: boolean
        blend: string | null
        opacity: string | null
        background: string | null
        tokenBlend: string
        tokenOpacity: string
      }
      expect(styles.layerFound, `${name}: the highlight layer of page 1`).toBe(true)
      expect(styles.rectFound, `${name}: a highlight rect`).toBe(true)
      expect(styles.tokenBlend, `${name}: --highlight-blend is defined`).not.toBe('')
      expect(styles.blend).toBe(styles.tokenBlend)
      expect(Number(styles.opacity)).toBeCloseTo(Number(styles.tokenOpacity), 5)
      expect(styles.background).toBe(await tokenValue(window, 'backgroundColor', '--highlight-sunny'))
    }

    expect((await requests(app)).blocked).toEqual([])
    await expectNoPageErrors(launched)
  })
})
