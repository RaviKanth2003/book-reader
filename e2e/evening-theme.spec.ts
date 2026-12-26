// F-043: the evening theme by the clock. Fixture: two-pages.pdf (AC-2 only). Time is the page's
// clock (Playwright's `window.clock`); nothing here waits for a real evening.
import { expect, test } from '@playwright/test'
import { rm } from 'node:fs/promises'
import { generated } from './helpers/fixtures'
import {
  at,
  chooseEvening,
  eveningGroup,
  eveningRadio,
  fromInput,
  installThemeRecorder,
  jumpTo,
  startAt,
  themeLog,
  themeRow,
  toInput
} from './helpers/evening'
import { contentsRows, openContents, outlinePdf, rowButton } from './helpers/contents-panel'
import { launchApp, logLines, logText, makeUserDataDir, requests, type LaunchedApp } from './helpers/launch'
import {
  clickWebLink,
  dialogSnapshot,
  expectDialogClosed,
  expectDialogDrawn,
  expectDialogOpen,
  openedUrls,
  openLinksBook,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import { openPath } from './helpers/open-book'
import { expectBlocked } from './helpers/saved'
import {
  openSettingsWithButton,
  readSettingsBytes,
  readSettingsFile,
  settingsClose,
  settingsDialog,
  settingsRadio,
  writeSettingsFile
} from './helpers/settings'
import { canvasFilter, chooseTheme, expectThemeApplied, htmlTheme, shownNumbers, tokenValue, waitNewSpreadRendered } from './helpers/themes'

/** F-026's saver waits 300 ms after a change; 1 s is "for sure". */
const SAVED_FOR_SURE_MS = 1000
const NIGHT = { eveningTheme: 'dark', eveningFrom: '20:00', eveningTo: '07:00' }

test.describe('evening theme', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []
  /** Launches with a settings.json written first (a launch with no file when `settings` is null). */
  const launch = async (
    settings: Record<string, unknown> | null,
    userDataDir?: string
  ): Promise<LaunchedApp> => {
    const dir = userDataDir ?? (await makeUserDataDir())
    if (userDataDir === undefined) folders.push(dir)
    if (settings !== null) await writeSettingsFile(dir, { schemaVersion: 1, ocr: 'off', ...settings })
    const launched = await launchApp({ userDataDir: dir })
    launches.push(launched)
    return launched
  }
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close({ keepUserData: true })
    launches.length = 0
    for (const folder of folders) await rm(folder, { recursive: true, force: true })
    folders.length = 0
  })

  const savedTheme = async (dir: string): Promise<unknown> => (await readSettingsFile(dir))?.['theme']

  // Catches: no clock check at all (the theme never changes while the app is open), a check that
  // writes the evening theme into settings.json, a switch that moves the page being read, no fade
  // (or a fade under reduced motion), a boundary noticed only on a setting change, and any network
  // request, permission or log text about the clock.
  test('F043_AC2_switchesWhileReading', async () => {
    test.setTimeout(240_000)
    const { app, window, userDataDir } = await launch({ theme: 'light', ...NIGHT })
    await installThemeRecorder(window)
    // The book renders on a running clock (10 minutes before the evening); then the clock stops at 19:59:30.
    await startAt(window, at(19, 50), false)
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    const before = await waitNewSpreadRendered(window, null)
    await window.clock.pauseAt(at(19, 59, 30))
    expect(await htmlTheme(window), 'daytime at 19:59:30').toBe('light')
    const lightFilter = await tokenValue(window, 'filter', '--page-filter')
    expect(lightFilter).toBe('none')
    const logBefore = (await logText({ userDataDir })).split(/\r?\n/).length

    // 20:00 passes: within 60 s the page is Dark, with Dark's page filter, on the same page.
    await window.clock.runFor(31_000)
    await window.clock.runFor(60_000)
    await expect.poll(() => htmlTheme(window), { message: 'dark after 20:00' }).toBe('dark')
    const darkFilter = await tokenValue(window, 'filter', '--page-filter')
    expect(darkFilter).not.toBe('none')
    for (const n of before) {
      await expect.poll(() => canvasFilter(window, n), { message: `page ${n} filter in the evening` }).toBe(darkFilter)
    }
    expect(await shownNumbers(window), 'the page being read stays').toEqual(before)
    expect(await savedTheme(userDataDir), 'settings.json still holds the daytime theme').toBe('light')
    // A clock switch fades like a manual one.
    expect((await themeLog(window)).fades, 'the fade ran').toContain('0.15s')

    // 07:00 passes: Light again.
    await window.clock.fastForward(11 * 3600_000)
    await window.clock.runFor(60_000)
    await expect.poll(() => htmlTheme(window), { message: 'light after 07:00' }).toBe('light')
    for (const n of before) {
      await expect.poll(() => canvasFilter(window, n), { message: `page ${n} filter by day` }).toBe(lightFilter)
    }
    expect(await shownNumbers(window)).toEqual(before)
    expect(await savedTheme(userDataDir)).toBe('light')
    const log = await themeLog(window)
    expect(log.themes.slice(-3), 'light, dark, light in that order').toEqual(['light', 'dark', 'light'])

    // Reduced motion: the next evening switches with no fade (no transition on the toolbar).
    await window.emulateMedia({ reducedMotion: 'reduce' })
    const fadesBefore = (await themeLog(window)).fades.length
    await window.clock.fastForward(13 * 3600_000)
    await window.clock.runFor(60_000)
    await expect.poll(() => htmlTheme(window)).toBe('dark')
    const reduced = (await themeLog(window)).fades.slice(fadesBefore)
    expect(reduced.length, 'the switch was seen').toBeGreaterThan(0)
    for (const duration of reduced) expect(duration, 'no fade under reduced motion').toBe('0s')

    // Local only: nothing but the app's own files, no permission, no log text beyond the app's own.
    const allowed = (await requests(app)).allowed
    for (const url of allowed) expect(/^(file:|blob:|data:)/i.test(url), `local request: ${url}`).toBe(true)
    await expectBlocked(app, 0)
    expect(await window.evaluate(`navigator.permissions.query({ name: 'geolocation' }).then((p) => p.state)`)).toBe('denied')
    const newLines = (await logText({ userDataDir })).split(/\r?\n/).slice(logBefore - 1).filter((line) => line.trim() !== '')
    for (const line of newLines) {
      expect(line, 'no path, address or place in a log line').not.toMatch(/\.pdf|[A-Za-z]:\\|https?:|latitude|longitude|geolocation/i)
    }
  })

  // Catches: a pick in the evening that is saved as settings.json's theme, a pick that is not
  // shown, an override that survives 07:00 or the next 20:00, one that survives a change of an
  // evening setting, and a daytime pick that is no longer saved.
  test('F043_AC3_manualPickWinsUntilBoundary', async () => {
    test.setTimeout(180_000)
    const { window, userDataDir } = await launch({ theme: 'light', ...NIGHT })
    await startAt(window, at(21))
    await expect.poll(() => htmlTheme(window), { message: 'Dark at 21:00' }).toBe('dark')
    // A pick for the evening is made in the View menu, which needs a book (Settings' radios are the daytime theme).
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await expectThemeApplied(window, 'Dark')

    await chooseTheme(window, 'Sepia')
    await expectThemeApplied(window, 'Sepia') // shown, and the control shows Sepia
    await window.waitForTimeout(SAVED_FOR_SURE_MS)
    expect(await savedTheme(userDataDir), 'the pick is not the daytime theme').toBe('light')
    await window.clock.runFor(60_000)
    await window.clock.runFor(60_000)
    expect(await htmlTheme(window), 'Sepia stays through the one-minute checks').toBe('sepia')
    await expectThemeApplied(window, 'Sepia')

    // 07:00: Light. Next 20:00: Dark, not Sepia.
    await jumpTo(window, at(7, 1, 0, 1))
    await expect.poll(() => htmlTheme(window), { message: 'Light after 07:00' }).toBe('light')
    await expectThemeApplied(window, 'Light')
    await jumpTo(window, at(20, 1, 0, 1))
    await expect.poll(() => htmlTheme(window), { message: 'Dark at the next 20:00' }).toBe('dark')

    // A pick, then Evening theme Dark -> Sepia -> Dark in Settings: Dark (the pick is gone).
    await chooseTheme(window, 'Sepia')
    await expectThemeApplied(window, 'Sepia')
    await openSettingsWithButton(window)
    await chooseEvening(window, 'Sepia')
    await expect.poll(() => htmlTheme(window)).toBe('sepia')
    await chooseEvening(window, 'Dark')
    await expect.poll(() => htmlTheme(window), { message: 'Dark after the setting change' }).toBe('dark')
    await settingsClose(window).click()
    await expect(settingsDialog(window)).toBeHidden()
    expect(await htmlTheme(window)).toBe('dark')
    expect(await savedTheme(userDataDir)).toBe('light')

    // Daytime: a pick is saved as the theme, as today.
    await jumpTo(window, at(12, 0, 0, 2))
    await expect.poll(() => htmlTheme(window), { message: 'Light at noon' }).toBe('light')
    await chooseTheme(window, 'Sepia')
    await expectThemeApplied(window, 'Sepia')
    await expect.poll(() => savedTheme(userDataDir), { timeout: 10_000 }).toBe('sepia')
  })

  // Catches: a window colour or a first render that uses the daytime theme and corrects it later
  // (a flash of Light at an evening start).
  test('F043_AC4_firstPaintIsEvening', async () => {
    const { window } = await launch({ theme: 'light', ...NIGHT })
    await installThemeRecorder(window)
    await startAt(window, at(21), false)
    const { themes } = await themeLog(window)
    expect(themes[0], 'the first data-theme the page held').toBe('dark')
    expect(themes, 'Light was never applied').not.toContain('light')
    expect(await htmlTheme(window)).toBe('dark')
  })

  // Catches: a missing row, time fields shown with Off, wrong first-use values, a change that is not
  // applied at once or not saved, a row that forgets its values after a restart, and a control the
  // keyboard can't reach or that shows no focus ring.
  test('F043_AC5_settingsRowSavedAcrossRestart', async () => {
    test.setTimeout(180_000)
    const first = await launch({ theme: 'light' })
    const { window, userDataDir } = first
    await startAt(window, at(21))
    await openSettingsWithButton(window)

    // Off (the default): the three radios, and no time fields in the page.
    await expect(eveningGroup(window)).toHaveCount(1)
    await expect(eveningGroup(window).getByRole('radio')).toHaveCount(3)
    await expect(eveningRadio(window, 'Off')).toBeChecked()
    await expect(fromInput(window)).toHaveCount(0)
    await expect(toInput(window)).toHaveCount(0)
    expect(await htmlTheme(window)).toBe('light')

    // Sepia: the fields appear with the first-use values (the `value`, not the displayed text).
    await chooseEvening(window, 'Sepia')
    await expect(fromInput(window)).toHaveValue('20:00')
    await expect(toInput(window)).toHaveValue('07:00')
    await expect(fromInput(window)).toHaveAttribute('type', 'time')
    await expect.poll(() => htmlTheme(window), { message: '21:00 is inside 20:00-07:00' }).toBe('sepia')

    // From 22:00: 21:00 is outside, so Light at once; then To 21:30 with From 19:30: inside, Sepia.
    await fromInput(window).fill('22:00')
    await expect.poll(() => htmlTheme(window), { message: '21:00 is before From 22:00' }).toBe('light')
    await fromInput(window).fill('19:30')
    await toInput(window).fill('21:30')
    await expect.poll(() => htmlTheme(window)).toBe('sepia')
    await toInput(window).fill('20:30')
    await expect.poll(() => htmlTheme(window), { message: '21:00 is after To 20:30' }).toBe('light')
    await toInput(window).fill('22:15')
    await chooseEvening(window, 'Dark')
    await expect.poll(() => htmlTheme(window)).toBe('dark')

    await expect
      .poll(async () => {
        const file = await readSettingsFile(userDataDir)
        return [file?.['eveningTheme'], file?.['eveningFrom'], file?.['eveningTo']]
      }, { timeout: 10_000 })
      .toEqual(['dark', '19:30', '22:15'])

    // Restart: the row shows the same values.
    await first.close({ keepUserData: true })
    const second = await launch(null, userDataDir)
    await startAt(second.window, at(21))
    await expect.poll(() => htmlTheme(second.window), { message: 'Dark applies after a restart' }).toBe('dark')
    await openSettingsWithButton(second.window)
    await expect(eveningRadio(second.window, 'Dark')).toBeChecked()
    await expect(fromInput(second.window)).toHaveValue('19:30')
    await expect(toInput(second.window)).toHaveValue('22:15')
    const file = await readSettingsFile(userDataDir)
    expect([file?.['eveningTheme'], file?.['eveningFrom'], file?.['eveningTo']]).toEqual(['dark', '19:30', '22:15'])

    // Keyboard: Tab reaches the group, the arrow keys change it, Tab reaches both fields, and an arrow key
    // changes a field; the focused control shows the focus ring (2 px solid, --focus-ring).
    const active = (): Promise<string> =>
      second.window.evaluate(`(() => {
        const el = document.activeElement
        if (!el) return ''
        const group = el.closest('[role="group"], fieldset')
        const legend = group ? (group.getAttribute('aria-label') || (group.querySelector('legend') || {}).textContent || '') : ''
        return legend + '|' + (el.getAttribute('aria-label') || el.id || el.tagName)
      })()`) as Promise<string>
    const tabUntil = async (matches: (state: string) => boolean, what: string): Promise<void> => {
      for (let i = 0; i < 25; i++) {
        if (matches(await active())) return
        await second.window.keyboard.press('Tab')
      }
      expect(await active(), what).toBe('reachable')
    }
    await tabUntil((s) => s.startsWith('Evening theme|'), 'the Evening theme group is reachable with Tab')
    const ring = (await second.window.evaluate(`(() => {
      const s = getComputedStyle(document.activeElement)
      return [s.outlineStyle, s.outlineWidth, s.outlineColor]
    })()`)) as string[]
    expect(ring[0]).toBe('dashed')
    expect(ring[1]).toBe('2px')
    const ringColor = await tokenValue(second.window, 'color', '--focus-ring')
    expect(ring[2], 'focus ring colour').toBe(ringColor)
    await second.window.keyboard.press('ArrowLeft') // Dark -> Sepia
    await expect(eveningRadio(second.window, 'Sepia')).toBeChecked()
    await second.window.keyboard.press('ArrowRight') // Sepia -> Dark
    await expect(eveningRadio(second.window, 'Dark')).toBeChecked()

    // Tab on from the group: the From field, then (a time field has hours, minutes and AM/PM parts) the To field.
    const focused = (locator: ReturnType<typeof fromInput>): Promise<boolean> =>
      locator.evaluate((el) => el === (el.ownerDocument as unknown as { activeElement: unknown }).activeElement)
    let reachedFrom = false
    let reachedTo = false
    for (let i = 0; i < 12 && !reachedTo; i++) {
      await second.window.keyboard.press('Tab')
      if (await focused(fromInput(second.window))) reachedFrom = true
      if (reachedFrom && (await focused(toInput(second.window)))) reachedTo = true
    }
    expect(reachedFrom, 'the From field is reachable with Tab').toBe(true)
    expect(reachedTo, 'the To field is reachable with Tab after From').toBe(true)
    await fromInput(second.window).focus()
    const ringTime = (await second.window.evaluate(`(() => {
      const s = getComputedStyle(document.activeElement)
      return [s.outlineStyle, s.outlineWidth]
    })()`)) as string[]
    expect(ringTime).toEqual(['dashed', '2px'])
    await second.window.keyboard.press('ArrowUp') // hours of From: 19:30 -> 20:30
    await expect(fromInput(second.window)).toHaveValue('20:30')
    await expect.poll(async () => (await readSettingsFile(userDataDir))?.['eveningFrom'], { timeout: 10_000 }).toBe('20:30')
  })

  // Catches: a validator that lets "purple" or "25:99" through, a bad field that drops the other
  // settings, a log line that is missing or holds the bad value, and a read-only file that is written.
  test('F043_AC6_badStoredValuesAndReadOnly', async () => {
    test.setTimeout(180_000)
    const bad = await launch({ theme: 'dark', highlightColor: 'mint', eveningTheme: 'purple', eveningFrom: '25:99', eveningTo: '06:30' })
    expect(await htmlTheme(bad.window), 'the other settings are used as saved').toBe('dark')
    await expect.poll(async () => (await logLines(bad, 'eveningTheme')).length).toBe(1)
    expect((await logLines(bad, 'eveningFrom')).length).toBe(1)
    expect((await logLines(bad, 'eveningTo')).length, 'a valid field is not named').toBe(0)
    const text = await logText(bad)
    expect(text).not.toContain('purple')
    expect(text).not.toContain('25:99')
    await openSettingsWithButton(bad.window)
    await expect(eveningRadio(bad.window, 'Off')).toBeChecked()
    await chooseEvening(bad.window, 'Dark')
    await expect(fromInput(bad.window), 'the bad From got its default').toHaveValue('20:00')
    await expect(toInput(bad.window), 'the valid To is kept').toHaveValue('06:30')
    await expectBlocked(bad.app, 0)
    await bad.close({ keepUserData: true })

    // A newer settings.json (read-only): the change applies for the session, the file is not written.
    const dir = await makeUserDataDir()
    folders.push(dir)
    await writeSettingsFile(dir, { schemaVersion: 999, theme: 'light', defaultZoom: 'fit-spread', defaultDirection: 'ltr' })
    const before = await readSettingsBytes(dir)
    expect(before).not.toBeNull()
    const launched = await launch(null, dir)
    await startAt(launched.window, at(21))
    expect(await htmlTheme(launched.window)).toBe('light')
    await openSettingsWithButton(launched.window)
    await chooseEvening(launched.window, 'Dark')
    await expect.poll(() => htmlTheme(launched.window), { message: 'applies for the session' }).toBe('dark')
    await launched.window.waitForTimeout(SAVED_FOR_SURE_MS)
    expect((await readSettingsBytes(dir))?.equals(before ?? Buffer.alloc(0)), 'the file is byte-identical').toBe(true)
    await launched.close({ keepUserData: true })
    expect((await readSettingsBytes(dir))?.equals(before ?? Buffer.alloc(0)), 'still identical after close').toBe(true)
  })

  // Catches: equal times treated as "always evening" or shown without the message, a Theme row that
  // never explains itself (or always does), a Settings -> Theme change that is shown at once or not
  // saved, a line in the wrong colour, and a line that stays after the evening ends.
  test('F043_AC7_equalTimesAndDaytimeRow', async () => {
    test.setTimeout(180_000)
    const { window, userDataDir } = await launch({ theme: 'light', ...NIGHT })
    await startAt(window, at(21))
    await openSettingsWithButton(window)
    const note = (text: string) => settingsDialog(window).getByText(text, { exact: true })

    // Equal times: the message, and the evening theme is not applied.
    await expect(note('Pick two different times.')).toHaveCount(0)
    await fromInput(window).fill('21:00')
    await toInput(window).fill('21:00')
    await expect(note('Pick two different times.')).toBeVisible()
    await expect.poll(() => htmlTheme(window), { message: 'equal times: Light stays at 21:00' }).toBe('light')
    await expect(themeRow(window, 'Theme')).toHaveCount(1)
    await expect(note('Dark is shown until 21:00.')).toHaveCount(0)
    await fromInput(window).fill('20:00')
    await toInput(window).fill('07:00')
    await expect(note('Pick two different times.')).toHaveCount(0)

    // The evening is active: the daytime label and the line.
    await expect.poll(() => htmlTheme(window)).toBe('dark')
    await expect(themeRow(window, 'Theme')).toHaveCount(0)
    await expect(themeRow(window, 'Theme (daytime)')).toHaveCount(1)
    const line = note('Dark is shown until 07:00.')
    await expect(line, 'the line under the Theme row').toBeVisible()
    await expect(line, '--text-muted').toHaveCSS('color', await tokenValue(window, 'color', '--text-muted'))

    // Choosing Sepia in that row saves the daytime theme; Dark stays shown.
    await themeRow(window, 'Theme (daytime)').getByRole('radio', { name: 'Sepia', exact: true }).click()
    await expect.poll(() => savedTheme(userDataDir), { timeout: 10_000 }).toBe('sepia')
    expect(await htmlTheme(window)).toBe('dark')
    await expect(note('Dark is shown until 07:00.')).toBeVisible()

    // The evening theme named in the line follows the setting.
    await chooseEvening(window, 'Sepia')
    await expect(note('Sepia is shown until 07:00.')).toBeVisible()
    await chooseEvening(window, 'Dark')

    // Outside the evening (the dialog stays open over the boundary): label "Theme", no line.
    await jumpTo(window, at(12, 0, 0, 1))
    await expect.poll(() => htmlTheme(window), { message: 'the daytime theme (Sepia) at noon' }).toBe('sepia')
    await expect(themeRow(window, 'Theme')).toHaveCount(1)
    await expect(themeRow(window, 'Theme (daytime)')).toHaveCount(0)
    await expect(note('Dark is shown until 07:00.')).toHaveCount(0)
    await expect(settingsRadio(window, 'Theme', 'Sepia')).toBeChecked()
  })

  // Catches: a link question that takes settings.json's daytime theme in the evening (from a link
  // in the page or a web entry in Contents), and one that ignores a toolbar pick for this evening.
  test('F043_linkQuestionMatchesThePageInTheEvening', async () => {
    test.setTimeout(240_000)
    const launched = await launch({ theme: 'light', ...NIGHT })
    const { app, window, userDataDir } = launched
    await stubOpenExternal(app) // no browser can ever open
    // 21:00 on a running clock (a stopped one would stop the page from being drawn).
    await startAt(window, at(21), false)
    const expectQuestionTheme = async (theme: string, from: string): Promise<void> => {
      await expectDialogOpen(app, 'https://example.com/')
      await expectDialogDrawn(app)
      expect((await dialogSnapshot(app)).theme, `${from}: the question's theme`).toBe(theme)
      await sendLinkDialogInput(app, 'click-cancel')
      await expectDialogClosed(app)
    }

    await openLinksBook(launched)
    await expect.poll(() => htmlTheme(window)).toBe('dark')
    await clickWebLink(launched)
    await expectQuestionTheme('dark', 'evening, page link')
    for (const name of ['Sepia', 'Light', 'Dark'] as const) {
      await chooseTheme(window, name)
      await expect.poll(() => htmlTheme(window)).toBe(name.toLowerCase())
      await clickWebLink(launched)
      await expectQuestionTheme(name.toLowerCase(), `${name} picked, page link`)
    }

    // The Contents panel's web entry asks the same question.
    expect(await openPath(window, outlinePdf())).toBe('opened')
    await openContents(window)
    await expect.poll(async () => (await contentsRows(window)).length).toBeGreaterThan(0)
    await rowButton(window, 'Website').click()
    await expectQuestionTheme('dark', 'evening, Contents entry')
    expect(await savedTheme(userDataDir), 'the daytime theme is untouched').toBe('light')
    expect(await openedUrls(app)).toEqual([])
  })
})
