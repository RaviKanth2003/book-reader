// Helpers for F-019's e2e: the OCR hooks, the cache folder, the status chip, accuracy checks.
// e2e code has no DOM types: page-side code is a string, or a function that reads the page
// through globalThis.
import { expect, type Page } from '@playwright/test'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BookReaderTestHook } from '../../src/shared/e2e'
import type { OcrPage } from '../../src/shared/ipc'
import { normalizeText } from '../../src/renderer/src/lib/search-text'
import { keyOf } from './highlights-file'
import { logLines, storageFolder, type LaunchedApp } from './launch'
import { canvasLog, logMark } from './render-window'
import { expectShown } from './book-spread'

type HookHost = { __bookReaderTest: BookReaderTestHook }
export type OcrState = ReturnType<BookReaderTestHook['ocrState']>

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** `__bookReaderTest.ocrState()`. */
export function ocrState(window: Page): Promise<OcrState> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.ocrState())
}

/** `__bookReaderTest.forceOcr(pages)`. */
export function forceOcr(window: Page, pages: number[]): Promise<void> {
  return window.evaluate(
    (list) => (globalThis as unknown as HookHost).__bookReaderTest.forceOcr(list),
    pages
  )
}

/** `__bookReaderTest.getOcrPage(page)`. */
export function getOcrPage(window: Page, page: number): Promise<OcrPage | null> {
  return window.evaluate(
    (n) => (globalThis as unknown as HookHost).__bookReaderTest.getOcrPage(n),
    page
  )
}

/** `__bookReaderTest.setOcrFailure(failure)`. */
export function setOcrFailure(window: Page, failure: { engine?: boolean; page?: number }): Promise<void> {
  return window.evaluate(
    (f) => (globalThis as unknown as HookHost).__bookReaderTest.setOcrFailure(f),
    failure
  )
}

/** `__bookReaderTest.holdOcr(on)`. */
export function holdOcr(window: Page, on: boolean): Promise<void> {
  return window.evaluate(
    (value) => (globalThis as unknown as HookHost).__bookReaderTest.holdOcr(value),
    on
  )
}

/** Waits until every page that needs reading is read: `done === total`, `total` at least `atLeast`, not running. */
export async function waitOcrDone(window: Page, total: number, timeout = 60_000): Promise<OcrState> {
  await expect
    .poll(
      async () => {
        const state = await ocrState(window)
        return state.total === total && state.done === total && !state.running
      },
      { timeout, message: `OCR never finished ${total} pages` }
    )
    .toBe(true)
  return ocrState(window)
}

/** `<userData>\BookReader\ocr`. */
export const ocrFolder = (userDataDir: string): string => join(storageFolder(userDataDir), 'ocr')

/** `<userData>\BookReader\ocr\<key>` for the book at `bookPath`. */
export const ocrBookFolder = (userDataDir: string, bookPath: string): string =>
  join(ocrFolder(userDataDir), keyOf(bookPath))

/** The names in `ocr\<key>` (sorted); [] while the folder doesn't exist or isn't a folder. */
export async function ocrFiles(userDataDir: string, bookPath: string): Promise<string[]> {
  try {
    return (await readdir(ocrBookFolder(userDataDir, bookPath))).sort()
  } catch {
    return []
  }
}

/** The cache file of one page, parsed (null when missing or not JSON). */
export async function readOcrFile(
  userDataDir: string,
  bookPath: string,
  page: number
): Promise<Record<string, unknown> | null> {
  try {
    const text = await readFile(join(ocrBookFolder(userDataDir, bookPath), `page-${page}.json`), 'utf8')
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return null
  }
}

/** The text of one cache file (null when missing). */
export async function readOcrFileText(
  userDataDir: string,
  bookPath: string,
  page: number
): Promise<string | null> {
  try {
    return await readFile(join(ocrBookFolder(userDataDir, bookPath), `page-${page}.json`), 'utf8')
  } catch {
    return null
  }
}

/** Makes `ocr\<key>` a plain file, so the folder can't be created. */
export async function blockOcrFolder(userDataDir: string, bookPath: string, text: string): Promise<string> {
  const { writeFile } = await import('node:fs/promises')
  await mkdir(ocrFolder(userDataDir), { recursive: true })
  const path = ocrBookFolder(userDataDir, bookPath)
  await writeFile(path, text, 'utf8')
  return path
}

/** The `[ocr] <key8>: page <n> read` log lines, in order, as page numbers. */
export async function pagesRead(launched: Pick<LaunchedApp, 'userDataDir'>): Promise<number[]> {
  const lines = await logLines(launched, '[ocr]')
  const pages: number[] = []
  for (const line of lines) {
    const match = /page (\d+) read in/.exec(line)
    if (match) pages.push(Number(match[1]))
  }
  return pages
}

/**
 * Starts recording the chip: every distinct text matching "Reading scanned pages ..." that the page
 * shows, and whether it shows now. Safe to call twice.
 */
