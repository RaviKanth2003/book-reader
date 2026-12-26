// Helpers for F-022's e2e: the Settings button and screen, its radios, and settings.json. Since F-067
// Settings is always the screen of F-064: it has no Close button, Escape or the rail closes it.
// e2e code has no DOM types: page-side code is a string.
import { expect, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { storageFolder } from './launch'
import { writeStorageFile } from './saved'
import { directionButton } from './book-spread'
import { inViewMenu, rail, railButton, viewGroup } from './view-menu'

/** The rail's gear button. */
export const settingsButton = (window: Page): Locator => railButton(window, 'Settings')

/** The Settings screen (F-064), only in the page while it is open. The old name, so every spec keeps working. */
export const settingsDialog = (window: Page): Locator => window.locator('section[data-settings-screen]')
export const settingsScreen = settingsDialog

/** The old modal dialog named "Settings", which must not come back: for a test that says it is absent. */
export const oldSettingsDialog = (window: Page): Locator =>
  window.getByRole('dialog', { name: 'Settings', exact: true })

export type RadioGroupName =
  | 'Theme'
  | 'Evening theme'
  | 'Default zoom'
  | 'Default reading direction'
  | 'Read text on scanned pages'
export type SettingsRadio =
  | 'Light'
  | 'Sepia'
  | 'Dark'
  | 'Fit spread'
  | 'Fit width'
  | 'Left to right'
  | 'Right to left'
  | 'Automatically'
  | 'Off'

/** One of the labelled radio groups of the screen. */
export const settingsGroup = (window: Page, name: RadioGroupName): Locator =>
  settingsDialog(window).getByRole('group', { name, exact: true })

/** One radio of a group. */
export const settingsRadio = (window: Page, group: RadioGroupName, name: SettingsRadio): Locator =>
  settingsGroup(window, group).getByRole('radio', { name, exact: true })

/** Closes the screen with Escape and waits until it is gone. */
export async function closeSettings(window: Page): Promise<void> {
  await expect(settingsDialog(window), 'Settings is open').toBeVisible()
  await window.keyboard.press('Escape')
  await expect(settingsDialog(window)).toHaveCount(0)
}

/** What stood for the dialog's "Close" button: `settingsClose(window).click()` is `closeSettings`. */
export const settingsClose = (window: Page): { click(): Promise<void> } => ({ click: () => closeSettings(window) })

/** Clicks the rail's Settings button and waits for the screen. */
export async function openSettingsWithButton(window: Page): Promise<void> {
  await expect(settingsButton(window), 'the rail has one "Settings" button').toHaveCount(1)
  await settingsButton(window).click()
  await expect(settingsDialog(window)).toBeVisible()
}

/** Presses Ctrl+, and waits for the screen. */
export async function openSettingsWithKey(window: Page): Promise<void> {
  await window.keyboard.press('Control+,')
  await expect(settingsDialog(window)).toBeVisible()
}

/** Checks the radio is selected (a feature assertion on `aria-checked` / checked state). */
export async function expectChecked(
  window: Page,
  group: RadioGroupName,
  name: SettingsRadio
): Promise<void> {
  await expect(settingsRadio(window, group, name)).toBeChecked()
}

/** Clicks a radio and checks it is selected. */
export async function chooseSetting(
  window: Page,
  group: RadioGroupName,
  name: SettingsRadio
): Promise<void> {
  await settingsRadio(window, group, name).click()
  await expect(settingsRadio(window, group, name)).toBeChecked()
}

/** Whether the element with this selector is the page's focused element. */
export function isFocused(window: Page, selector: string): Promise<boolean> {
  return window.evaluate(
    `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return !!el && el === document.activeElement })()`
  ) as Promise<boolean>
}

/**
 * Reads the View menu, which has no button while Settings is open: Settings is then closed with
 * Escape first and opened again with Ctrl+, afterwards (the focus is on its first radio again).
 */
async function readMenu<T>(window: Page, read: () => Promise<T>): Promise<T> {
  const settingsOpen = (await settingsDialog(window).count()) > 0
  if (settingsOpen) await closeSettings(window)
  const value = await inViewMenu(window, read)
  if (settingsOpen) await openSettingsWithKey(window)
  return value
}

/** `aria-pressed` of one of the View menu's theme buttons. */
export function toolbarThemePressed(window: Page, name: 'Light' | 'Sepia' | 'Dark'): Promise<string | null> {
  return readMenu(window, () =>
    viewGroup(window, 'Theme').getByRole('button', { name, exact: true }).getAttribute('aria-pressed')
  )
}

/** `aria-pressed` of one of the View menu's reading-direction buttons. */
export function toolbarDirectionPressed(
  window: Page,
  name: 'Left to right' | 'Right to left'
): Promise<string | null> {
  return readMenu(window, () => directionButton(window, name).getAttribute('aria-pressed'))
}

/** Writes `<userData>\BookReader\settings.json` before a launch. */
export function writeSettingsFile(userDataDir: string, settings: Record<string, unknown>): Promise<void> {
  return writeStorageFile(userDataDir, 'settings.json', JSON.stringify(settings))
}

/** The raw bytes of settings.json, or null while it doesn't exist. */
export async function readSettingsBytes(userDataDir: string): Promise<Buffer | null> {
  try {
    return await readFile(join(storageFolder(userDataDir), 'settings.json'))
  } catch {
    return null
  }
}

/** settings.json as an object, or null while it doesn't exist or isn't valid JSON. */
export async function readSettingsFile(userDataDir: string): Promise<Record<string, unknown> | null> {
  const bytes = await readSettingsBytes(userDataDir)
  if (bytes === null) return null
  try {
    return JSON.parse(bytes.toString('utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

export interface ToolbarItem {
  tag: string
  label: string
  left: number
  right: number
  top: number
  bottom: number
  centerX: number
  centerY: number
}

export interface RailLayout {
  /** The rail itself (the name is the old toolbar's). */
  header: {
    left: number
    right: number
    top: number
    bottom: number
    scrollWidth: number
    clientWidth: number
    scrollHeight: number
    clientHeight: number
  }
  items: ToolbarItem[]
}

/** The rail's box and the box of every visible button in it, top to bottom. */
export function toolbarLayout(window: Page): Promise<RailLayout> {
  return rail(window).evaluate(`(header) => {
    const h = header.getBoundingClientRect()
    const items = Array.from(header.querySelectorAll('button, [role="group"]'))
      .map((el) => {
        const r = el.getBoundingClientRect()
        return {
          tag: el.getAttribute('role') === 'group' ? 'group' : 'button',
          label: el.getAttribute('aria-label') || (el.textContent || '').trim(),
          left: r.left, right: r.right, top: r.top, bottom: r.bottom,
          centerX: (r.left + r.right) / 2,
          centerY: (r.top + r.bottom) / 2, width: r.width, height: r.height
        }
      })
      .filter((item) => item.width > 0 && item.height > 0)
    return {
      header: { left: h.left, right: h.right, top: h.top, bottom: h.bottom,
        scrollWidth: header.scrollWidth, clientWidth: header.clientWidth,
        scrollHeight: header.scrollHeight, clientHeight: header.clientHeight },
      items
    }
  }`) as Promise<RailLayout>
}
