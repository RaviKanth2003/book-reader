import { describe, expect, it } from 'vitest'
import { hex32, nbBook, nbRow } from '../../../test-utils/notebook'
import { stored, uuid } from '../../../test-utils/highlights'
import type { Highlight } from '../../shared/ipc'
import {
  capRows,
  compareBooks,
  cutText,
  isHighlightsFileName,
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_ROWS,
  MAX_TEXT_CHARS,
  MAX_TOTAL_CHARS,
  newestCreatedAt,
  rowsOfFile
} from './notebook-rules'

const KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const item = (n: number, over: Record<string, unknown> = {}): Highlight =>
  ({ ...stored(n, 3, `Sentence ${n}.`), ...over }) as Highlight

describe('notebook rules: constants and file names', () => {
  it('F050_AC4_capsAreTheSpecsNumbers', () => {
    // catches: a cap typed wrong (the caps are numbers the spec gives)
    expect(MAX_FILES).toBe(2_000)
    expect(MAX_FILE_BYTES).toBe(16 * 1024 * 1024)
    expect(MAX_ROWS).toBe(20_000)
    expect(MAX_TEXT_CHARS).toBe(600)
    expect(MAX_TOTAL_CHARS).toBe(5_000_000)
  })

  it('F050_AC3_onlyExactFileNamesAreRead', () => {
    // catches: a name rule that is a prefix test or a loose `.json` ending (kept-aside files would count twice)
    expect(isHighlightsFileName(`${KEY}.json`)).toBe(KEY)
    expect(isHighlightsFileName(`${hex32(7)}.json`)).toBe(hex32(7))
    for (const name of [
      `${KEY}.corrupt-20261201-101500.json`,
      `${KEY}.changed-20261201-101500.json`,
      `${KEY}.changed-20261201-101500-2.json`,
      `${KEY}.json.tmp`,
      `${KEY}.bak`,
      `${KEY}.json.bak`,
      `${KEY.slice(1)}.json`,
      `${KEY}0.json`,
      `${KEY.toUpperCase()}.json`,
      `${'g'.repeat(32)}.json`,
      `${KEY}.JSON`,
      ` ${KEY}.json`,
      `sub\\${KEY}.json`,
      `titles.json`,
      ''
    ]) {
      expect(isHighlightsFileName(name), name).toBeNull()
    }
  })
})

describe('notebook rules: cutText', () => {
  it('F050_AC2_textCutTo600CodePointsWithEllipsis', () => {
    // catches: no cut, a cut by UTF-16 units (splits a pair), or no ellipsis
    expect(cutText('short text')).toBe('short text')
    const exact = 'x'.repeat(600)
    expect(cutText(exact)).toBe(exact)
    expect(cutText('x'.repeat(601))).toBe(`${'x'.repeat(600)}…`)
    expect(cutText('x'.repeat(5000))).toBe(`${'x'.repeat(600)}…`)
    const emoji = cutText('😀'.repeat(700))
    expect(emoji).toBe(`${'😀'.repeat(600)}…`)
    expect([...emoji]).toHaveLength(601)
  })

  it('F050_AC2_whitespaceCollapsedLikeThePanel', () => {
    // catches: a row text that keeps line breaks (a two-line clamp would show gaps)
    expect(cutText('one  two\n three\t four')).toBe('one two three four')
  })
})

describe('notebook rules: rowsOfFile', () => {
  it('F050_AC2_rowMapping', () => {
    const groupId = '11111111-1111-4111-8111-111111111111'
    const rows = rowsOfFile([
      item(1, { page: 2, color: 'mint', note: 'check this', text: 'S1 text' }),
      item(2, { page: 2, rects: [[72, 100, 300, 114]], groupId, text: 'first half' }),
      item(3, { page: 3, rects: [[72, 700, 300, 714]], groupId, text: 'second half' }),
      { ...stored(4, 4), kind: 'area', rects: [[10, 20, 110, 220]], text: undefined } as unknown as Highlight,
      item(5, { page: 5, color: 'teal', note: 42, text: 'odd values' }),
      item(6, { page: 6, text: 'z'.repeat(700), note: 'n'.repeat(2000) })
    ])
    // catches: a pair listed as two rows; an area with text; an unknown colour kept; a bad note kept
    const byId = (n: number) => rows.find((row) => row.id === uuid(n)) as (typeof rows)[number]
    expect(rows).toHaveLength(5)
    expect(byId(1)).toMatchObject({ page: 2, lastPage: 2, kind: 'text', text: 'S1 text', color: 'mint', note: 'check this' })
    expect(byId(2)).toMatchObject({ page: 2, lastPage: 3, kind: 'text', text: 'first half second half' })
    expect(rows.find((row) => row.id === uuid(3))).toBeUndefined()
    expect(byId(4)).toMatchObject({ page: 4, lastPage: 4, kind: 'area', text: null, note: null })
    expect(byId(5)).toMatchObject({ color: 'sunny', note: null })
    // text cut (600 + the ellipsis), the note whole
    expect(byId(6).text).toBe(`${'z'.repeat(600)}…`)
    expect(byId(6).note).toBe('n'.repeat(2000))
    for (const row of rows) expect(row.createdAt).toBe('2026-11-20T10:00:00.000Z')
  })

  it('F050_AC1_rowsByPageThenTopEdgeThenCreatedAtThenId', () => {
    const at = (n: number, page: number, y: number, createdAt = '2026-11-20T10:00:00.000Z') =>
      item(n, { page, rects: [[72, y, 300, y + 14]], createdAt })
    const rows = rowsOfFile([
      at(1, 3, 500),
      at(2, 2, 100), // lower on page 2: after the one at y 700
      at(3, 2, 700), // higher on the page (larger y): first
      at(4, 2, 100, '2026-11-20T09:00:00.000Z'), // same top as 2, older: before 2
      at(6, 2, 100, '2026-11-20T09:00:00.000Z'), // same top and time as 4, larger id: after 4
      at(5, 1, 50)
    ])
    // catches: stored order kept; page ignored; top edge read the wrong way up; no tie-breaks
    expect(rows.map((row) => row.id)).toEqual([uuid(5), uuid(3), uuid(4), uuid(6), uuid(2), uuid(1)])
  })

  it('F050_AC1_newestCreatedAt', () => {
    expect(
      newestCreatedAt([
        nbRow(1, { createdAt: '2026-11-20T10:00:00.000Z' }),
        nbRow(2, { createdAt: '2026-11-21T08:00:00.000Z' }),
        nbRow(3, { createdAt: '2026-11-19T23:59:59.000Z' })
      ])
    ).toBe('2026-11-21T08:00:00.000Z')
  })
})

