// Margin's colours, token reads from <html> and the window's content size. e2e code has no DOM
// types: page-side code is a string.
import type { ElectronApplication, Page } from '@playwright/test'

export type ThemeKey = 'light' | 'sepia' | 'dark'
/** Margin's page and surface colours (F-058). */
export const MARGIN: Record<ThemeKey, Record<string, string>> = {
  light: { '--bg': '#d5d7d3', '--surface': '#ffffff', '--reading-bg': '#d5d7d3' },
  sepia: { '--bg': '#d8cdb4', '--surface': '#f3ead3', '--reading-bg': '#d8cdb4' },
  dark: { '--bg': '#000000', '--surface': '#000000', '--reading-bg': '#000000' }
}

/** Trim, lower-case, one space between words, #rgb and #rgba written in long form: how the tests compare token text. */
export const normToken = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    // The production CSS build minifies #ffffff to #fff: compare short hex colours in their long form.
    .replace(/#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?(?![0-9a-f])/g, (_m, r, g, b, a) => `#${r}${r}${g}${g}${b}${b}${a ? a + a : ''}`)

/** `<html data-look>` (null when missing). */
export function htmlLook(window: Page): Promise<string | null> {
  return window.evaluate(`document.documentElement.getAttribute('data-look')`) as Promise<string | null>
}

/** The values of custom properties on <html> (computed, normalised); '' when a token is undefined. */
export async function rootTokens(window: Page, names: readonly string[]): Promise<Record<string, string>> {
  const raw = (await window.evaluate(`(() => {
    const cs = getComputedStyle(document.documentElement)
    const out = {}
    for (const name of ${JSON.stringify(names)}) out[name] = cs.getPropertyValue(name)
    return out
  })()`)) as Record<string, string>
  return Object.fromEntries(Object.entries(raw).map(([name, value]) => [name, normToken(value)]))
}

/** The same read inside the link question's view (main's linkDialogRun supplies the page). */
export function tokensExpression(names: readonly string[]): string {
  return `(() => {
    const cs = getComputedStyle(document.documentElement)
    const out = { look: document.documentElement.getAttribute('data-look'), theme: document.documentElement.getAttribute('data-theme') }
    for (const name of ${JSON.stringify(names)}) out[name] = cs.getPropertyValue(name)
    return out
  })()`
}

/** The main window's content size (a Library test narrows it to check the art never scrolls). */
export async function setWindowContentSize(app: ElectronApplication, width: number, height: number): Promise<void> {
  await app.evaluate(({ BrowserWindow }, size) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height)
  }, { width, height })
}
