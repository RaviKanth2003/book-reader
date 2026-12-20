// Printed page labels (F-004): the go-to-page rule and the page indicator's text. Pure: no DOM,
// no PDF.js. `labels` has one entry per page (index 0 = page 1), or is null when the book has
// none. Pages are 1-based (D16).
import type { Spread } from './spreads'

export type GoToResult = { ok: true; page: number } | { ok: false; message: string }

/** A whole number: digits 0-9 only, leading zeros allowed; no sign, point or exponent. */
const WHOLE_NUMBER = /^[0-9]+$/

/**
 * The spec's "Go-to rule" (D19: labels first). The input is trimmed; a label matches ignoring
 * case and the first page with that label wins; an empty input never matches (not even an empty
 * label). Otherwise a whole number from 1 to `pageCount` is that page.
 */
export function resolveGoTo(
  input: string,
  pageCount: number,
  labels: readonly string[] | null
): GoToResult {
  const text = input.trim()
  if (labels !== null && text !== '') {
    const wanted = text.toLowerCase()
    const index = labels.findIndex((label) => label.toLowerCase() === wanted)
    if (index !== -1) return { ok: true, page: index + 1 }
  }
  if (WHOLE_NUMBER.test(text)) {
    const page = Number(text)
    if (page >= 1 && page <= pageCount) return { ok: true, page }
  }
  const message =
    labels === null
      ? `Enter a page from 1 to ${pageCount}.`
      : `Enter a printed page number or a page from 1 to ${pageCount}.`
  return { ok: false, message }
}

/** U+2013, between the first and last page. */
const DASH = '–'

/**
 * The spec's "Indicator format". The label form ("xi–xii (12–13 of 413)", "Cover (1 of 413)")
 * when some page shown has a label that differs from its number; otherwise the plain form
 * ("12–13 of 190", "1 of 190"). First and last follow `spread.pages`, i.e. reading order.
 */
export function formatIndicator(
  spread: Spread,
  pageCount: number,
  labels: readonly string[] | null
): string {
  const first = spread.pages[0]
  const last = spread.pages[spread.pages.length - 1]
  const labelOf = (page: number): string => labels?.[page - 1] ?? String(page)
  const numbers = first === last ? `${first}` : `${first}${DASH}${last}`
  const differs = labels !== null && spread.pages.some((page) => labelOf(page) !== String(page))
  if (!differs) return `${numbers} of ${pageCount}`
  const shown = first === last ? labelOf(first) : `${labelOf(first)}${DASH}${labelOf(last)}`
  return `${shown} (${numbers} of ${pageCount})`
}

// F-040: the page number offset. The labels every display reads are these, so one rule serves the
// indicator, go-to, the highlight rows, the export, Contents and the link tooltips.

/** The largest saved offset. */
const MAX_OFFSET = 999

const ROMAN_PARTS: ReadonlyArray<readonly [number, string]> = [
  [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'],
  [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']
]

/** Lower-case roman numeral for 1..999 (the offset never goes above 999). */
export function toRoman(n: number): string {
  let rest = n
  let text = ''
  for (const [value, part] of ROMAN_PARTS) {
    while (rest >= value) {
      text += part
      rest -= value
    }
  }
  return text
}

/**
 * The labels with the saved offset applied. Real PDF labels are never touched; no labels plus offset
 * 0 (or an offset that doesn't fit the book) stays null. Else pages 1..offset read i, ii, ... and
 * the page after them reads 1.
 */
export function applyPageOffset(
  pdfLabels: readonly string[] | null,
  offset: number,
  pageCount: number
): string[] | null {
  if (pdfLabels !== null) return pdfLabels as string[]
  if (!Number.isInteger(offset) || offset < 1 || offset > MAX_OFFSET || offset >= pageCount) {
    return null
  }
  return Array.from({ length: pageCount }, (_, i) =>
    i + 1 <= offset ? toRoman(i + 1) : String(i + 1 - offset)
  )
}

/** The printed numbers that can stand on a PDF page: the offset stays within 0..999. */
export function printedPageRange(pdfPage: number): { min: number; max: number } {
  return { min: Math.max(1, pdfPage - MAX_OFFSET), max: pdfPage }
}

export type PrintedPageResult = { ok: true; offset: number } | { ok: false; message: string }

/** The typed printed number of `pdfPage` as an offset (pdfPage - printed), or the message. */
export function checkPrintedPage(input: string, pdfPage: number): PrintedPageResult {
  const text = input.trim()
  const { min, max } = printedPageRange(pdfPage)
  if (WHOLE_NUMBER.test(text)) {
    const printed = Number(text)
    if (printed >= min && printed <= max) return { ok: true, offset: pdfPage - printed }
  }
  return { ok: false, message: `Enter a whole number from ${min} to ${max}.` }
}
