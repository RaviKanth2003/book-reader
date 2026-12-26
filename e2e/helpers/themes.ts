// Helpers for F-005's e2e: the theme control, token probes, and pixel luminance. The control is the
// View menu's Theme group while a book is shown, and Settings' Theme radios anywhere else (F-067).
// e2e code has no DOM types: page-side code is a string.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { expect, type Locator, type Page } from '@playwright/test'
import { settingsScreen, settingsRadio } from './settings'
import { inViewMenu, openViewMenu, rail, RAIL, railButton, viewGroup, viewMenu } from './view-menu'

export type ThemeName = 'Light' | 'Sepia' | 'Dark'
export const THEME_NAMES: readonly ThemeName[] = ['Light', 'Sepia', 'Dark']
export const themeValue = (name: ThemeName): string => name.toLowerCase()

/** The View menu's theme button. It is only in the page while the menu is open: see `inViewMenu`. */
export const themeButton = (window: Page, name: ThemeName): Locator =>
  viewGroup(window, 'Theme').getByRole('button', { name, exact: true })

/** The rail, where the toolbar's controls are now. */
export const toolbar = rail

/**
 * Runs `act` with the theme choices on screen: `choice` gives the View menu's button or, with
 * Settings open or no page shown, the radio of the Settings screen, which is then closed again.
 */
async function withThemes(
  window: Page,
  act: (choice: (name: ThemeName) => Locator, checked: 'aria-pressed' | 'radio') => Promise<void>
): Promise<void> {
  const radios = (): Promise<void> => act((name) => settingsRadio(window, 'Theme', name), 'radio')
  if ((await settingsScreen(window).count()) > 0) return radios()
  if ((await railButton(window, 'View').count()) > 0) {
    return inViewMenu(window, () => act((name) => themeButton(window, name), 'aria-pressed'))
  }
  await window.keyboard.press('Control+,')
  await expect(settingsScreen(window)).toBeVisible()
  await radios()
  await window.keyboard.press('Escape')
  await expect(settingsScreen(window)).toHaveCount(0)
}

/** The reading area (`<main aria-label="Reading area">`). */
export const readingArea = (window: Page): Locator => window.getByRole('main', { name: 'Reading area' })

/** Clicks the theme's button or radio. Checks first that it exists (a feature assertion, not a timeout). */
export function chooseTheme(window: Page, name: ThemeName): Promise<void> {
  return withThemes(window, async (choice) => {
    await expect(choice(name), `the "${name}" choice of the Theme group`).toHaveCount(1)
    await choice(name).click()
  })
}

/** Checks that `name` is the one chosen theme of the control. */
export function expectThemeChosen(window: Page, name: ThemeName): Promise<void> {
  return withThemes(window, async (choice, checked) => {
    for (const other of THEME_NAMES) {
      const on = other === name
      const what = `${other} is ${on ? '' : 'not '}chosen after ${name}`
      if (checked === 'radio') await expect(choice(other), what).toBeChecked({ checked: on })
      else await expect(choice(other), what).toHaveAttribute('aria-pressed', String(on))
    }
  })
}

/** `<html data-theme>`. */
export function htmlTheme(window: Page): Promise<string | null> {
  return window.evaluate(`document.documentElement.getAttribute('data-theme')`) as Promise<string | null>
}

/**
 * The computed value of `property` (`backgroundColor`, `color` or `filter`) when it is set to
 * `var(--token)` on a fresh probe element, in the browser's own format. A fresh element never
 * transitions, so this is the theme's final value even during a fade.
 */
export function tokenValue(
  window: Page,
  property: 'backgroundColor' | 'color' | 'filter',
  token: string
): Promise<string> {
  return window.evaluate(`(() => {
    const probe = document.createElement('div')
    probe.style[${JSON.stringify(property)}] = ${JSON.stringify(`var(${token})`)}
    document.body.appendChild(probe)
    const value = getComputedStyle(probe)[${JSON.stringify(property)}]
    probe.remove()
    return value
  })()`) as Promise<string>
}

