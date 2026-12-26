// F-067: the rail's buttons and its View menu, for every spec. The view choices (zoom, fit, theme,
// reading direction, fullscreen) are in the page only while the menu is open, so a test reads and
// clicks them inside `inViewMenu`. Nothing here falls back to the store: a missing control fails.
import { expect, type Locator, type Page } from '@playwright/test'

export type RailButtonName =
  | 'Library'
  | 'Notebook'
  | 'Search'
  | 'Contents'
  | 'Highlights'
  | 'Bookmarks'
  | 'Margin notes'
  | 'View'
  | 'Settings'

/** The rail at the left edge (56 px), where every tool is. */
export const RAIL = 'nav[data-rail]'
export const rail = (window: Page): Locator => window.locator(RAIL)
export const railButton = (window: Page, name: RailButtonName): Locator =>
  rail(window).getByRole('button', { name, exact: true })

export const viewMenu = (window: Page): Locator => window.getByTestId('view-menu')
/** One of the menu's groups: `Zoom`, `Fit`, `Theme`, `Reading direction`. Only there while it is open. */
export const viewGroup = (window: Page, name: 'Zoom' | 'Fit' | 'Theme' | 'Reading direction'): Locator =>
  viewMenu(window).getByRole('group', { name, exact: true })

export async function openViewMenu(window: Page): Promise<void> {
  await expect(railButton(window, 'View'), 'the rail has a "View" button').toHaveCount(1)
  await railButton(window, 'View').click()
  await expect(viewMenu(window)).toBeVisible()
}

export async function closeViewMenu(window: Page): Promise<void> {
  await railButton(window, 'View').click()
  await expect(viewMenu(window)).toHaveCount(0)
}

/**
 * Runs `act` with the View menu open. A menu that this opened is closed again, and the focus goes
 * back to what had it (the page, when nothing had). A menu that was open already stays open.
 */
export async function inViewMenu<T>(window: Page, act: () => Promise<T>): Promise<T> {
  if ((await viewMenu(window).count()) > 0) return act()
  await window.evaluate(`window.__focusBeforeMenu = document.activeElement`)
  await openViewMenu(window)
  const result = await act()
  // "Fullscreen" closes the menu itself.
  if ((await viewMenu(window).count()) > 0) await closeViewMenu(window)
  await window.evaluate(`(() => {
    const before = window.__focusBeforeMenu
    window.__focusBeforeMenu = null
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur()
    if (before && before !== document.body && before.isConnected) before.focus({ preventScroll: true })
  })()`)
  return result
}

/** The names of the pressed buttons of a group. */
export function pressedIn(window: Page, name: 'Fit' | 'Theme' | 'Reading direction'): Promise<string[]> {
  return inViewMenu(window, () => viewGroup(window, name).locator('button[aria-pressed="true"]').allTextContents())
}
