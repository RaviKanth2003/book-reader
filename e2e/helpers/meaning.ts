// Helpers for F-036's e2e: the fixture book (written to a temporary folder by the helper itself, so the
// words are the one copy here), the popup and pill locators, selections by drag and by range, the test
// hooks, and the page-side calls. e2e code has no DOM types: page-side code is a string.
//
// The contract the builder must meet (the tests rely on it; nothing else about the markup is assumed):
//   the pill button         role button, name "Meaning", title "Meaning (D)" (or "Select up to 4 words")
//   the popup               role `region`, aria-label `Meaning of "<text>"`, no dialog role, no aria-modal
//   inside the popup        [data-testid="meaning-headword"]            the headword (bold)
//                           [data-testid="meaning-form-of"]             the `Form of "<base>"` line (absent when none)
//                           ol > li[data-testid="meaning-sense"]        one per sense shown, numbered by the <ol>
//                           [data-testid="meaning-pos"] / "meaning-gloss" / "meaning-example"   inside a sense
//                           [data-testid="meaning-credit"]              the text `WordNet`
//                           a button "Show more" (when shown), a button or link "Search the web", a button "Close"
//   renderer test hook      window.__bookReaderTest.meaning.state(): { open: boolean; rect: {x,y,width,height} | null;
//                           shownMs: number | null }   shownMs: ms from the key press or button click to the popup
//                           being in the page (performance.now() in the renderer); null while none was shown
//   main test hook          __bookReaderMainTest.meaningOpens(): number   times the index file was opened
//                           __bookReaderMainTest.setMeaningUnreadable(on: boolean): void   the index path is unreadable
import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { MainTestHook } from '../../src/shared/e2e'
import type { Box } from './book-spread'
import { domSelectionText, dragAcross, dragBetween, getHighlightSelection, waitTextBoxes } from './text-highlighter'

export const MEANING_FILE = 'meaning-words.pdf'
export const MEANING_TOO_MANY = 'Select up to 4 words'
export const MEANING_UNREADABLE = "The dictionary couldn't be read."
export const noEntryText = (text: string): string => `No entry for "${text}" in the built-in dictionary.`
export const GOOGLE = 'https://www.google.com/search?q='

/** Page 2's lines, top to bottom (baseline 560, step 36). The first `run` is on line 1; `Run` is capital on line 2. */
export const PAGE2_LINES = [
  'We run every day',
  'Run the program again',
  'The children walked home',
  'He was running late',
  'A strange florbish appears',
  'Please look up the answer',
  'Call 12345 today',
  'A xylophone sounds bright',
  'Electroencephalographically Overintellectualization',
  'Counterrevolutionaries Institutionalization',
  'alpha bravo charlie delta echo foxtrot'
]
/** Page 3's one line, near the bottom (baseline 60): no room below a word on it. */
export const PAGE3_LINES = ['The very last word is run']
export const LONG_FIRST = 'Electroencephalographically Overintellectualization'
export const LONG_LAST = 'Counterrevolutionaries Institutionalization'

/** Writes the fixture (4 pages, 432 x 648 pt, Helvetica 11 pt; page 1 "Cover", page 4 "End") and returns its path. */
export async function writeMeaningBook(): Promise<{ path: string; folder: string }> {
  const folder = await mkdtemp(join(tmpdir(), 'book-reader-meaning-'))
  await mkdir(folder, { recursive: true })
  const doc = await PDFDocument.create({ updateMetadata: false })
  doc.setTitle('Meaning words')
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const pages = [1, 2, 3, 4].map(() => doc.addPage([432, 648]))
  pages[0].drawText('Cover', { x: 54, y: 576, size: 18, font })
  PAGE2_LINES.forEach((text, i) => pages[1].drawText(text, { x: 54, y: 560 - 36 * i, size: 11, font }))
  PAGE3_LINES.forEach((text) => pages[2].drawText(text, { x: 54, y: 60, size: 11, font }))
  pages[3].drawText('End', { x: 54, y: 576, size: 18, font })
  const path = join(folder, MEANING_FILE)
  await writeFile(path, await doc.save())
  return { path, folder }
}

// ---- locators ------------------------------------------------------------------------------

export const meaningButton = (window: Page): Locator => window.getByRole('button', { name: 'Meaning', exact: true })
export const popupOf = (window: Page): Locator => window.getByRole('region', { name: /^Meaning of / })
export const headword = (window: Page): Locator => popupOf(window).getByTestId('meaning-headword')
export const formOfLine = (window: Page): Locator => popupOf(window).getByTestId('meaning-form-of')
export const senseItems = (window: Page): Locator => popupOf(window).locator('ol > li[data-testid="meaning-sense"]')
export const showMore = (window: Page): Locator => popupOf(window).getByRole('button', { name: 'Show more', exact: true })
export const searchLink = (window: Page): Locator =>
  popupOf(window).locator('button, a').filter({ hasText: /^Search the web$/ })
