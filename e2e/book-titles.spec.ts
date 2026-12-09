// F-027: book titles on the cards, in the Recent list, in the toolbar and in the window title.
// Fixtures: rtl.pdf and cjk.pdf (titled by the generator), one-page.pdf (untitled), corrupt.pdf and
// password.pdf; PDFs whose Info Title is set in the test (`makeTitledPdf`): "bad-title" (a producer
// string), a 120-character title, and one titled literally "unread".
// e2e code has no DOM types: page-side code is a string.
import { expect, test, type Page } from '@playwright/test'
import { copyFile, mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generated } from './helpers/fixtures'
import { logText } from './helpers/launch'
import {
  addFolderFromEmpty,
  bookCard,
  bookKey,
  cardText,
  cardTexts,
  libraryScope,
  libraryReads,
  libraryState,
  recentCard,
  rescanButton,
  waitForAllCovers
} from './helpers/library'
import { watchLoadingIndicator, loadingSeen, nativeTitle, openPath, setReadDelay, toastTexts } from './helpers/open-book'
import { copyToTemp } from './helpers/reopen'
import { expectBlocked } from './helpers/saved'
import { makeTitledPdf, readTitlesFile } from './helpers/titles'

const ONE = generated('one-page.pdf')
const RTL = generated('rtl.pdf')
const CJK = generated('cjk.pdf')
const RTL_TITLE = 'ספר בדיקה'
const CJK_TITLE = '中文测试书'
const BAD_TITLE = 'Microsoft Word - report.docx'

/** A 120-character title made of words, so it wraps onto more than two lines in a 140 px card. */
const LONG_TITLE = 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim'
  .slice(0, 120)
  .trimEnd()
  .padEnd(120, 'x')

const scope = libraryScope()
const tempDirs: string[] = []
test.afterEach(async () => {
  await scope.cleanup()
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true })
  tempDirs.length = 0
})

/** A new temp folder (removed after the test) holding `name` with `title` as its Info Title. */
async function titledSource(name: string, title: string | null): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-titled-'))
  tempDirs.push(dir)
  const path = join(dir, name)
  await makeTitledPdf(path, title, name)
  return path
}

async function tempCopy(source: string, name: string): Promise<string> {
  const copy = await copyToTemp(source, name)
  tempDirs.push(copy.dir)
  return copy.path
}

/** Waits until `titles.json` holds an entry for `path`'s key, and returns it. */
async function savedEntry(userDataDir: string, path: string, timeout = 10_000) {
  const key = bookKey(path)
  await expect
    .poll(async () => (await readTitlesFile(userDataDir))?.titles[key] !== undefined, { timeout })
    .toBe(true)
  return (await readTitlesFile(userDataDir))?.titles[key]
}

interface CardMeasure {
  text: string
  tooltip: string | null
  dir: string | null
  cardWidth: number
  cardHeight: number
  titleHeight: number
  titleScrollHeight: number
  lineHeight: number
  lineClamp: string
  /** Every element inside the card (and the card) whose content is wider than its box. */
  overflowing: string[]
}

/** Measures the card of file `<stem>.pdf` in "All books": its title element is the one holding the title text. */
async function measureCard(window: Page, stem: string): Promise<CardMeasure> {
  return (await window.evaluate(`(() => {
    const card = document.querySelector('[data-book-card][data-file-stem=${JSON.stringify(stem)}]:not([data-recent-books] [data-book-card])')
    if (!card) throw new Error('no card for ' + ${JSON.stringify(stem)})
    const label = (card.getAttribute('aria-label') || card.textContent || '').trim()
      .replace(/\\s*(Damaged|Password-protected|Not a PDF|Can't be read)\\s*$/, '')
    const all = [card, ...card.querySelectorAll('*')]
    const titleEl = all.find((el) => el.children.length === 0 && (el.textContent || '').trim() === label)
    if (!titleEl) throw new Error('no element holds the title text: ' + label)
    const style = getComputedStyle(titleEl)
    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2
    return {
      text: label,
      tooltip: card.getAttribute('title') || (card.querySelector('[title]') || {getAttribute(){return null}}).getAttribute('title'),
      dir: titleEl.getAttribute('dir'),
      cardWidth: card.getBoundingClientRect().width,
      cardHeight: card.getBoundingClientRect().height,
      titleHeight: titleEl.getBoundingClientRect().height,
      titleScrollHeight: titleEl.scrollHeight,
      lineHeight,
      lineClamp: style.webkitLineClamp || style.getPropertyValue('-webkit-line-clamp'),
      overflowing: all.filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
        .map((el) => el.tagName + ':' + (el.textContent || '').slice(0, 20))
    }
  })()`)) as CardMeasure
}

