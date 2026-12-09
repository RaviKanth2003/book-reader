import { expect, test } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { generated } from './helpers/fixtures'
import { fitPage, harness, openOk, type Harness } from './helpers/harness'
import { launchApp, openHarness, type LaunchedApp } from './helpers/launch'

test.describe('render UI', () => {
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

  test('F002_ui_errorPlaceholderInThemes', async () => {
    const outDir = join('test-results', 'f002-ui')
    await mkdir(outDir, { recursive: true })
    await openOk(h, generated('broken-page.pdf'))
    const { sizes } = await h.pageSizes()
    await h.show([6, 7].map((n) => fitPage(sizes, n, 600)))

    for (const theme of ['light', 'sepia', 'dark']) {
      await launched.window.evaluate(
        `document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`
      )
      await expect(launched.window.getByText("Page 7 couldn't be displayed")).toBeVisible()

      // The icon's computed color equals the theme's --danger.
      const colors = await launched.window.evaluate<{ icon: string; danger: string }>(`(() => {
        const icon = document.querySelector('[data-testid="page-error"] svg')
        const probe = document.createElement('span')
        probe.style.color = 'var(--danger)'
        document.body.appendChild(probe)
        const danger = getComputedStyle(probe).color
        probe.remove()
        return { icon: icon ? getComputedStyle(icon).color : 'no icon', danger }
      })()`)
      expect(colors.icon, `${theme}: icon color`).toBe(colors.danger)
      expect(colors.danger, `${theme}: --danger is defined`).not.toBe('')

      // For the reviewer.
      await launched.window.screenshot({ path: join(outDir, `${theme}.png`) })
    }
  })
})
