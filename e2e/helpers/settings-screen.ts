// F-064: Settings is a screen. Since F-067 the helpers in ./settings point at the same screen; these
// names stay for the specs that use them.
//
// Test contract (docs/plans/F-064-plan.md section 3):
//   section[data-settings-screen]   the screen, its h1 "Settings" inside; groups, radios and
//                                   #settings-* ids as in the dialog; [data-ui="choices"] per group
import { expect, type Locator, type Page } from '@playwright/test'
import { closeSettings, settingsButton, settingsScreen, type RadioGroupName, type SettingsRadio } from './settings'

export { settingsScreen }

export const settingsSurface = settingsScreen

export const surfaceGroup = (window: Page, name: RadioGroupName): Locator =>
  settingsSurface(window).getByRole('group', { name, exact: true })

export const surfaceRadio = (window: Page, group: RadioGroupName, name: SettingsRadio): Locator =>
  surfaceGroup(window, group).getByRole('radio', { name, exact: true })

export async function chooseOnSurface(window: Page, group: RadioGroupName, name: SettingsRadio): Promise<void> {
  await surfaceRadio(window, group, name).click()
  await expect(surfaceRadio(window, group, name)).toBeChecked()
}

export async function openSurfaceWithKey(window: Page): Promise<void> {
  await window.keyboard.press('Control+,')
  await expect(settingsSurface(window)).toBeVisible()
}

export async function openSurfaceWithButton(window: Page): Promise<void> {
  await settingsButton(window).click()
  await expect(settingsSurface(window)).toBeVisible()
}

/** Escape. */
export const closeSurface = closeSettings

/**
 * Whether a 2 px frame of `ink` is drawn around the element: a border or an inset shadow, or (with
 * `outline`) a solid outline, which the dashed focus ring would replace.
 */
export function hasFrame(target: Locator, ink: string, outline = true): Promise<boolean> {
  return target.evaluate(
    (element, { colour, withOutline }) => {
      const s = (
        globalThis as unknown as { getComputedStyle(e: unknown): { getPropertyValue(n: string): string } }
      ).getComputedStyle(element)
      const value = (name: string): string => s.getPropertyValue(name)
      const border = ['top', 'right', 'bottom', 'left'].every(
        (side) =>
          value(`border-${side}-style`) === 'solid' &&
          value(`border-${side}-width`) === '2px' &&
          value(`border-${side}-color`) === colour
      )
      return (
        border ||
        value('box-shadow').includes(`${colour} 0px 0px 0px 2px inset`) ||
        (withOutline &&
          value('outline-style') === 'solid' &&
          value('outline-width') === '2px' &&
          value('outline-color') === colour)
      )
    },
    { colour: ink, withOutline: outline }
  )
}
