// Helpers for F-043's e2e: the page clock, a recorder of every `data-theme` value, and the
// Settings dialog's evening controls. e2e code has no DOM types: page-side code is a string.
import { expect, type Locator, type Page } from '@playwright/test'
import { settingsDialog } from './settings'

export type EveningName = 'Off' | 'Sepia' | 'Dark'

/** Local date-time on a fixed day, so a test says "21:00" and means this PC's wall clock. */
export const at = (hours: number, minutes = 0, seconds = 0, dayOffset = 0): Date =>
  new Date(2026, 11, 20 + dayOffset, hours, minutes, seconds)

/**
 * Records, in the page, every value `<html data-theme>` ever held (`themes`, in order, from the
 * first attribute change on) and, whenever `data-theme-fading` is set, the computed
 * `transition-duration` of the toolbar at that moment (`fades`). An init script: it runs before the
 * app's first render of every later page load, so a first `light` that is corrected to `dark` is seen.
 */
const RECORDER = `(() => {
  const log = { themes: [], fades: [] }
  window.__eveningLog = log
  const push = (value) => { if (value !== null && log.themes[log.themes.length - 1] !== value) log.themes.push(value) }
  const start = (html) => {
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.attributeName === 'data-theme') push(r.oldValue)
      }
      push(html.getAttribute('data-theme'))
      if (html.hasAttribute('data-theme-fading')) {
        const header = document.querySelector('header')
        log.fades.push(header ? getComputedStyle(header).transitionDuration : 'no-header')
      }
    })
    observer.observe(html, { attributes: true, attributeOldValue: true, attributeFilter: ['data-theme', 'data-theme-fading'] })
    push(html.getAttribute('data-theme'))
  }
  if (document.documentElement) start(document.documentElement)
  else {
    const waiting = new MutationObserver(() => {
      if (document.documentElement) { waiting.disconnect(); start(document.documentElement) }
    })
    waiting.observe(document, { childList: true })
  }
})()`

export async function installThemeRecorder(window: Page): Promise<void> {
  await window.addInitScript(RECORDER)
}

export function themeLog(window: Page): Promise<{ themes: string[]; fades: string[] }> {
  return window.evaluate(`window.__eveningLog || { themes: [], fades: [] }`) as Promise<{
    themes: string[]
    fades: string[]
  }>
}

async function waitForApp(window: Page): Promise<void> {
  await window.waitForLoadState('load')
  await window.waitForFunction(() => {
    const page = globalThis as unknown as {
      document: { getElementById(id: string): { childElementCount: number } | null }
    }
    return (page.document.getElementById('root')?.childElementCount ?? 0) > 0 && '__bookReaderTest' in globalThis
  })
}

/**
 * The page's clock reads `time` (local), and the app's first render after the reload already runs
 * under it. `frozen` also stops it, so only `runFor` / `fastForward` move it (a test then knows
 * which minute check fires when); an unfrozen clock keeps running by itself.
 */
export async function startAt(window: Page, time: Date, frozen = true): Promise<void> {
  await window.clock.install({ time: frozen ? new Date(time.getTime() - 60_000) : time })
  await window.reload()
  await waitForApp(window)
  if (frozen) await window.clock.pauseAt(time)
}

/** Moves the page's clock to `time` (jumping, like a PC that slept) and lets one minute pass. */
export async function jumpTo(window: Page, time: Date): Promise<void> {
  const now = (await window.evaluate(`Date.now()`)) as number
  await window.clock.fastForward(time.getTime() - now)
  await window.clock.runFor(60_000)
}

export const eveningGroup = (window: Page): Locator =>
  settingsDialog(window).getByRole('group', { name: 'Evening theme', exact: true })

export const eveningRadio = (window: Page, name: EveningName): Locator =>
  eveningGroup(window).getByRole('radio', { name, exact: true })

export const fromInput = (window: Page): Locator => settingsDialog(window).getByLabel('From', { exact: true })
export const toInput = (window: Page): Locator => settingsDialog(window).getByLabel('To', { exact: true })

/** The Theme row's group: named "Theme", or "Theme (daytime)" during the evening. */
export const themeRow = (window: Page, name: 'Theme' | 'Theme (daytime)'): Locator =>
  settingsDialog(window).getByRole('group', { name, exact: true })

export async function chooseEvening(window: Page, name: EveningName): Promise<void> {
  await expect(eveningRadio(window, name), `the "${name}" radio of the Evening theme group`).toHaveCount(1)
  await eveningRadio(window, name).click()
  await expect(eveningRadio(window, name)).toBeChecked()
}
