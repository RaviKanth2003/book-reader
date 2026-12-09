// F-033: the Japanese look, step 1: the `look` setting, the three palettes, the Library art.
// Fixtures: two-pages.pdf, highlight-text.pdf (generated). e2e code has no DOM types: page-side
// code is a string.
import { expect, test, type Page } from '@playwright/test'
import { rm } from 'node:fs/promises'
import { expectInnerSize, setContentSize } from './helpers/book-spread'
import { generated } from './helpers/fixtures'
import { COLORS, drawnHighlights, highlightToken } from './helpers/highlight-notes'
import { sampleHighlight } from './helpers/highlights-file'
import { launchApp, makeUserDataDir, type LaunchedApp } from './helpers/launch'
import {
  CLASSIC,
  JAPANESE,
  THEME_KEYS,
  THEME_LABEL,
  UNTOUCHED_TOKENS,
  htmlLook,
  normToken,
  rootTokens,
  tokensExpression,
  type ThemeKey
} from './helpers/look'
import {
  clickWebLink,
  expectDialogDrawn,
  expectDialogOpen,
  linkDialogRun,
  openLinksBook,
  sendLinkDialogInput,
  stubOpenExternal
} from './helpers/links'
import { libraryHeading, makeLibraryFolder, recentCards, type LibraryFolderFixture } from './helpers/library'
import { openPath } from './helpers/open-book'
import { waitShownRendered } from './helpers/render-window'
import { expectBlocked, getSaved, writeStorageFile } from './helpers/saved'
import {
  chooseSetting,
  expectChecked,
  openSettingsWithButton,
  openSettingsWithKey,
  readSettingsBytes,
  readSettingsFile,
  settingsDialog,
  settingsGroup,
  settingsRadio,
  writeSettingsFile
} from './helpers/settings'
import { canvasFilter, chooseTheme, expectThemeApplied, htmlTheme } from './helpers/themes'
import { fixtureHighlight, highlightSession, openBookAt, pageRect, screenshotRegion } from './helpers/text-highlighter'

const HIGHLIGHT_TEXT = 'highlight-text.pdf'
const NEWER_NOTE =
  "settings.json was made by a newer version of Book Reader. Changes here apply until you close the app and won't be saved."
const HELP_LINE = 'Japanese changes the colours and adds soft art to the Library. Pages stay as they are.'
const SAVED_FOR_SURE_MS = 1000

/** The tokens the palette table names, plus the new one. */
const TABLE_TOKENS = [...Object.keys(JAPANESE.light), '--art-opacity']

/** Which motif groups each theme shows (spec AC-6). */
const MOTIFS: Record<ThemeKey, string[]> = {
  light: ['fibres', 'hills', 'ring'],
  dark: ['waves', 'moon', 'asanoha'],
  sepia: ['dusk', 'branch', 'mist', 'petals']
}
const ALL_MOTIFS = [...MOTIFS.light, ...MOTIFS.dark, ...MOTIFS.sepia]

interface LayerFacts {
  count: number
  ariaHidden: string | null
  pointerEvents: string | null
  focusables: number
  opacity: string | null
  artOpacityToken: string
  motifs: Record<string, string>
  hasContentSiblingAfter: boolean
  insideReadingArea: boolean
  mainOverflowX: number | null
}

