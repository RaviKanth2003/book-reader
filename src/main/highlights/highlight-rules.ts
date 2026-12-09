// The highlights rules of the v0.2 saved-data contract (F-007): limits, the book identity, the
// `Highlight` shape, and whether a stored file belongs to the opened book. Pure: no I/O.
//
// A refusal names a field and a reason, never the value: both go into a log line (D10).
import {
  HIGHLIGHT_COLORS,
  type BookIdentity,
  type Highlight,
  type HighlightChanges,
  type HighlightColor,
  type HighlightRect,
  type NewHighlight
} from '../../shared/ipc'
import { GROUP_ID_PATTERN } from '../../shared/highlight-pairs'
import { isPlainObject } from '../saved/saved-fields'
import { isAbsoluteBookPath, MAX_FINGERPRINT_LENGTH, MAX_LAST_BOOK_PATH_LENGTH } from '../saved/last-book'
import { bookKey } from './book-key'

export const MAX_HIGHLIGHTS_PER_BOOK = 5000
export const MAX_TEXT_RECTS = 100
export const MAX_TEXT_LENGTH = 2000
export const MAX_COORDINATE = 100_000
/** F-016: the longest note, in characters (after `\r\n` becomes `\n`). */
export const MAX_NOTE_LENGTH = 2000
/** F-016's cap on each `highlights:restore` item, in characters of its JSON. */
export const MAX_RESTORE_SIZE = 32_768

/** ok with a checked copy, or the field that failed (null: the value as a whole) and why. */
export type RuleCheck<T> = { ok: true; value: T } | { ok: false; field: string | null; reason: string }

const refuse = (field: string | null, reason: string): { ok: false; field: string | null; reason: string } => ({
  ok: false,
  field,
  reason
})

const has = (object: object, key: string): boolean => Object.prototype.hasOwnProperty.call(object, key)

const IDENTITY_KEYS = ['path', 'fingerprint', 'pageCount', 'fileSize'] as const

/**
 * F-026's `lastBook` rules without `page`: a plain object with exactly path, fingerprint,
 * pageCount and fileSize; `path` absolute (drive or UNC), ending in `.pdf`, at most 32,767
 * characters, no NUL; `fingerprint` a string of at most 256 characters ('' is fine); `pageCount`
 * an integer ≥ 1; `fileSize` an integer ≥ 0.
 */
export function checkBookIdentity(value: unknown): RuleCheck<BookIdentity> {
  if (!isPlainObject(value)) return refuse(null, 'not-an-object')
  for (const key of IDENTITY_KEYS) {
    if (!has(value, key)) return refuse(key, 'missing')
  }
  if (Object.keys(value).length !== IDENTITY_KEYS.length) return refuse(null, 'unknown-key')
  const { path, fingerprint, pageCount, fileSize } = value
  if (
    typeof path !== 'string' ||
    path.length > MAX_LAST_BOOK_PATH_LENGTH ||
    path.includes('\0') ||
    !isAbsoluteBookPath(path) ||
    !/\.pdf$/i.test(path)
  ) {
    return refuse('path', 'invalid-value')
  }
  if (typeof fingerprint !== 'string' || fingerprint.length > MAX_FINGERPRINT_LENGTH) {
    return refuse('fingerprint', 'invalid-value')
  }
  if (!Number.isSafeInteger(pageCount) || (pageCount as number) < 1) return refuse('pageCount', 'invalid-value')
  if (!Number.isSafeInteger(fileSize) || (fileSize as number) < 0) return refuse('fileSize', 'invalid-value')
  return { ok: true, value: { path, fingerprint, pageCount: pageCount as number, fileSize: fileSize as number } }
}

function isRect(value: unknown): value is HighlightRect {
  if (!Array.isArray(value) || value.length !== 4) return false
  if (!value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_COORDINATE)) {
    return false
  }
  const [x1, y1, x2, y2] = value as HighlightRect
  return x1 < x2 && y1 < y2
}

const KIND_KEYS = {
  text: ['kind', 'page', 'rects', 'text'],
  area: ['kind', 'page', 'rects']
} as const

const isColor = (value: unknown): value is HighlightColor => HIGHLIGHT_COLORS.some((c) => c === value)

/**
 * The shared rules. `extraKeys`: 'refuse' for a new highlight (exactly the kind's keys), 'allow'
 * for a stored or restored one (unknown keys are kept; `id`, `createdAt` are checked elsewhere).
 */