export const closeButton = (window: Page): Locator => popupOf(window).getByRole('button', { name: 'Close', exact: true })

// ---- hooks ---------------------------------------------------------------------------------

export interface MeaningHookState {
  open: boolean
  rect: { x: number; y: number; width: number; height: number } | null
  shownMs: number | null
}
type RendererHost = { __bookReaderTest: { meaning: { state(): MeaningHookState } } }
type MeaningMainHook = MainTestHook & { meaningOpens(): number; setMeaningUnreadable(on: boolean): void }

export function meaningState(window: Page): Promise<MeaningHookState> {
  return window.evaluate(() => (globalThis as unknown as RendererHost).__bookReaderTest.meaning.state())
}

export function meaningOpens(app: ElectronApplication): Promise<number> {
  return app.evaluate(() =>
    (globalThis as unknown as { __bookReaderMainTest: MeaningMainHook }).__bookReaderMainTest.meaningOpens()
  )
}

export async function setMeaningUnreadable(app: ElectronApplication, on: boolean): Promise<void> {
  await app.evaluate((_electron, value) => {
    ;(globalThis as unknown as { __bookReaderMainTest: MeaningMainHook }).__bookReaderMainTest.setMeaningUnreadable(value)
  }, on)
}

/** Calls the preload's `lookupMeaning` from page script, as a page (or a compromised one) would. */
export function pageLookup(window: Page, ...args: unknown[]): Promise<{ ok: unknown } | { rejected: true }> {
  return window.evaluate(async (callArgs) => {
    try {
      const api = (globalThis as unknown as { bookReader: { lookupMeaning(...a: unknown[]): Promise<unknown> } }).bookReader
      return { ok: await api.lookupMeaning(...callArgs) }
    } catch {
      return { rejected: true as const }
    }
  }, args)
}

// ---- selecting -----------------------------------------------------------------------------

const normalize = (text: string): string => text.replace(/\u00AD/g, '').replace(/\s+/g, ' ').trim()

/** Drags across the first occurrence of `text` on `page` (a real mouse drag); returns the selected text (normalized). */
export async function selectByDrag(window: Page, page: number, text: string): Promise<string> {
  const boxes = await waitTextBoxes(window, page, text)
  await dragAcross(window, page, boxes)
  return settledSelection(window, text)
}

/** Drags from the first word of `first` (page `page`) to the end of `last`: a selection over two lines. */
export async function selectAcrossLines(window: Page, page: number, first: string, last: string): Promise<string> {
  const from = await waitTextBoxes(window, page, first)
  const to = await waitTextBoxes(window, page, last)
  await dragBetween(window, { page, box: from[0] }, { page, box: to[to.length - 1] })
  return settledSelection(window, last)
}

async function settledSelection(window: Page, expectedTail: string): Promise<string> {
  await expect
    .poll(async () => (await getHighlightSelection(window)).selection, { message: 'a text selection after the drag' })
    .toBe('text')
  const selected = normalize(await domSelectionText(window))
  expect(selected, 'the drag selected the words').toContain(expectedTail.split(' ').slice(-1)[0])
  return selected
}

/** Selects `text` (inside one text-layer span of `page`) with the selection API: no pointer event, no click away. */
export async function selectByRange(window: Page, page: number, text: string): Promise<string> {
  const found = (await window.evaluate(`(() => {
    const layer = document.querySelector('[data-page="${page}"] .textLayer')
    if (!layer) return false
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = (node.textContent || '').indexOf(${JSON.stringify(text)})
      if (at < 0) continue
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + ${JSON.stringify(text)}.length)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      return true
    }
    return false
  })()`)) as boolean
  expect(found, `"${text}" is in page ${page}'s text layer`).toBe(true)
  await expect.poll(async () => (await getHighlightSelection(window)).selection, { message: 'a text selection after selectByRange' }).toBe('text')
  return normalize(await domSelectionText(window))
}

/** The DOM selection's rectangles in window coordinates (one per line box). */
export async function selectionRects(window: Page): Promise<Box[]> {
  return (await window.evaluate(`(() => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return []
    return Array.from(selection.getRangeAt(0).getClientRects()).filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }))
  })()`)) as Box[]
}

export const intersects = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** What has focus: tag, aria-label and text, for "focus did not move" checks. */
export function activeElementKey(window: Page): Promise<string> {
  return window.evaluate(`(() => {
    const el = document.activeElement
    if (!el) return 'none'
    return [el.tagName, el.getAttribute('aria-label') || '', el.getAttribute('data-testid') || '', (el.textContent || '').slice(0, 20)].join('|')
  })()`) as Promise<string>
}

/** Marks the popup element, so a later check can tell whether the same element is still there. */
export async function markPopup(window: Page): Promise<void> {
  await popupOf(window).evaluate((el) => el.setAttribute('data-e2e-mark', 'same'))
}
export async function popupIsMarked(window: Page): Promise<boolean> {
  return (await window.locator('[data-e2e-mark="same"]').count()) === 1
}