export async function watchOcrChip(window: Page): Promise<void> {
  await window.evaluate(`(() => {
    if (window.__ocrChip) return
    const record = { texts: [], visible: false, tooltips: [] }
    const scan = () => {
      const text = document.body.innerText || ''
      const match = /Reading scanned pages[^\\n]*/.exec(text)
      record.visible = !!match
      if (match && !record.texts.includes(match[0].trim())) record.texts.push(match[0].trim())
      document.querySelectorAll('[title], [aria-label]').forEach((el) => {
        const tip = (el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || '')
        if (/reading the text on scanned pages/i.test(tip) && !record.tooltips.includes(tip.trim())) record.tooltips.push(tip.trim())
      })
    }
    new MutationObserver(scan).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
    window.__ocrChip = record
    scan()
  })()`)
}

/** What `watchOcrChip` has seen. */
export function ocrChip(window: Page): Promise<{ texts: string[]; visible: boolean; tooltips: string[] }> {
  return window.evaluate(`(() => {
    const record = window.__ocrChip
    if (!record) throw new Error('watchOcrChip was not called')
    const text = document.body.innerText || ''
    return { texts: record.texts, visible: /Reading scanned pages/.test(text), tooltips: record.tooltips }
  })()`) as Promise<{ texts: string[]; visible: boolean; tooltips: string[] }>
}

// ---------------------------------------------------------------- accuracy

/** Edit distance of two strings. */
export function levenshtein(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = row
  }
  return previous[b.length]
}

const norm = (text: string): string => normalizeText([{ str: text, hasEOL: false }]).text

/** Character error rate: levenshtein(a, b) / b.length after F-014's normalizeText. */
export function cer(recognized: string, expected: string): number {
  const want = norm(expected)
  return levenshtein(norm(recognized), want) / want.length
}

export interface ExpectedLine {
  page: number
  text: string
  box: number[]
}
interface Sentence {
  text: string
  lines: ExpectedLine[]
}
/** HIGHLIGHT_TEXT's sentences (scripts/lib/fixture-spec.mjs, the one copy). */
export async function sentences(): Promise<Record<'S1' | 'S2' | 'S3' | 'S4', Sentence>> {
  const spec = await import('../../scripts/lib/fixture-spec.mjs')
  return spec.HIGHLIGHT_TEXT.sentences as unknown as Record<'S1' | 'S2' | 'S3' | 'S4', Sentence>
}

/** The recognized words whose vertical centre lies inside the line's box (PDF units), left to right. */
export function wordsOnLine(
  page: OcrPage,
  box: number[]
): Array<{ text: string; rect: [number, number, number, number] }> {
  const found: Array<{ text: string; rect: [number, number, number, number] }> = []
  for (const line of page.lines) {
    for (const word of line.words) {
      const centre = (word.rect[1] + word.rect[3]) / 2
      if (centre >= box[1] && centre <= box[3]) found.push({ text: word.text, rect: word.rect })
    }
  }
  return found.sort((a, b) => a.rect[0] - b.rect[0])
}

/** The text the page holds for a sentence (its lines, joined with a space). */
export function sentenceText(page: OcrPage, sentence: Sentence): string {
  return sentence.lines
    .map((line) => wordsOnLine(page, line.box).map((w) => w.text).join(' '))
    .join(' ')
}

/** The union of the rects of the words on a line. */
export function wordUnion(page: OcrPage, box: number[]): number[] | null {
  const words = wordsOnLine(page, box)
  if (words.length === 0) return null
  return [
    Math.min(...words.map((w) => w.rect[0])),
    Math.min(...words.map((w) => w.rect[1])),
    Math.max(...words.map((w) => w.rect[2])),
    Math.max(...words.map((w) => w.rect[3]))
  ]
}

// ---------------------------------------------------------------- paging (F-024 AC-1's check)

/**
 * One key press that turns to `pages`. The canvases of `pages` were rendered at the mark (before the
 * press), and the canvas log after the mark never records `loading` for them. Then waits `gapMs`.
 */
export async function pressToPrerendered(window: Page, key: string, pages: number[], gapMs = 500) {
  const mark = await logMark(window)
  for (const page of pages) {
    expect(mark.last[page], `page ${page} before pressing ${key}`).toBe('rendered')
  }
  await window.keyboard.press(key)
  await expectShown(window, pages)
  await window.waitForTimeout(gapMs)
  const after = await canvasLog(window, mark.length)
  for (const page of pages) {
    const entries = after.filter((entry) => entry.page === page)
    expect(entries.map((entry) => entry.state), `page ${page} after pressing ${key}`).not.toContain('loading')
    expect(
      entries.some((entry) => entry.shown && entry.state === 'rendered'),
      `page ${page} was seen shown and rendered`
    ).toBe(true)
  }
}