function checkShape(
  value: unknown,
  pageCount: number,
  extraKeys: 'refuse' | 'allow'
): RuleCheck<NewHighlight> {
  if (!isPlainObject(value)) return refuse(null, 'not-an-object')
  const { kind } = value
  if (kind !== 'text' && kind !== 'area') return refuse('kind', 'invalid-value')
  const keys: readonly string[] = KIND_KEYS[kind]
  for (const key of keys) {
    if (!has(value, key)) return refuse(key, 'missing')
  }
  // An area highlight never has a text; a new highlight has nothing else.
  if (kind === 'area' && has(value, 'text')) return refuse('text', 'not-allowed')
  // A new highlight may also carry a color (F-016); a stored one keeps any color as it is.
  let color: HighlightColor | undefined
  if (extraKeys === 'refuse') {
    if (Object.keys(value).some((key) => !keys.includes(key) && key !== 'color')) return refuse(null, 'unknown-key')
    if (has(value, 'color')) {
      if (!isColor(value['color'])) return refuse('color', 'invalid-value')
      color = value['color']
    }
  }
  const withColor = <T extends object>(shape: T): T & { color?: HighlightColor } =>
    color === undefined ? shape : { ...shape, color }

  const { page, rects, text } = value
  if (!Number.isInteger(page) || (page as number) < 1 || (page as number) > pageCount) {
    return refuse('page', 'invalid-value')
  }
  const maxRects = kind === 'text' ? MAX_TEXT_RECTS : 1
  if (!Array.isArray(rects) || rects.length < 1 || rects.length > maxRects) return refuse('rects', 'invalid-value')
  if (!rects.every(isRect)) return refuse('rects', 'invalid-value')
  const copiedRects = (rects as HighlightRect[]).map((rect): HighlightRect => [rect[0], rect[1], rect[2], rect[3]])

  if (kind === 'area') return { ok: true, value: withColor({ kind, page: page as number, rects: copiedRects }) }
  if (typeof text !== 'string' || text.length < 1 || text.length > MAX_TEXT_LENGTH) {
    return refuse('text', 'invalid-value')
  }
  return { ok: true, value: withColor({ kind, page: page as number, rects: copiedRects, text }) }
}

/**
 * What `highlights:add` accepts: a plain object with exactly the kind's keys; `page` an integer
 * in 1…pageCount; `rects` 1–100 (text) or exactly 1 (area), each 4 finite numbers within
 * ±100,000 with x1 < x2 and y1 < y2; `text` 1–2,000 characters (text kind only).
 * `value` is a fresh copy holding only those keys.
 */
export function checkNewHighlight(value: unknown, pageCount: number): RuleCheck<NewHighlight> {
  return checkShape(value, pageCount, 'refuse')
}

const UUID_V4 = GROUP_ID_PATTERN
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

function isIsoUtc(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_UTC.test(value)) return false
  const time = new Date(value)
  return !Number.isNaN(time.getTime()) && time.toISOString() === value
}

/**
 * A stored or restored highlight: the new-highlight rules plus `id` (lowercase UUID v4) and
 * `createdAt` (ISO 8601 UTC that round-trips through toISOString). Unknown keys are allowed and
 * kept: `value` is a deep copy of the whole item.
 */
export function checkHighlight(value: unknown, pageCount: number): RuleCheck<Highlight> {
  const shape = checkShape(value, pageCount, 'allow')
  if (!shape.ok) return shape
  const item = value as Record<string, unknown>
  if (typeof item['id'] !== 'string' || !UUID_V4.test(item['id'])) return refuse('id', 'invalid-value')
  if (!isIsoUtc(item['createdAt'])) return refuse('createdAt', 'invalid-value')
  return { ok: true, value: structuredClone(item) as Highlight }
}

/**
 * F-029: what `highlights:add` accepts for a cross-page highlight: an array of exactly two new
 * highlights (each by `checkNewHighlight`, so a `groupId` key is 'unknown-key'), both kind 'text',
 * on pages n and n+1 in either order. `value` is the two checked copies in page order.
 */