test.describe('Japanese look', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []
  const libraryFolders: LibraryFolderFixture[] = []
  const launch = async (options?: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> => {
    const launched = await launchApp(options)
    launches.push(launched)
    folders.push(launched.userDataDir)
    return launched
  }
  const session = highlightSession()
  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close({ keepUserData: true })
    launches.length = 0
    for (const folder of folders) await rm(folder, { recursive: true, force: true })
    folders.length = 0
    for (const fixture of libraryFolders) await fixture.remove()
    libraryFolders.length = 0
    await session.cleanup()
  })

  /** A user-data folder with settings.json written before the launch (none when `settings` is null). */
  async function seeded(settings: Record<string, unknown> | null): Promise<string> {
    const userDataDir = await makeUserDataDir()
    folders.push(userDataDir)
    if (settings !== null) await writeSettingsFile(userDataDir, settings)
    return userDataDir
  }

  /** Waits until settings.json on disk has `field` equal to `value`. */
  async function expectSaved(userDataDir: string, field: string, value: unknown) {
    await expect.poll(async () => (await readSettingsFile(userDataDir))?.[field], { timeout: 10_000 }).toBe(value)
  }

  /** Opens Settings, picks a look, closes the dialog. */
  async function chooseLook(window: Page, look: 'Classic' | 'Japanese') {
    await openSettingsWithKey(window)
    await chooseSetting(window, 'Look', look)
    await window.keyboard.press('Escape')
    await expect(settingsDialog(window)).toBeHidden()
    await expect.poll(() => htmlLook(window), { timeout: 2000 }).toBe(look.toLowerCase())
  }

  // Catches: a default of japanese, a look that is not read from the file (always classic), a
  // bad value that is not treated as Classic (or that drops the other settings), and a start-up
  // that rewrites the file.
  test('F033_AC1_startsClassicOrJapaneseFromTheSavedFile', async () => {
    test.setTimeout(240_000)
    const classicCases: Array<{ label: string; settings: Record<string, unknown> | null; theme: ThemeKey }> = [
      { label: 'no settings.json', settings: null, theme: 'light' },
      { label: 'no look field', settings: { schemaVersion: 1, theme: 'dark' }, theme: 'dark' },
      { label: 'look "zen"', settings: { schemaVersion: 1, theme: 'sepia', look: 'zen' }, theme: 'sepia' },
      { label: 'look 5', settings: { schemaVersion: 1, theme: 'dark', look: 5 }, theme: 'dark' }
    ]
    for (const { label, settings, theme } of classicCases) {
      const userDataDir = await seeded(settings)
      const before = await readSettingsBytes(userDataDir)
      const { window, app } = await launch({ userDataDir })
      await expect.poll(() => htmlLook(window), { message: `${label}: data-look` }).toBe('classic')
      // The other settings are kept, and every token has its Classic value.
      expect(await htmlTheme(window), `${label}: theme kept`).toBe(theme)
      const tokens = await rootTokens(window, [...Object.keys(CLASSIC[theme]), '--art-opacity'])
      for (const [name, value] of Object.entries(CLASSIC[theme])) {
        expect(tokens[name], `${label}: ${name}`).toBe(normToken(value))
      }
      expect(tokens['--art-opacity'], `${label}: --art-opacity is not defined`).toBe('')
      // The file is not rewritten by the start.
      await window.waitForTimeout(SAVED_FOR_SURE_MS)
      const after = await readSettingsBytes(userDataDir)
      if (before !== null) expect(after?.equals(before), `${label}: settings.json is byte-identical`).toBe(true)
      else expect((await readSettingsFile(userDataDir))?.['look'], `${label}: no look written`).toBeUndefined()
      await expectBlocked(app)
      await launches.pop()?.close({ keepUserData: true })
    }

    for (const theme of THEME_KEYS) {
      const userDataDir = await seeded({ schemaVersion: 1, theme, look: 'japanese' })
      const { window, app } = await launch({ userDataDir })
      await expect.poll(() => htmlLook(window), { message: `japanese ${theme}: data-look` }).toBe('japanese')
      expect(await htmlTheme(window)).toBe(theme)
      const bg = await rootTokens(window, ['--bg'])
      expect(bg['--bg'], `japanese ${theme}: --bg`).toBe(JAPANESE[theme]['--bg'])
      await expectBlocked(app)
      await launches.pop()?.close({ keepUserData: true })
    }
  })

  // Catches: a Look group that is missing or not a radio group, a choice that waits for a
  // restart, one that is not saved, arrows or Space that don't work, and a choice lost on restart.
  test('F033_AC2_lookRadiosKeyboardAndRestart', async () => {
    test.setTimeout(180_000)
    const first = await launch()
    const { window } = first
    await openSettingsWithButton(window)
    await expect(settingsGroup(window, 'Look'), 'the Look radio group').toBeVisible()
    await expect(settingsDialog(window).getByText(HELP_LINE, { exact: true })).toBeVisible()
    await expectChecked(window, 'Look', 'Classic')
    await expect(settingsRadio(window, 'Look', 'Japanese')).not.toBeChecked()

    // Arrow keys move the choice (and select it) at once.
    await settingsRadio(window, 'Look', 'Classic').focus()
    await window.keyboard.press('ArrowRight')
    await expect(settingsRadio(window, 'Look', 'Japanese')).toBeChecked()
    await expect(settingsRadio(window, 'Look', 'Classic')).not.toBeChecked()
    await expect.poll(() => htmlLook(window), { timeout: 2000 }).toBe('japanese')
    await expectSaved(first.userDataDir, 'look', 'japanese')
    await window.keyboard.press('ArrowLeft')
    await expectChecked(window, 'Look', 'Classic')
    await expect.poll(() => htmlLook(window), { timeout: 2000 }).toBe('classic')
    await expectSaved(first.userDataDir, 'look', 'classic')

    // Space selects the focused radio.
    await settingsRadio(window, 'Look', 'Japanese').focus()
    await window.keyboard.press('Space')
    await expectChecked(window, 'Look', 'Japanese')
    await expect.poll(() => htmlLook(window), { timeout: 2000 }).toBe('japanese')
    expect((await rootTokens(window, ['--bg']))['--bg']).toBe(JAPANESE.light['--bg'])
    await expectSaved(first.userDataDir, 'look', 'japanese')
    await first.close({ keepUserData: true })
    launches.pop()

    // Restart: still Japanese; back to Classic restores the Classic values.
    const second = await launch({ userDataDir: first.userDataDir })
    await expect.poll(() => htmlLook(second.window)).toBe('japanese')
    await openSettingsWithButton(second.window)
    await expectChecked(second.window, 'Look', 'Japanese')
    await expect(settingsRadio(second.window, 'Look', 'Classic')).not.toBeChecked()
    await chooseSetting(second.window, 'Look', 'Classic')
    await expect.poll(() => htmlLook(second.window), { timeout: 2000 }).toBe('classic')
    await expectSaved(second.userDataDir, 'look', 'classic')
    const tokens = await rootTokens(second.window, ['--bg', '--art-opacity'])
    expect(tokens['--bg']).toBe(CLASSIC.light['--bg'])
    expect(tokens['--art-opacity']).toBe('')
    await expectBlocked(second.app)
  })

  // Catches: a read-only settings file that blocks the choice, one that writes the file anyway
  // (data loss), and a missing read-only note.
  test('F033_AC2_newerSchemaLookIsSessionOnly', async () => {
    test.setTimeout(120_000)
    const userDataDir = await seeded({
      schemaVersion: 999,
      theme: 'light',
      defaultZoom: 'fit-spread',
      defaultDirection: 'ltr'
    })
    const before = await readSettingsBytes(userDataDir)
    expect(before).not.toBeNull()
    const launched = await launch({ userDataDir })
    const { window, app } = launched
    await openSettingsWithButton(window)
    await expect(settingsDialog(window).getByText(NEWER_NOTE, { exact: true })).toBeVisible()
    await expectChecked(window, 'Look', 'Classic')

    await chooseSetting(window, 'Look', 'Japanese')
    await expect.poll(() => htmlLook(window), { timeout: 2000 }).toBe('japanese')
    // The radios stay usable and the note stays.
    await expect(settingsRadio(window, 'Look', 'Classic')).toBeEnabled()
    await expect(settingsRadio(window, 'Look', 'Japanese')).toBeEnabled()
    await expect(settingsDialog(window).getByText(NEWER_NOTE, { exact: true })).toBeVisible()
    await expect.poll(async () => (await getSaved(window, 'settings')).readOnly, { timeout: 5000 }).toBe(true)
    await window.waitForTimeout(SAVED_FOR_SURE_MS)
    expect((await readSettingsBytes(userDataDir))?.equals(before ?? Buffer.alloc(0))).toBe(true)
    await expectBlocked(app)

    await launched.close({ keepUserData: true })
    launches.pop()
    expect((await readSettingsBytes(userDataDir))?.equals(before ?? Buffer.alloc(0))).toBe(true)
  })

  // Catches: a wrong palette value in a theme, a Classic value that changed, an --art-opacity that
  // is missing or above 0.15, a page filter / highlight / search token that follows the look, and
  // tokens that differ with a book open.
  test('F033_AC3_japanesePaletteEveryThemeAndLinkQuestion', async () => {
    test.setTimeout(300_000)
    const userDataDir = await seeded({ schemaVersion: 1, theme: 'light', look: 'japanese' })
    const { window, app } = await launch({ userDataDir })
    await expect.poll(() => htmlLook(window)).toBe('japanese')
    const names = [...TABLE_TOKENS, ...UNTOUCHED_TOKENS]

    const japaneseUntouched: Record<string, Record<string, string>> = {}
    async function checkJapanese(withBook: boolean) {
      for (const theme of THEME_KEYS) {
        await chooseTheme(window, THEME_LABEL[theme])
        await expectThemeApplied(window, THEME_LABEL[theme])
        await expect.poll(() => htmlLook(window)).toBe('japanese')
        const tokens = await rootTokens(window, names)
        for (const [name, value] of Object.entries(JAPANESE[theme])) {
          expect(tokens[name], `japanese ${theme} (book ${withBook}): ${name}`).toBe(normToken(value))
        }
        const opacity = Number(tokens['--art-opacity'])
        expect(opacity, `${theme}: --art-opacity above 0`).toBeGreaterThan(0)
        expect(opacity, `${theme}: --art-opacity at most 0.15`).toBeLessThanOrEqual(0.15)
        japaneseUntouched[theme] = Object.fromEntries(UNTOUCHED_TOKENS.map((n) => [n, tokens[n] ?? '']))
      }
    }
    await checkJapanese(false)
    expect(await openPath(window, generated('two-pages.pdf'))).toBe('opened')
    await waitShownRendered(window, 1)
    await checkJapanese(true)

    // Classic (the same book still open): every F-005 value, no --art-opacity, and the untouched
    // tokens equal the Japanese run's.
    await chooseLook(window, 'Classic')
    for (const theme of THEME_KEYS) {
      await chooseTheme(window, THEME_LABEL[theme])
      await expectThemeApplied(window, THEME_LABEL[theme])
      const tokens = await rootTokens(window, [...Object.keys(CLASSIC[theme]), '--art-opacity', ...UNTOUCHED_TOKENS])
      for (const [name, value] of Object.entries(CLASSIC[theme])) {
        expect(tokens[name], `classic ${theme}: ${name}`).toBe(normToken(value))
      }
      expect(tokens['--art-opacity'], `classic ${theme}: --art-opacity undefined`).toBe('')
      for (const name of UNTOUCHED_TOKENS) {
        expect(tokens[name], `${theme}: ${name} is the same in both looks`).toBe(japaneseUntouched[theme]?.[name])
      }
    }
    await expectBlocked(app)
  })

  // Catches: a link question view that doesn't get data-look (main fills it from the saved
  // settings), or one that has the look but not the tokens.
  test('F033_AC3_linkQuestionViewIsJapanese', async () => {
    test.setTimeout(180_000)
    const userDataDir = await seeded({ schemaVersion: 1, theme: 'sepia', look: 'japanese' })
    const launched = await launch({ userDataDir })
    const { app, window } = launched
    await stubOpenExternal(app)
    await openLinksBook(launched)
    await clickWebLink(launched)
    await expectDialogOpen(app, 'https://example.com/')
    await expectDialogDrawn(app)
    const view = await linkDialogRun<Record<string, string | null>>(app, tokensExpression(TABLE_TOKENS))
    expect(view['look'], 'data-look of the question view').toBe('japanese')
    expect(view['theme']).toBe('sepia')
    for (const [name, value] of Object.entries(JAPANESE.sepia)) {
      expect(normToken(view[name] ?? ''), `question view: ${name}`).toBe(normToken(value))
    }
    expect(Number(view['--art-opacity'])).toBeGreaterThan(0)
    await sendLinkDialogInput(app, 'click-cancel')
    expect(await htmlLook(window)).toBe('japanese')
    await expectBlocked(app)
  })

  // Catches: a Japanese look that changes the swatches, the saved names, the page filter or the
  // page pixels; art mounted in the reading view or under the Library over a book.
  test('F033_AC5_pagesAndHighlightsIdenticalInBothLooks', async () => {
    test.setTimeout(420_000)
    const path = generated(HIGHLIGHT_TEXT)
    // One highlight of each colour, on page 2.
    const s1 = { ...(await fixtureHighlight(1, 'S1')), color: 'sunny' }
    const s2 = { ...(await fixtureHighlight(2, 'S2')), color: 'mint' }
    const hand = (index: number, y: number, color: string) => ({
      ...sampleHighlight(index, 2),
      rects: [[54, y, 300, y + 11] as [number, number, number, number]],
      text: `Hand sentence ${index}`,
      color
    })
    const items = [s1, s2, hand(3, 300, 'sky'), hand(4, 250, 'pink'), hand(5, 200, 'lavender')]
    const launched = await session.launch({ saved: { book: path, items } })
    const { window, app } = launched
    await openBookAt(launched, path, { page: 2 })
    await expect.poll(async () => (await drawnHighlights(window, 2)).length, { timeout: 30_000 }).toBe(5)

    interface Capture {
      swatches: string[]
      names: string[]
      filter: string | null
      shot: Buffer
    }
    const artLayers = (): Promise<number> =>
      window.evaluate(`document.querySelectorAll('[data-art-layer]').length`) as Promise<number>

    async function capture(theme: ThemeKey): Promise<Capture> {
      await chooseTheme(window, THEME_LABEL[theme])
      await expectThemeApplied(window, THEME_LABEL[theme])
      await waitShownRendered(window, 2)
      await window.waitForTimeout(700) // the theme fade is over
      await window.mouse.move(2, 2)
      const swatches: string[] = []
      for (const color of COLORS) swatches.push(await highlightToken(window, color))
      const drawn = await drawnHighlights(window, 2)
      const names = drawn.map((entry) => `${entry.id}:${entry.color}`).sort()
      const filter = await canvasFilter(window, 2)
      // The page's own pixels: no page shadow (it differs by design between the looks, and the shadow of
      // the facing page falls onto this page's edge), and 2 px in from every edge (the clip is rounded
      // outwards, and the ring around the page is the reading background, which differs by design).
      const box = await pageRect(window, 2)
      await window.addStyleTag({ content: '[data-testid="spread-page"], [data-testid="window-page"] { box-shadow: none !important; }' })
      const shot = await screenshotRegion(window, {
        x: Math.ceil(box.x) + 2,
        y: Math.ceil(box.y) + 2,
        width: Math.floor(box.width) - 6,
        height: Math.floor(box.height) - 6
      })
      await window.evaluate(`document.querySelectorAll('style').forEach((el) => { if (el.textContent?.includes('box-shadow: none !important') && el.textContent.includes('spread-page')) el.remove() })`)
      // (d) no art layer while the book is shown, nor under the Library over it.
      expect(await artLayers(), `${theme}: no art layer with the book shown`).toBe(0)
      await window.keyboard.press('Control+l')
      await expect(libraryHeading(window)).toBeVisible()
      expect(await artLayers(), `${theme}: no art layer in the Library over the book`).toBe(0)
      await window.keyboard.press('Control+l')
      await expect(libraryHeading(window)).toHaveCount(0)
      await window.mouse.move(2, 2)
      return { swatches, names, filter, shot }
    }

    const classic = {} as Record<ThemeKey, Capture>
    for (const theme of THEME_KEYS) classic[theme] = await capture(theme)
    expect(new Set(classic.light.swatches).size, 'five different swatches').toBe(5)
    expect(classic.light.names).toHaveLength(5)
    expect(classic.light.names.map((n) => n.split(':')[1]).sort()).toEqual([...COLORS].sort())

    await chooseLook(window, 'Japanese')
    for (const theme of THEME_KEYS) {
      const japanese = await capture(theme)
      expect(japanese.swatches, `${theme}: swatch values unchanged`).toEqual(classic[theme].swatches)
      expect(japanese.names, `${theme}: saved colour names unchanged`).toEqual(classic[theme].names)
      expect(japanese.filter, `${theme}: canvas filter unchanged`).toBe(classic[theme].filter)
      expect(japanese.shot.equals(classic[theme].shot), `${theme}: the page box is pixel-identical in both looks`).toBe(true)
    }
    await expectBlocked(app)
  })

  /** A library folder with one book, settings.json for the look, and optionally a Recent card. */
  async function libraryUserData(look: 'classic' | 'japanese', withRecent: boolean): Promise<string> {
    const userDataDir = await makeUserDataDir()
    folders.push(userDataDir)
    const folder = await makeLibraryFolder({ 'a.pdf': generated(HIGHLIGHT_TEXT) })
    libraryFolders.push(folder)
    await writeSettingsFile(userDataDir, { schemaVersion: 1, look, libraryFolders: [folder.dir] })
    if (withRecent) {
      await writeStorageFile(
        userDataDir,
        'session.json',
        JSON.stringify({
          schemaVersion: 1,
          lastBook: null,
          recentBooks: [{ path: generated(HIGHLIGHT_TEXT), openedAt: '2026-11-20T10:00:00.000Z' }]
        })
      )
    }
    return userDataDir
  }

  /** Everything AC-6 reads from the art layer, in one call. */
  async function layerFacts(window: Page): Promise<LayerFacts> {
    return (await window.evaluate(`(() => {
      const layers = Array.from(document.querySelectorAll('[data-art-layer]'))
      const layer = layers[0]
      const main = document.querySelector('main[aria-label="Reading area"]')
      const motifs = {}
      if (layer) for (const g of layer.querySelectorAll('[data-art]')) motifs[g.getAttribute('data-art')] = getComputedStyle(g).display
      const content = layer ? layer.nextElementSibling : null
      return {
        count: layers.length,
        ariaHidden: layer ? layer.getAttribute('aria-hidden') : null,
        pointerEvents: layer ? getComputedStyle(layer).pointerEvents : null,
        focusables: layer ? layer.querySelectorAll('a, button, input, select, textarea, [tabindex]').length : -1,
        opacity: layer ? getComputedStyle(layer).opacity : null,
        artOpacityToken: getComputedStyle(document.documentElement).getPropertyValue('--art-opacity').trim(),
        motifs,
        hasContentSiblingAfter: !!content && content.textContent.trim().length > 0,
        insideReadingArea: !!(layer && main && main.contains(layer)),
        mainOverflowX: main ? main.scrollWidth - main.clientWidth : null
      }
    })()`)) as LayerFacts
  }

  async function expectArtFor(window: Page, theme: ThemeKey, where: string) {
    await chooseTheme(window, THEME_LABEL[theme])
    await expectThemeApplied(window, THEME_LABEL[theme])
    // Poll: the layer's opacity equals --art-opacity once the first 200 ms of the theme change are over.
    await expect
      .poll(
        async () => {
          const f = await layerFacts(window)
          return f.opacity !== null && Math.abs(Number(f.opacity) - Number(f.artOpacityToken)) < 0.001
        },
        { message: `${where} ${theme}: the layer's opacity equals --art-opacity`, timeout: 5000 }
      )
      .toBe(true)
    const facts = await layerFacts(window)
    expect(facts.count, `${where} ${theme}: exactly one art layer`).toBe(1)
    expect(facts.ariaHidden, `${where} ${theme}: aria-hidden`).toBe('true')
    expect(facts.pointerEvents, `${where} ${theme}: pointer-events`).toBe('none')
    expect(facts.focusables, `${where} ${theme}: no focusable element in the layer`).toBe(0)
    expect(facts.hasContentSiblingAfter, `${where} ${theme}: the content follows the layer as a sibling`).toBe(true)
    expect(facts.insideReadingArea, `${where} ${theme}: inside the reading area`).toBe(true)
    expect(Number(facts.artOpacityToken)).toBeGreaterThan(0)
    expect(Number(facts.artOpacityToken)).toBeLessThanOrEqual(0.15)
    expect(Object.keys(facts.motifs).sort(), `${where} ${theme}: the ten motif groups`).toEqual([...ALL_MOTIFS].sort())
    for (const motif of ALL_MOTIFS) {
      if (MOTIFS[theme].includes(motif)) expect(facts.motifs[motif], `${where} ${theme}: ${motif} is displayed`).not.toBe('none')
      else expect(facts.motifs[motif], `${where} ${theme}: ${motif} is hidden`).toBe('none')
    }
  }

  // Catches: art that is missing in one theme or in the empty state, two layers, a layer that
  // takes clicks or focus, one that isn't behind the content, a motif group shown in the wrong
  // theme, a layer that ignores --art-opacity, cards/pills that are see-through, art in Classic,
  // and art that makes the Library scroll sideways at 640 px.
  test('F033_AC6_libraryArtPerThemeAndEmptyState', async () => {
    test.setTimeout(420_000)
    const userDataDir = await libraryUserData('japanese', true)
    const launched = await launch({ userDataDir })
    const { window, app } = launched
    await expect(libraryHeading(window)).toBeVisible()
    await expect(recentCards(window)).toHaveCount(1)

    for (const theme of THEME_KEYS) {
      await expectArtFor(window, theme, 'Library')
      // Cards' cover boxes and folder pills: an opaque --surface-raised background (spec problem P1).
      const surface = (await window.evaluate(`(() => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = 'var(--surface-raised)'
        document.body.appendChild(probe)
        const want = getComputedStyle(probe).backgroundColor
        probe.remove()
        const bg = (el) => (el ? getComputedStyle(el).backgroundColor : null)
        return {
          want,
          card: bg(document.querySelector('[data-recent-books] [data-book-card] > span')),
          pill: bg(document.querySelector('ul[aria-label="Library folders"] li > div'))
        }
      })()`)) as { want: string; card: string | null; pill: string | null }
      expect(surface.want).toMatch(/^rgb\(/) // opaque
      expect(surface.card, `${theme}: Recent card background`).toBe(surface.want)
      expect(surface.pill, `${theme}: folder pill background`).toBe(surface.want)
    }

    // No sideways scrolling at 640 px and at a very wide window.
    for (const width of [640, 1600]) {
      await setContentSize(app, width, 800)
      await expectInnerSize(window, width, 800)
      await expect
        .poll(async () => (await layerFacts(window)).mainOverflowX, { message: `${width} px: no overflow` })
        .toBe(0)
      expect((await layerFacts(window)).count).toBe(1)
    }

    // Classic: no art layer.
    await chooseLook(window, 'Classic')
    expect((await layerFacts(window)).count, 'Classic: no art layer').toBe(0)
    await expectBlocked(app)
    await launches.pop()?.close({ keepUserData: true })

    // The empty state (no folder, no recent book) has the art too.
    const emptyDir = await seeded({ schemaVersion: 1, look: 'japanese' })
    const empty = await launch({ userDataDir: emptyDir })
    await expect(empty.window.getByText('Pick a book to start reading')).toBeVisible()
    for (const theme of THEME_KEYS) await expectArtFor(empty.window, theme, 'Empty state')
    await expectBlocked(empty.app)
  })

  // Catches: art that is fetched or animated (a request, an animation, a transition, also during
  // the theme fade), and art that stays visible under forced colours.
  test('F033_AC7_artIsLocalStaticAndHiddenUnderForcedColors', async () => {
    test.setTimeout(240_000)
    const userDataDir = await libraryUserData('japanese', true)
    const { window, app } = await launch({ userDataDir })
    await expect(libraryHeading(window)).toBeVisible()

    interface Motion {
      count: number
      animated: string[]
      transitioned: string[]
      fading: boolean
    }
    const motion = (): Promise<Motion> =>
      window.evaluate(`(() => {
        const nodes = Array.from(document.querySelectorAll('[data-art-layer], [data-art-layer] *'))
        return {
          count: nodes.length,
          animated: nodes.filter((n) => getComputedStyle(n).animationName !== 'none').map((n) => n.tagName),
          transitioned: nodes.filter((n) => getComputedStyle(n).transitionDuration !== '0s').map((n) => n.tagName),
          fading: document.documentElement.hasAttribute('data-theme-fading')
        }
      })()`) as Promise<Motion>

    for (const theme of THEME_KEYS) {
      await chooseTheme(window, THEME_LABEL[theme])
      await expectThemeApplied(window, THEME_LABEL[theme])
      const settled = await motion()
      expect(settled.count, `${theme}: the layer has elements`).toBeGreaterThan(10)
      expect(settled.animated, `${theme}: no animation`).toEqual([])
      expect(settled.transitioned, `${theme}: no transition`).toEqual([])
    }

    // Right after a theme change, while F-005's colour fade is on (spec problem P2).
    const during = (await window.evaluate(`(() => {
      const button = document.querySelector('header [role="group"][aria-label="Theme"] button[aria-label="Sepia"]')
      button.click()
      const nodes = Array.from(document.querySelectorAll('[data-art-layer], [data-art-layer] *'))
      return {
        fading: document.documentElement.hasAttribute('data-theme-fading'),
        count: nodes.length,
        transitioned: nodes.filter((n) => getComputedStyle(n).transitionDuration !== '0s').map((n) => n.tagName),
        animated: nodes.filter((n) => getComputedStyle(n).animationName !== 'none').map((n) => n.tagName)
      }
    })()`)) as Omit<Motion, never>
    expect(during.fading, 'the colour fade is on while the layer is read').toBe(true)
    expect(during.count).toBeGreaterThan(10)
    expect(during.transitioned, 'no transition on the art during the fade').toEqual([])
    expect(during.animated).toEqual([])

    // Forced colours: the layer is hidden.
    await window.emulateMedia({ forcedColors: 'active' })
    await expect
      .poll(() => window.evaluate(`getComputedStyle(document.querySelector('[data-art-layer]')).display`), {
        message: 'display of the art layer under forced colours'
      })
      .toBe('none')
    await window.emulateMedia({ forcedColors: 'none' })
    await expect
      .poll(() => window.evaluate(`getComputedStyle(document.querySelector('[data-art-layer]')).display`))
      .not.toBe('none')
    await expectBlocked(app)
  })
})