/** The computed `property` of the element the selector finds first, or null when there is none. */
export function computed(
  window: Page,
  selector: string,
  property: 'backgroundColor' | 'color' | 'filter' | 'visibility'
): Promise<string | null> {
  return window.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    return el ? getComputedStyle(el)[${JSON.stringify(property)}] : null
  })()`) as Promise<string | null>
}

/**
 * Asserts the theme is applied: `<html data-theme>`, the rail's background (the `--surface`
 * probe), and which of the three choices is on. Retries, because colors fade over 150 ms.
 */
export async function expectThemeApplied(window: Page, name: ThemeName): Promise<void> {
  await expect.poll(() => htmlTheme(window), { message: `data-theme after "${name}"` }).toBe(themeValue(name))
  const surface = await tokenValue(window, 'backgroundColor', '--surface')
  expect(surface, '--surface is defined').not.toBe('rgba(0, 0, 0, 0)')
  await expect
    .poll(() => computed(window, RAIL, 'backgroundColor'), {
      message: `rail background in ${name}`
    })
    .toBe(surface)
  await expectThemeChosen(window, name)
}

/** The aria-label of the focused element, or a button's text without one (null when none). */
export function focusedName(window: Page): Promise<string | null> {
  return window.evaluate(
    `(() => {
      const el = document.activeElement
      if (!el) return null
      return el.getAttribute('aria-label') ?? (el.tagName === 'BUTTON' ? el.textContent.trim() : null)
    })()`
  ) as Promise<string | null>
}

/**
 * Opens the View menu when it is closed, moves the focus with `Tab` until a theme button has it (the
 * control must be reachable), then with `Tab` / `Shift+Tab` until `target` has it. Gives up after 15
 * presses each. The menu stays open.
 */
export async function tabToTheme(window: Page, target: ThemeName): Promise<void> {
  if ((await viewMenu(window).count()) === 0) await openViewMenu(window)
  const current = async (): Promise<ThemeName | null> => {
    const label = await focusedName(window)
    return THEME_NAMES.find((n) => n === label) ?? null
  }
  let at = await current()
  for (let i = 0; at === null && i < 15; i++) {
    await window.keyboard.press('Tab')
    at = await current()
  }
  expect(at, 'a theme button is reachable with Tab').not.toBeNull()
  for (let i = 0; i < 15; i++) {
    at = await current()
    if (at === target) return
    const forward = THEME_NAMES.indexOf(target) > THEME_NAMES.indexOf(at ?? 'Light')
    await window.keyboard.press(forward ? 'Tab' : 'Shift+Tab')
  }
  expect(await current(), `focus on "${target}"`).toBe(target)
}

// ---- pixels ------------------------------------------------------------------------------

const linear = (channel: number): number => {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** WCAG relative luminance of one sRGB pixel (0–255 channels). */
export const relativeLuminance = (r: number, g: number, b: number): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)

/** WCAG contrast ratio of two relative luminances. */
export function contrastRatio(a: number, b: number): number {
  const [hi, lo] = a >= b ? [a, b] : [b, a]
  return (hi + 0.05) / (lo + 0.05)
}

/** The relative luminance of every pixel of a PNG. */
export async function pixelLuminances(png: Buffer): Promise<Float64Array> {
  const image = await loadImage(png)
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  const { data } = context.getImageData(0, 0, image.width, image.height)
  const out = new Float64Array(image.width * image.height)
  for (let i = 0; i < out.length; i++) {
    out[i] = relativeLuminance(data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0)
  }
  return out
}

/** Mean relative luminance over every pixel of a PNG screenshot. */
export async function pageLuminance(png: Buffer): Promise<number> {
  const values = await pixelLuminances(png)
  let sum = 0
  for (const value of values) sum += value
  return sum / values.length
}

/** The p-th percentile (0–100) of the values (nearest rank). */
export function percentile(values: Float64Array, p: number): number {
  const sorted = Float64Array.from(values).sort()
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index] ?? 0
}

// ---- shown pages ---------------------------------------------------------------------------

/** Page numbers of the shown spread, ascending. */
export function shownNumbers(window: Page): Promise<number[]> {
  return window.evaluate(`Array.from(document.querySelectorAll('[data-testid="spread-page"]'))
    .map((el) => Number(el.getAttribute('data-page'))).sort((a, b) => a - b)`) as Promise<number[]>
}

/** Waits until a spread other than `previous` is shown and every shown page canvas is rendered. */
export async function waitNewSpreadRendered(window: Page, previous: number[] | null): Promise<number[]> {
  let shown: number[] = []
  await expect
    .poll(
      async () => {
        shown = await shownNumbers(window)
        if (shown.length === 0) return false
        if (previous !== null && shown.join() === previous.join()) return false
        return (await window.evaluate(`Array.from(document.querySelectorAll(
          '[data-testid="spread-page"] [data-testid="page-canvas"]'
        )).every((el) => el.getAttribute('data-state') === 'rendered')`)) as boolean
      },
      { timeout: 60_000, message: 'a new spread, fully rendered' }
    )
    .toBe(true)
  return shown
}

/** The page box (`page-canvas` wrapper) of page `n`. */
export const pageBox = (window: Page, n: number): Locator =>
  window.locator(`[data-testid="page-canvas"][data-page-number="${n}"]`).first()

/** The `<canvas>` of page `n`: computed `filter`. */
export function canvasFilter(window: Page, n: number): Promise<string | null> {
  return computed(window, `[data-testid="page-canvas"][data-page-number="${n}"] canvas`, 'filter')
}
