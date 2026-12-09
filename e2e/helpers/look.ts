// Helpers for F-033's e2e: the Japanese palette table, the Classic values it must not touch,
// and token reads from <html>. e2e code has no DOM types: page-side code is a string.
import type { ElectronApplication, Page } from '@playwright/test'

export type ThemeKey = 'light' | 'sepia' | 'dark'
export const THEME_KEYS: readonly ThemeKey[] = ['light', 'sepia', 'dark']
export const THEME_LABEL: Record<ThemeKey, 'Light' | 'Sepia' | 'Dark'> = {
  light: 'Light',
  sepia: 'Sepia',
  dark: 'Dark'
}

/** The spec's palette table (Light: Washi & Sumi, Sepia: Sakura Dusk, Dark: Aizome Night), lower-case. */
export const JAPANESE: Record<ThemeKey, Record<string, string>> = {
  light: {
    '--bg': '#f3efe4', '--surface': '#faf7ef', '--surface-raised': '#fffdf8', '--reading-bg': '#e7e1d2',
    '--text': '#26252a', '--text-muted': '#5f5a50', '--border': '#d9d2c1', '--accent': '#165e83',
    '--accent-hover': '#0f4a69', '--accent-contrast': '#ffffff', '--accent-soft': '#dce8ee', '--coral': '#d9482b',
    '--success': '#2f7a4d', '--warning': '#b26a00', '--warning-text': '#855000', '--danger': '#b3243a',
    '--focus-ring': '#165e83', '--scrim': '#26252a66',
    '--page-shadow': '0 2px 6px #26252a1a, 0 12px 28px #165e831a'
  },
  sepia: {
    '--bg': '#f3e8e1', '--surface': '#faf1eb', '--surface-raised': '#fff8f3', '--reading-bg': '#e9dad1',
    '--text': '#3b2a2e', '--text-muted': '#645052', '--border': '#e0ccc5', '--accent': '#8e3b5c',
    '--accent-hover': '#732a48', '--accent-contrast': '#ffffff', '--accent-soft': '#f3dde3', '--coral': '#cc4a70',
    '--success': '#3f7a50', '--warning': '#a8660a', '--warning-text': '#825006', '--danger': '#b02a3b',
    '--focus-ring': '#8e3b5c', '--scrim': '#3b2a2e66',
    '--page-shadow': '0 2px 6px #3b2a2e1a, 0 12px 28px #8e3b5c1a'
  },
  dark: {
    '--bg': '#121826', '--surface': '#1a2233', '--surface-raised': '#232d42', '--reading-bg': '#0c111b',
    '--text': '#e9e6dc', '--text-muted': '#9fa9bc', '--border': '#33405a', '--accent': '#86b6dc',
    '--accent-hover': '#a8cdeb', '--accent-contrast': '#0c111b', '--accent-soft': '#22344f', '--coral': '#f2906f',
    '--success': '#6fcf9b', '--warning': '#f0b955', '--warning-text': '#f0b955', '--danger': '#ff8a93',
    '--focus-ring': '#a8cdeb', '--scrim': '#00000099',
    '--page-shadow': '0 2px 8px #00000066, 0 12px 32px #00000080'
  }
}

/** `--art-opacity` start values (the test checks the range, these are for reference only). */
export const ART_OPACITY_MAX = 0.15

/** F-005's Classic values of the same tokens, lower-case. */
export const CLASSIC: Record<ThemeKey, Record<string, string>> = {
  light: {
    '--bg': '#f7f5ff', '--surface': '#ffffff', '--surface-raised': '#ffffff', '--reading-bg': '#ede9fb',
    '--text': '#2b2440', '--text-muted': '#6b6385', '--border': '#e4dff5', '--accent': '#6d4aff',
    '--accent-hover': '#5a36f0', '--accent-contrast': '#ffffff', '--accent-soft': '#ece6ff', '--coral': '#ff7a59',
    '--success': '#1f9d6b', '--warning': '#c27c0e', '--warning-text': '#946009', '--danger': '#d33b4c',
    '--focus-ring': '#6d4aff', '--scrim': '#2b244066', '--page-shadow': '0 2px 6px #2b244014, 0 12px 32px #6d4aff1f'
  },
  sepia: {
    '--bg': '#f4ecd8', '--surface': '#fbf5e6', '--surface-raised': '#fffaef', '--reading-bg': '#eadfc6',
    '--text': '#3e2f1c', '--text-muted': '#705e46', '--border': '#e3d5b8', '--accent': '#7a4fe0',
    '--accent-hover': '#6840cc', '--accent-contrast': '#ffffff', '--accent-soft': '#eee3fa', '--coral': '#e8684a',
    '--success': '#3c8a55', '--warning': '#a9690a', '--warning-text': '#855508', '--danger': '#b83a3a',
    '--focus-ring': '#7a4fe0', '--scrim': '#3e2f1c66', '--page-shadow': '0 2px 6px #3e2f1a1a, 0 12px 28px #7a4fe014'
  },
  dark: {
    '--bg': '#17141f', '--surface': '#211d2c', '--surface-raised': '#2b2639', '--reading-bg': '#120f18',
    '--text': '#ede9f7', '--text-muted': '#a9a1c2', '--border': '#3a3450', '--accent': '#9b87ff',
    '--accent-hover': '#b1a1ff', '--accent-contrast': '#17141f', '--accent-soft': '#2f2852', '--coral': '#ff9478',
    '--success': '#5fd3a0', '--warning': '#f2b84b', '--warning-text': '#f2b84b', '--danger': '#ff7a88',
    '--focus-ring': '#b1a1ff', '--scrim': '#00000099', '--page-shadow': '0 2px 8px #00000066, 0 12px 32px #00000080'
  }
}

/**
 * Tokens the Japanese look must leave as the theme's Classic value (spec AC-3). Not
 * `--highlight-selected`: it is `2px solid var(--accent)`, so it follows the look's accent (spec, intended).
 */
export const UNTOUCHED_TOKENS: readonly string[] = [
  '--page-filter',
  '--page-filter-scanned',
  '--highlight-sunny',
  '--highlight-mint',
  '--highlight-sky',
  '--highlight-pink',
  '--highlight-lavender',
  '--highlight-blend',
  '--highlight-opacity',
  '--search-hit',
  '--search-hit-current'
]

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
