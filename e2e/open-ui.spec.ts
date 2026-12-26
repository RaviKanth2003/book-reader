import { expect, test } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { cancelDrag, dragFiles } from './helpers/drop'
import { book, generated } from './helpers/fixtures'
import { stubOpenDialog } from './helpers/dialog'
import { launchApp, type LaunchedApp } from './helpers/launch'
import { openPath, pushStorageNotice, setReadDelay } from './helpers/open-book'

const BUDDHA = 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
const JAVA = 'java precisely.pdf'
const HEADING = 'Your shelf is empty.'
const THEMES = ['light', 'sepia', 'dark']

/** The computed color of the first element matching `selector`, and of `var(--token)`. */
async function colors(launched: LaunchedApp, selector: string, token: string) {
  return launched.window.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    const probe = document.createElement('span')
    probe.style.color = 'var(${token})'
    document.body.appendChild(probe)
    const expected = getComputedStyle(probe).color
    probe.remove()
    return { actual: el ? getComputedStyle(el).color : 'no element', expected }
  })()`) as Promise<{ actual: string; expected: string }>
}

test.describe('open book UI', () => {
  test('F001_ui_statesInThemes', async () => {
    test.setTimeout(180_000)
    const outDir = join('test-results', 'f001-ui')
    await mkdir(outDir, { recursive: true })

    for (const theme of THEMES) {
      // A fresh app per theme, so the empty state comes first every time.
      const launched = await launchApp()
      const { app, window } = launched
      try {
        await window.evaluate(
          `document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`
        )
        const shot = (state: string) =>
          window.screenshot({ path: join(outDir, `${theme}-${state}.png`) })

        // Empty state.
        await expect(window.getByRole('button', { name: 'Open a file', exact: true })).toBeVisible()
        await expect(window.getByText('or drop a PDF here')).toBeVisible()
        await shot('empty')

        // Dragging a file over the window.
        await dragFiles(launched, [book(BUDDHA)])
        await expect(window.getByTestId('drop-zone')).toBeVisible()
        await window.waitForTimeout(250) // the fade-in
        await shot('drop-zone')
        await cancelDrag(launched)
        await expect(window.getByTestId('drop-zone')).toBeHidden()

        // Loading.
        await setReadDelay(app, 2500)
        const opening = openPath(window, book(BUDDHA))
        opening.catch(() => undefined)
        const indicator = window.getByTestId('loading-indicator')
        await expect(indicator).toBeVisible({ timeout: 2000 })
        await shot('loading')
        expect(await opening).toBe('opened')
        await setReadDelay(app, 0)

        // A book open (page 1 view).
        await expect(
          window.locator('[data-testid="spread-page"] [data-testid="page-canvas"][data-state="rendered"]')
        ).toHaveCount(1)
        await shot('book')

        // An error toast, with its icon in the theme's --danger.
        expect(await openPath(window, generated('not-a-pdf.pdf'))).toBe('failed')
        const errorToast = window.locator('[data-testid="toast"][data-tone="error"]')
        await expect(errorToast).toHaveCount(1)
        const danger = await colors(
          launched,
          '[data-testid="toast"][data-tone="error"] svg',
          '--danger'
        )
        expect(danger.expected, `${theme}: --danger is defined`).not.toBe('')
        expect(danger.actual, `${theme}: error icon color`).toBe(danger.expected)

        // A storage toast, with its icon in the theme's --warning.
        await pushStorageNotice(app, {
          kind: 'recovered',
          file: 'settings.json',
          message: 'Your settings file was damaged. A backup was restored.'
        })
        const storageToast = window.locator('[data-testid="toast"][data-tone="storage"]')
        await expect(storageToast).toHaveCount(1)
        const warning = await colors(
          launched,
          '[data-testid="toast"][data-tone="storage"] svg',
          '--warning'
        )
        expect(warning.expected, `${theme}: --warning is defined`).not.toBe('')
        expect(warning.actual, `${theme}: storage icon color`).toBe(warning.expected)
        await shot('toasts')
      } finally {
        await launched.close()
      }
    }
  })

  test('F001_ui_loadingDoesNotCoverHeading', async () => {
    const launched = await launchApp()
    const { app, window } = launched
    try {
      // The heading is on screen before the slow open starts (F-026 backlog item 1): the
      // overlap check below can't pass just because the heading was never there.
      await expect(window.getByText(HEADING)).toBeVisible()
      await setReadDelay(app, 2500)
      const opening = openPath(window, book(BUDDHA))
      opening.catch(() => undefined)
      const indicator = window.getByTestId('loading-indicator')
      await expect(indicator).toBeVisible({ timeout: 2000 })

      const heading = window.getByText(HEADING)
      if (await heading.isVisible()) {
        const h = await heading.boundingBox()
        const pill = await indicator.boundingBox()
        expect(h && pill, 'both boxes exist').toBeTruthy()
        if (h && pill) {
          const overlaps =
            h.x < pill.x + pill.width &&
            pill.x < h.x + h.width &&
            h.y < pill.y + pill.height &&
            pill.y < h.y + h.height
          expect(overlaps, 'the loading indicator covers the empty-state heading').toBe(false)
        }
      }
      expect(await opening).toBe('opened')
    } finally {
      await setReadDelay(app, 0)
      await launched.close()
    }
  })

  test('F026_polish2_secondOpenSwitchesIndicatorAtOnce', async () => {
    const launched = await launchApp()
    const { app, window } = launched
    try {
      await setReadDelay(app, 1500)
      // From the first indicator on, record whether the empty state's heading is ever in the page.
      await window.evaluate(`(() => {
        window.__indicatorSeen = false
        window.__headingAfterIndicator = false
        const record = () => {
          if (document.querySelector('[data-testid="loading-indicator"]')) {
            window.__indicatorSeen = true
          } else if (window.__indicatorSeen &&
              (document.body.textContent || '').includes(${JSON.stringify(HEADING)})) {
            window.__headingAfterIndicator = true
          }
        }
        new MutationObserver(record).observe(document.body, {
          subtree: true, childList: true, characterData: true
        })
      })()`)

      const indicator = window.getByTestId('loading-indicator')
      const openingA = openPath(window, book(BUDDHA))
      openingA.catch(() => undefined)
      await expect(indicator).toBeVisible({ timeout: 2000 })
      await expect(indicator).toContainText(BUDDHA)

      const openingB = openPath(window, book(JAVA))
      openingB.catch(() => undefined)
      // The indicator switches to the new file; it doesn't go away first.
      await expect(indicator).toContainText(JAVA, { timeout: 2000 })

      expect(await openingB).toBe('opened')
      expect(await openingA).toBe('superseded')
      await expect(indicator).toHaveCount(0)
      expect(
        await window.evaluate(`window.__headingAfterIndicator`),
        'the empty state flashed between the two opens'
      ).toBe(false)
    } finally {
      await setReadDelay(app, 0)
      await launched.close()
    }
  })

  test('F026_polish3_focusReturnsAfterFailedSlowOpen', async () => {
    const launched = await launchApp()
    const { app, window } = launched
    try {
      await setReadDelay(app, 1000)
      await stubOpenDialog(app, generated('not-a-pdf.pdf'))
      const openButton = window.getByRole('button', { name: 'Open a file', exact: true })
      await openButton.focus()
      await expect(openButton).toBeFocused()
      await window.keyboard.press('Enter')

      // The slow open shows the indicator in place of the empty state.
      await expect(window.getByTestId('loading-indicator')).toBeVisible({ timeout: 2000 })
      await expect(openButton).toHaveCount(0)

      // It fails: the error toast shows, the empty state is back with "Open a file" focused.
      await expect(window.locator('[data-testid="toast"][data-tone="error"]')).toHaveCount(1, {
        timeout: 5000
      })
      await expect(window.getByText(HEADING)).toBeVisible()
      await expect(openButton).toBeFocused()
    } finally {
      await setReadDelay(app, 0)
      await launched.close()
    }
  })

  test('F001_ui_sepiaMutedTextContrast', async () => {
    const launched = await launchApp()
    const { window } = launched
    try {
      await window.evaluate(`document.documentElement.setAttribute('data-theme', 'sepia')`)
      const tokenOf = async (name: string): Promise<string> =>
        ((await window.evaluate(
          `getComputedStyle(document.documentElement).getPropertyValue('${name}')`
        )) as string)
          .trim()
          .toLowerCase()
      const muted = await tokenOf('--text-muted')
      // Margin's Sepia value, and the 4.5:1 rule on --reading-bg
      expect(muted).toBe('#5c5240')
      const luminance = (hex: string): number => {
        const [r, g, b] = [1, 3, 5].map((i) => {
          const x = parseInt(hex.slice(i, i + 2), 16) / 255
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
      }
      const [light, dark] = [luminance(await tokenOf('--reading-bg')), luminance(muted)].sort((a, b) => b - a)
      expect(((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)).toBeGreaterThanOrEqual(4.5)
    } finally {
      await launched.close()
    }
  })
})
