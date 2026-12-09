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