/** Forces the library grids to 140 px columns (the spec's column), whatever the window width. */
async function useNarrowColumns(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    const style = document.createElement('style')
    style.textContent = '[class*="grid-cols"] { grid-template-columns: repeat(auto-fill, 140px) !important; }'
    document.head.appendChild(style)
  })()`)
}

test.describe('book titles', () => {
  test('F027_AC1_cardsShowTitlesAndTooltips', async () => {
    test.setTimeout(120_000)
    const bad = await titledSource('bad-title.pdf', BAD_TITLE)
    const rows: Array<{ file: string; title: string }> = [
      { file: 'rtl.pdf', title: RTL_TITLE },
      { file: 'cjk.pdf', title: CJK_TITLE },
      { file: 'Build+Your+API+with+Spring.pdf', title: 'Build Your API with Spring' },
      { file: 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf', title: 'Dr Walpola Rahula What the Buddha Taught' },
      { file: 'bad-title.pdf', title: 'bad-title' }
    ]
    const folder = await scope.folder({
      'rtl.pdf': RTL,
      'cjk.pdf': CJK,
      'Build+Your+API+with+Spring.pdf': ONE,
      'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf': ONE,
      'bad-title.pdf': bad
    })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)

    // one table row per card: the hook's title, the card's text and its tooltip
    const books = (await libraryState(window)).books
    expect(books).toHaveLength(rows.length)
    for (const row of rows) {
      const stem = row.file.replace(/\.pdf$/i, '')
      expect(books.find((b) => b.fileName === row.file)?.title, `${row.file}: libraryState title`).toBe(row.title)
      const card = bookCard(window, stem)
      await expect(card, row.file).toHaveCount(1)
      expect(await cardText(card), `${row.file}: card text`).toBe(row.title)
      // the tooltip is the full file name with .pdf
      expect((await measureCard(window, stem)).tooltip, `${row.file}: tooltip`).toBe(row.file)
    }
    expect([...(await cardTexts(window))].sort()).toEqual(rows.map((r) => r.title).sort())

    // the Recent card of an opened book shows the same title
    await bookCard(window, 'rtl').click()
    await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    await expect(recentCard(window, 'rtl')).toHaveCount(1)
    expect(await cardText(recentCard(window, 'rtl'))).toBe(RTL_TITLE)
    expect((await libraryState(window)).recent.find((r) => r.fileName === 'rtl.pdf')?.title).toBe(RTL_TITLE)
    await expectBlocked(app, 0)
  })

  test('F027_AC3_longTitlesClampTwoLines', async () => {
    test.setTimeout(120_000)
    expect(LONG_TITLE).toHaveLength(120)
    const longTitled = await titledSource('long-title.pdf', LONG_TITLE)
    // 96 characters + ".pdf" = a 100-character file name, made of words (underscores become spaces)
    const longStem = 'alpha_bravo_charlie_delta_echo_foxtrot_golf_hotel_india_juliet_kilo_lima_mike_november_oscar'
      .slice(0, 96)
      .replace(/_$/, 'x')
      .padEnd(96, 'z')
    expect(`${longStem}.pdf`).toHaveLength(100)
    const folder = await scope.folder({
      'long-title.pdf': longTitled,
      [`${longStem}.pdf`]: ONE,
      'rtl.pdf': RTL,
      'short.pdf': ONE
    })
    const { app, window } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)
    await useNarrowColumns(window)
    await expect.poll(async () => Math.round((await measureCard(window, 'short')).cardWidth)).toBe(140)

    const short = await measureCard(window, 'short')
    expect(short.text).toBe('short')
    for (const stem of ['long-title', longStem]) {
      const m = await measureCard(window, stem)
      const label = `${stem.slice(0, 20)}…`
      // at most two lines, clamped (the browser draws the "…" of -webkit-line-clamp)
      expect(m.titleHeight, `${label}: at most two lines`).toBeLessThanOrEqual(m.lineHeight * 2 + 1)
      expect(m.lineClamp, `${label}: two-line clamp`).toBe('2')
      expect(m.titleScrollHeight, `${label}: the text is longer than the box (clamped)`).toBeGreaterThan(m.titleHeight + 1)
      // the card keeps its height, and no card text overflows its box
      expect(m.cardHeight, `${label}: card height as a one-line card`).toBeCloseTo(short.cardHeight, 0)
      expect(m.overflowing, `${label}: nothing overflows`).toEqual([])
      // the tooltip holds the full file name
      expect(m.tooltip, `${label}: tooltip`).toBe(stem === 'long-title' ? 'long-title.pdf' : `${longStem}.pdf`)
    }
    expect((await measureCard(window, 'long-title')).text).toBe(LONG_TITLE)
    expect((await measureCard(window, longStem)).text).toBe(longStem.replaceAll('_', ' '))
    expect((await measureCard(window, 'short')).overflowing).toEqual([])

    // right-to-left text takes its direction from its letters
    const rtl = await measureCard(window, 'rtl')
    expect(rtl.text).toBe(RTL_TITLE)
    expect(rtl.dir).toBe('auto')
    expect(rtl.overflowing).toEqual([])
    await expectBlocked(app, 0)
  })

  test('F027_AC4_unreadThenTitleInSameBox', async () => {
    test.setTimeout(120_000)
    const titled = await titledSource('plain_name_book.pdf', 'The Real Title')
    const literally = await titledSource('literally_unread.pdf', 'unread')
    const folder = await scope.folder({
      'a_first.pdf': ONE,
      'b_second.pdf': ONE,
      'c_third.pdf': ONE,
      'plain_name_book.pdf': titled,
      'literally_unread.pdf': literally
    })
    const { app, window } = await scope.launch()
    // record text and box of two cards in every frame from now on
    await window.evaluate(`(() => {
      window.__titleLog = {}
      const stems = ['plain_name_book', 'literally_unread']
      const sample = () => {
        for (const stem of stems) {
          const card = document.querySelector('[data-book-card][data-file-stem="' + stem + '"]:not([data-recent-books] [data-book-card])')
          if (!card) continue
          const label = (card.getAttribute('aria-label') || card.textContent || '').trim()
          const all = [card, ...card.querySelectorAll('*')]
          const titleEl = all.find((el) => el.children.length === 0 && (el.textContent || '').trim() === label)
          const box = (titleEl || card).getBoundingClientRect()
          const outer = card.getBoundingClientRect()
          const overflow = all.some((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
          const entry = { text: label, titleW: box.width, titleH: box.height, cardW: outer.width, cardH: outer.height, overflow }
          const list = (window.__titleLog[stem] = window.__titleLog[stem] || [])
          const last = list[list.length - 1]
          if (!last || JSON.stringify(last) !== JSON.stringify(entry)) list.push(entry)
        }
        requestAnimationFrame(sample)
      }
      sample()
    })()`)
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)
    await window.waitForTimeout(300)

    const log = (await window.evaluate(`window.__titleLog`)) as Record<
      string,
      Array<{ text: string; titleW: number; titleH: number; cardW: number; cardH: number; overflow: boolean }>
    >
    const plain = log['plain_name_book'] ?? []
    expect(plain.length, 'the card showed two states').toBeGreaterThanOrEqual(2)
    // first the cleaned file name, then the title
    expect(plain[0]?.text).toBe('plain name book')
    expect(plain[plain.length - 1]?.text).toBe('The Real Title')
    // the text changed inside the same box: the sizes never changed and nothing overflowed
    for (const entry of plain) {
      expect(entry.titleW).toBeCloseTo(plain[0]?.titleW ?? 0, 0)
      expect(entry.titleH).toBeCloseTo(plain[0]?.titleH ?? 0, 0)
      expect(entry.cardW).toBeCloseTo(plain[0]?.cardW ?? 0, 0)
      expect(entry.cardH).toBeCloseTo(plain[0]?.cardH ?? 0, 0)
      expect(entry.overflow).toBe(false)
    }

    // a PDF titled literally "unread" shows "unread" once read (not the cleaned file name)
    const unread = log['literally_unread'] ?? []
    expect(unread[0]?.text).toBe('literally unread')
    expect(unread[unread.length - 1]?.text).toBe('unread')
    expect(await cardText(bookCard(window, 'literally_unread'))).toBe('unread')
    await expectBlocked(app, 0)
  })

  test('F027_AC5_errorCardsUseFileNameAndLogHasNoTitles', async () => {
    test.setTimeout(120_000)
    const bad = await titledSource('bad-title.pdf', BAD_TITLE)
    const longTitled = await titledSource('long-title.pdf', LONG_TITLE)
    const folder = await scope.folder({
      'corrupt.pdf': generated('corrupt.pdf'),
      'password.pdf': generated('password.pdf'),
      'rtl.pdf': RTL,
      'bad-title.pdf': bad,
      'long-title.pdf': longTitled
    })
    const launched = await scope.launch()
    const { app, window, userDataDir } = launched
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)

    // error cards: the cleaned file name with F-011's error cover
    expect(await cardText(bookCard(window, 'corrupt'))).toBe('corrupt')
    expect(await cardText(bookCard(window, 'password'))).toBe('password')
    await expect(bookCard(window, 'corrupt')).toHaveAttribute('data-cover', 'damaged')
    await expect(bookCard(window, 'password')).toHaveAttribute('data-cover', 'password')

    // open the titled books too, so the titles pass through every code path
    for (const stem of ['rtl', 'bad-title', 'long-title']) {
      await bookCard(window, stem).click()
      await expect.poll(async () => (await libraryState(window)).shown).toBe(false)
      await window.keyboard.press('Control+l')
      await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    }
    // the cache has the good books and nothing for the damaged ones
    await savedEntry(userDataDir, folder.path('rtl.pdf'))
    await savedEntry(userDataDir, folder.path('long-title.pdf'))
    const titles = (await readTitlesFile(userDataDir))?.titles ?? {}
    expect(titles[bookKey(folder.path('corrupt.pdf'))]).toBeUndefined()
    expect(titles[bookKey(folder.path('password.pdf'))]).toBeUndefined()
    expect(titles[bookKey(folder.path('rtl.pdf'))]?.title).toBe(RTL_TITLE)

    // after all steps (and a clean quit) main.log holds no title and no metadata text
    await launched.close({ keepUserData: true })
    const log = await logText(launched)
    expect(log.length, 'the log has lines').toBeGreaterThan(0)
    for (const secret of [RTL_TITLE, BAD_TITLE, LONG_TITLE, 'Microsoft Word', 'Lorem ipsum']) {
      expect(log, `the log holds "${secret.slice(0, 15)}"`).not.toContain(secret)
    }
  })

  test('F027_AC6_replacedFileShowsNewTitle', async () => {
    test.setTimeout(120_000)
    const bad = await titledSource('bad-title.pdf', BAD_TITLE)
    const folder = await scope.folder({ 'two-pages.pdf': generated('two-pages.pdf') })
    const target = folder.path('two-pages.pdf')
    const key = bookKey(target)
    const stampOf = async (): Promise<string> => {
      const info = await stat(target)
      return `${info.size}-${Math.floor(info.mtimeMs)}`
    }
    const { app, window, userDataDir } = await scope.launch()
    await addFolderFromEmpty(app, window, folder.dir)
    await waitForAllCovers(window)
    expect(await cardText(bookCard(window, 'two-pages'))).toBe('two-pages')
    const first = await savedEntry(userDataDir, target)
    expect(first).toEqual({ stamp: await stampOf(), title: null })
    const oldStamps = [first?.stamp]

    // replaced by a book with a producer-string title: new stamp, new raw title saved, old entry gone
    await folder.put('two-pages.pdf', bad)
    await rescanButton(window).click()
    await expect
      .poll(async () => (await readTitlesFile(userDataDir))?.titles[key]?.title, { timeout: 15_000 })
      .toBe(BAD_TITLE)
    // the file name is still what the card shows (the rule rejects the producer string)
    expect(await cardText(bookCard(window, 'two-pages'))).toBe('two-pages')

    // replaced again by a book with a real title: the card shows it
    const stamp1 = await stampOf()
    oldStamps.push(stamp1)
    await folder.put('two-pages.pdf', RTL)
    await rescanButton(window).click()
    await expect.poll(() => cardText(bookCard(window, 'two-pages')), { timeout: 15_000 }).toBe(RTL_TITLE)
    const last = (await readTitlesFile(userDataDir))?.titles[key]
    expect(last).toEqual({ stamp: await stampOf(), title: RTL_TITLE })
    // titles.json holds no entry with an old stamp, and one entry only for this book
    const entries = Object.values((await readTitlesFile(userDataDir))?.titles ?? {})
    for (const old of oldStamps) expect(entries.map((e) => e.stamp)).not.toContain(old)
    expect(Object.keys((await readTitlesFile(userDataDir))?.titles ?? {})).toEqual([key])
    await expectBlocked(app, 0)
  })

  test('F027_AC7_titlesShownAfterRestart', async () => {
    test.setTimeout(150_000)
    const folder = await scope.folder({ 'rtl.pdf': RTL, 'cjk.pdf': CJK, 'one_page.pdf': ONE })
    const expected = new Map([
      ['rtl.pdf', RTL_TITLE],
      ['cjk.pdf', CJK_TITLE],
      ['one_page.pdf', 'one page']
    ])
    const first = await scope.launch()
    await addFolderFromEmpty(first.app, first.window, folder.dir)
    await waitForAllCovers(first.window)
    await savedEntry(first.userDataDir, folder.path('rtl.pdf'))
    await savedEntry(first.userDataDir, folder.path('cjk.pdf'))
    await savedEntry(first.userDataDir, folder.path('one_page.pdf'))
    await first.close({ keepUserData: true })

    // a restart: every title within 1 s of the library being shown, and no book read
    const second = await scope.launch({ userDataDir: first.userDataDir })
    await expect.poll(async () => (await libraryState(second.window)).shown, { timeout: 15_000 }).toBe(true)
    await expect
      .poll(
        async () =>
          Object.fromEntries((await libraryState(second.window)).books.map((b) => [b.fileName, b.title])),
        { timeout: 1000, intervals: [25, 50, 100] }
      )
      .toEqual(Object.fromEntries(expected))
    expect(await libraryReads(second.app)).toBe(0)
    await expectBlocked(second.app, 0)
  })

  test('F027_AC8_bookOutsideFoldersSavesTitle', async () => {
    test.setTimeout(120_000)
    const rtlCopy = await tempCopy(RTL, 'outside_rtl.pdf')
    const plainCopy = await tempCopy(ONE, 'outside_plain.pdf')
    const { app, window, userDataDir } = await scope.launch()

    expect(await openPath(window, rtlCopy)).toBe('opened')
    // titles.json gets the entry for the book's stamp
    const info = await stat(rtlCopy)
    const entry = await savedEntry(userDataDir, rtlCopy)
    expect(entry).toEqual({ stamp: `${info.size}-${Math.floor(info.mtimeMs)}`, title: RTL_TITLE })

    expect(await openPath(window, plainCopy)).toBe('opened')
    await window.keyboard.press('Control+l')
    await expect.poll(async () => (await libraryState(window)).shown).toBe(true)
    // the Recent cards: the title from the open document, and the cleaned file name for the untitled one
    await expect.poll(() => cardText(recentCard(window, 'outside_rtl')), { timeout: 10_000 }).toBe(RTL_TITLE)
    await expect.poll(() => cardText(recentCard(window, 'outside_plain')), { timeout: 10_000 }).toBe('outside plain')
    await expectBlocked(app, 0)
  })

  test('F027_AC9_windowToolbarLoadingAndError', async () => {
    test.setTimeout(120_000)
    const bad = await tempCopy(await titledSource('bad-title.pdf', BAD_TITLE), 'bad-title.pdf')
    const rtl = await tempCopy(RTL, 'rtl.pdf')
    const corrupt = await tempCopy(generated('corrupt.pdf'), 'corrupt.pdf')
    const { app, window } = await scope.launch()
    const toolbarTitle = window.getByRole('heading', { level: 1 })

    expect(await openPath(window, bad)).toBe('opened')
    await expect.poll(() => nativeTitle(app)).toBe('bad-title — Book Reader')
    expect(await window.title()).toBe('bad-title — Book Reader')
    await expect(toolbarTitle).toHaveText('bad-title')

    expect(await openPath(window, rtl)).toBe('opened')
    await expect.poll(() => nativeTitle(app)).toBe(`${RTL_TITLE} — Book Reader`)
    await expect(toolbarTitle).toHaveText(RTL_TITLE)

    // the loading indicator names the real file, not the title
    await watchLoadingIndicator(window)
    await setReadDelay(app, 1500)
    const reopened = await copyFileTo(rtl, 'rtl2.pdf')
    expect(await openPath(window, reopened)).toBe('opened')
    const seen = await loadingSeen(window)
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.some((text) => text.includes('rtl2.pdf'))).toBe(true)
    expect(seen.some((text) => text.includes(RTL_TITLE))).toBe(false)

    // the error for a damaged book names the file as well
    await setReadDelay(app, 0)
    expect(await openPath(window, corrupt)).toBe('failed')
    await expect
      .poll(() => toastTexts(window))
      .toContain(`"corrupt.pdf" is damaged and can't be opened.`)
    await expectBlocked(app, 0)
  })
})

/** A copy of `source` next to it, under `name` (the test hook allows .pdf files in the temp folder). */
async function copyFileTo(source: string, name: string): Promise<string> {
  const target = join(source, '..', name)
  await copyFile(source, target)
  return target
}