export function checkNewPair(value: unknown, pageCount: number): RuleCheck<[NewHighlight, NewHighlight]> {
  if (!Array.isArray(value) || value.length !== 2) return refuse('pair', 'invalid-value')
  const checked: NewHighlight[] = []
  for (const part of value as unknown[]) {
    const check = checkNewHighlight(part, pageCount)
    if (!check.ok) return check
    checked.push(check.value)
  }
  const [a, b] = checked as [NewHighlight, NewHighlight]
  if (a.kind !== 'text' || b.kind !== 'text') return refuse('pair', 'invalid-value')
  if (Math.abs(a.page - b.page) !== 1) return refuse('pair', 'invalid-value')
  return { ok: true, value: a.page < b.page ? [a, b] : [b, a] }
}

/**
 * F-029: what `highlights:restore` accepts: an array of 1 or 2 items, each within F-016's size cap
 * and passing `checkHighlight` (unknown keys, `groupId` among them, are kept), with distinct ids.
 * `value` holds the deep copies in the order given.
 */
export function checkRestoreItems(value: unknown, pageCount: number): RuleCheck<Highlight[]> {
  if (!Array.isArray(value) || value.length < 1 || value.length > 2) return refuse('items', 'invalid-value')
  const checked: Highlight[] = []
  for (const item of value as unknown[]) {
    // F-016: the size cap comes first.
    if (!withinSizeCap(item)) return refuse(null, 'too-large')
    const check = checkHighlight(item, pageCount)
    if (!check.ok) return check
    checked.push(check.value)
  }
  if (new Set(checked.map((item) => item.id)).size !== checked.length) return refuse('id', 'duplicate-id')
  return { ok: true, value: checked }
}

/**
 * F-016's `highlights:update` changes: a plain object with at least one of `color` (one of the
 * five) and `note` (1-2,000 characters or `null`), nothing else. `\r\n` becomes `\n` before the
 * note is counted; `value` is a fresh copy.
 */
export function checkChanges(value: unknown): RuleCheck<HighlightChanges> {
  if (!isPlainObject(value)) return refuse(null, 'not-an-object')
  const keys = Object.keys(value)
  if (keys.length === 0) return refuse(null, 'no-change')
  if (keys.some((key) => key !== 'color' && key !== 'note')) return refuse(null, 'unknown-key')
  const changes: HighlightChanges = {}
  if (has(value, 'color')) {
    if (!isColor(value['color'])) return refuse('color', 'invalid-value')
    changes.color = value['color']
  }
  if (has(value, 'note')) {
    const note = value['note']
    if (note === null) {
      changes.note = null
    } else {
      if (typeof note !== 'string') return refuse('note', 'invalid-value')
      const text = note.replace(/\r\n/g, '\n')
      if (text.length < 1 || text.length > MAX_NOTE_LENGTH) return refuse('note', 'invalid-value')
      changes.note = text
    }
  }
  return { ok: true, value: changes }
}

/**
 * F-016's `withinSizeCap`: `JSON.stringify(value)` is at most 32,768 characters. A value that
 * can't be stringified (a cycle, a BigInt, a function, `undefined`) is refused. Restored items
 * may keep unknown keys, so this bounds what one restore adds to the file.
 */
export function withinSizeCap(value: unknown): boolean {
  let json: string | undefined
  try {
    json = JSON.stringify(value)
  } catch {
    return false
  }
  return typeof json === 'string' && json.length <= MAX_RESTORE_SIZE
}

export function isHighlight(value: unknown, pageCount: number): value is Highlight {
  return checkHighlight(value, pageCount).ok
}

/** The valid items (as stored) and how many are not; invalid items stay in the file, unshown. */
export function splitValid(items: unknown[], pageCount: number): { valid: Highlight[]; invalidCount: number } {
  const valid: Highlight[] = []
  for (const item of items) {
    if (isHighlight(item, pageCount)) valid.push(item)
  }
  return { valid, invalidCount: items.length - valid.length }
}

/**
 * Whether a stored file belongs to the opened book: 'ok' when nothing is stored, or when the
 * fingerprint, page count and file size are equal and the stored path gives the same key (a
 * copied-in file or a hash clash is 'changed'); otherwise 'changed'.
 */
export function compareIdentity(
  stored: BookIdentity | null,
  opened: BookIdentity,
  key: string,
  keyOf: (path: string) => string = bookKey
): 'ok' | 'changed' {
  if (stored === null) return 'ok'
  const same =
    stored.fingerprint === opened.fingerprint &&
    stored.pageCount === opened.pageCount &&
    stored.fileSize === opened.fileSize &&
    keyOf(stored.path) === key
  return same ? 'ok' : 'changed'
}