describe('notebook rules: book order', () => {
  it('F050_AC1_booksNewestFirstTiesByFileNameThenKey', () => {
    const sort = [
      { newest: '2026-11-20T10:00:00.000Z', fileName: 'highlight-text.pdf', key: hex32(1) },
      { newest: '2026-11-20T11:00:00.000Z', fileName: 'outline.pdf', key: hex32(2) },
      { newest: '2026-11-20T10:00:00.000Z', fileName: 'a.pdf', key: hex32(3) },
      { newest: '2026-11-20T10:00:00.000Z', fileName: 'a.pdf', key: hex32(0) },
      { newest: '2026-12-01T00:00:00.000Z', fileName: 'z.pdf', key: hex32(9) }
    ]
    // catches: oldest first; no tie-break; file name and key swapped
    const ordered = [...sort].sort(compareBooks).map((entry) => `${entry.fileName}:${entry.key.slice(-1)}`)
    expect(ordered).toEqual(['z.pdf:9', 'outline.pdf:2', 'a.pdf:0', 'a.pdf:3', 'highlight-text.pdf:1'])
    expect(compareBooks(sort[0] as never, sort[0] as never)).toBe(0)
  })
})

describe('notebook rules: caps', () => {
  const many = (n: number, first: number, text: string | null = 'x', note: string | null = null) =>
    Array.from({ length: n }, (_, i) => nbRow(first + i, { text, note }))

  it('F050_AC7_nothingCutGivesNullAndTheSameBooks', () => {
    const books = [nbBook(1, {}, 3), nbBook(2, {}, 2)]
    const out = capRows(books)
    // catches: a truncated object when no cap was reached
    expect(out.truncated).toBeNull()
    expect(out.books).toEqual(books)
  })

  it('F050_AC7_capsRowsAt20000InDisplayOrderAndDropsEmptiedGroups', () => {
    const a = nbBook(1, { rows: many(12_000, 0) })
    const b = nbBook(2, { rows: many(8_000, 20_000) })
    const c = nbBook(3, { rows: many(5_000, 40_000) })
    const out = capRows([a, b, c])
    // catches: the cap applied per book; a book with no rows left kept as an empty group; the first rows not kept
    expect(out.truncated).toEqual({ shown: 20_000, total: 25_000 })
    expect(out.books.map((book) => book.key)).toEqual([a.key, b.key])
    expect(out.books.reduce((sum, book) => sum + book.rows.length, 0)).toBe(20_000)
    expect(out.books[1]?.rows[7_999]?.id).toBe(b.rows[7_999]?.id)
  })

  it('F050_AC7_cutsInsideABookAtTheRowThatWouldPassTheCap', () => {
    const a = nbBook(1, { rows: many(15_000, 0) })
    const b = nbBook(2, { rows: many(10_000, 20_000) })
    const out = capRows([a, b])
    expect(out.truncated).toEqual({ shown: 20_000, total: 25_000 })
    expect(out.books[0]?.rows).toHaveLength(15_000)
    expect(out.books[1]?.rows).toHaveLength(5_000)
    expect(out.books[1]?.rows[4_999]?.id).toBe(b.rows[4_999]?.id)
  })

  it('F050_AC7_capsTextAndNotesAt5000000CharactersInDisplayOrder', () => {
    // each row counts 600 + 2000 = 2600 characters: 1,923 rows are 4,999,800; the 1,924th would pass 5,000,000
    const big = (n: number, first: number) => many(n, first, 'x'.repeat(600), 'n'.repeat(2000))
    // the 1,924th row (first row of book B) would pass the cap, so the cut is there; the empty row after it must stay out
    const a = nbBook(1, { rows: big(1_923, 0) })
    const b = nbBook(2, { rows: [...big(1, 10_000), nbRow(99_999, { text: null, note: null }), ...big(75, 10_100)] })
    const out = capRows([a, b])
    // catches: only the text counted; a later small row let in after the cut; a cap off by one row
    expect(out.truncated).toEqual({ shown: 1_923, total: 2_000 })
    expect(out.books).toHaveLength(1)
    expect(out.books[0]?.rows).toHaveLength(1_923)
    expect(out.books[0]?.rows.some((row) => row.id === nbRow(99_999).id)).toBe(false)
  })

  it('F050_AC7_areaRowsCountNoText', () => {
    const rows = many(20_000, 0, null, null)
    const out = capRows([nbBook(1, { rows })])
    expect(out.truncated).toBeNull()
    expect(out.books[0]?.rows).toHaveLength(20_000)
  })

  it('F050_AC7_inputIsNotChanged', () => {
    const books = [nbBook(1, { rows: many(20_001, 0) })]
    capRows(books)
    expect(books[0]?.rows).toHaveLength(20_001)
  })
})
