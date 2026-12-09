import { describe, expect, it } from 'vitest'
import { identity, newArea, newText, stored, uuid } from '../../../test-utils/highlights'
import {
  checkBookIdentity,
  checkChanges,
  checkHighlight,
  checkNewHighlight,
  compareIdentity,
  isHighlight,
  MAX_COORDINATE,
  MAX_HIGHLIGHTS_PER_BOOK,
  MAX_NOTE_LENGTH,
  MAX_RESTORE_SIZE,
  MAX_TEXT_LENGTH,
  MAX_TEXT_RECTS,
  splitValid,
  withinSizeCap
} from './highlight-rules'

const COUNT = 65
const rect = (n = 0): [number, number, number, number] => [n, n, n + 10, n + 10]
const rects = (n: number): Array<[number, number, number, number]> =>
  Array.from({ length: n }, (_, i) => rect(i))

describe('highlight rules', () => {
  it('F007_AC5_limitsAreTheSpecsNumbers', () => {
    expect(MAX_HIGHLIGHTS_PER_BOOK).toBe(5000)
    expect(MAX_TEXT_RECTS).toBe(100)
    expect(MAX_TEXT_LENGTH).toBe(2000)
    expect(MAX_COORDINATE).toBe(100_000)
  })

  it('F007_AC5_newHighlightRejectsTable', () => {
    const base = newText()
    // [label, input, expected field (undefined: only "refused" is checked)]
    const rows: Array<[string, unknown, string | undefined]> = [
      ['page 0', { ...base, page: 0 }, 'page'],
      ['page above count', { ...base, page: COUNT + 1 }, 'page'],
      ['page not an integer', { ...base, page: 1.5 }, 'page'],
      ['page a string', { ...base, page: '3' }, 'page'],
      ['0 text rects', { ...base, rects: [] }, 'rects'],
      ['101 text rects', { ...base, rects: rects(101) }, 'rects'],
      ['2 area rects', { ...newArea(), rects: [rect(0), rect(20)] }, 'rects'],
      ['x1 equals x2', { ...base, rects: [[10, 0, 10, 5]] }, 'rects'],
      ['x1 above x2', { ...base, rects: [[11, 0, 10, 5]] }, 'rects'],
      ['y1 equals y2', { ...base, rects: [[0, 5, 10, 5]] }, 'rects'],
      ['NaN', { ...base, rects: [[0, 0, Number.NaN, 5]] }, 'rects'],
      ['Infinity', { ...base, rects: [[0, 0, Number.POSITIVE_INFINITY, 5]] }, 'rects'],
      ['100,001', { ...base, rects: [[0, 0, 100_001, 5]] }, 'rects'],
      ['-100,001', { ...base, rects: [[-100_001, 0, 5, 5]] }, 'rects'],
      ['rect with 3 numbers', { ...base, rects: [[0, 0, 5]] }, 'rects'],
      ['rects not an array', { ...base, rects: 'x' }, 'rects'],
      ['text empty', { ...base, text: '' }, 'text'],
      ['text 2,001 characters', { ...base, text: 'a'.repeat(2001) }, 'text'],
      ['text not a string', { ...base, text: 5 }, 'text'],
      ['text kind without text', { kind: 'text', page: 3, rects: [rect()] }, 'text'],
      ['unknown kind', { ...base, kind: 'underline' }, 'kind'],
      ['area with text', { ...newArea(), text: 'no' }, undefined],
      ['extra key', { ...base, color: 'red' }, undefined]
    ]
    for (const [label, input, field] of rows) {
      const result = checkNewHighlight(input, COUNT)
      expect(result.ok, label).toBe(false)
      if (!result.ok) {
        expect(result.reason.length, label).toBeGreaterThan(0)
        if (field !== undefined) expect(result.field, label).toBe(field)
      }
    }
    for (const input of [null, 5, 'text', [], undefined, [newText()]]) {
      expect(checkNewHighlight(input, COUNT).ok, String(input)).toBe(false)
    }
  })

  it('F007_AC5_newHighlightAcceptsBoundaries', () => {
    const cases: unknown[] = [
      newText(1),
      newText(COUNT),
      { ...newText(), rects: rects(1) },
      { ...newText(), rects: rects(100) },
      { ...newText(), text: 'a'.repeat(2000) },
      { ...newText(), rects: [[-100_000, -100_000, 100_000, 100_000]] },
      newArea(COUNT)
    ]
    for (const input of cases) {
      const result = checkNewHighlight(input, COUNT)
      expect(result.ok).toBe(true)
      if (result.ok) expect(result.value).toEqual(input)
    }
  })

  it('F007_AC5_restoreCheckRejectsBadIdOrCreatedAt', () => {
    const lower = 'abcdefab-abcd-4abc-8abc-abcdefabcdef'
    const good = { ...stored(1), id: lower }
    expect(checkHighlight(good, COUNT).ok).toBe(true)
    expect(checkHighlight(stored(2), COUNT).ok).toBe(true)
    const bad: Array<[string, unknown]> = [
      ['upper-case id', { ...good, id: lower.toUpperCase() }],
      ['version 1 id', { ...good, id: 'abcdefab-abcd-1abc-8abc-abcdefabcdef' }],
      ['bad variant id', { ...good, id: 'abcdefab-abcd-4abc-cabc-abcdefabcdef' }],
      ['not a uuid', { ...good, id: 'not-a-uuid' }],
      ['id missing', { ...good, id: undefined }],
      ['date only', { ...good, createdAt: '2026-11-21' }],
      ['no milliseconds', { ...good, createdAt: '2026-11-21T10:00:00Z' }],
      ['offset instead of Z', { ...good, createdAt: '2026-11-21T10:00:00.000+02:00' }],
      ['not a date', { ...good, createdAt: 'yesterday' }],
      ['createdAt missing', { ...good, createdAt: undefined }],
      ['page above count', { ...good, page: COUNT + 1 }]
    ]
    for (const [label, value] of bad) expect(checkHighlight(value, COUNT).ok, label).toBe(false)
  })

  it('F016_AC5_withinSizeCapTable', () => {
    expect(MAX_RESTORE_SIZE).toBe(32_768)
    // an item whose JSON is exactly `length` characters long
    const sized = (length: number): Record<string, unknown> => {
      const base = { ...stored(1), extra: '' }
      return { ...base, extra: 'x'.repeat(length - JSON.stringify(base).length) }
    }
    expect(JSON.stringify(sized(32_768))).toHaveLength(32_768)
    expect(withinSizeCap(stored(1))).toBe(true)
    expect(withinSizeCap(sized(32_768))).toBe(true)
    expect(withinSizeCap(sized(32_769))).toBe(false)
    // a value that can't be stringified is refused
    const cyclic: Record<string, unknown> = { ...stored(1) }
    cyclic['self'] = cyclic
    expect(withinSizeCap(cyclic)).toBe(false)
    expect(withinSizeCap({ ...stored(1), big: 1n })).toBe(false)
    expect(withinSizeCap(undefined)).toBe(false)
    expect(withinSizeCap(() => 1)).toBe(false)
  })

  it('F007_AC5_bookIdentityCheck', () => {
    expect(checkBookIdentity(identity()).ok).toBe(true)
    expect(checkBookIdentity(identity({ fingerprint: '' })).ok).toBe(true)
    expect(checkBookIdentity(identity({ path: '\\\\server\\share\\x.PDF', fileSize: 0 })).ok).toBe(true)
    // [label, value, expected field ('' = only "refused" is checked)]
    const bad: Array<[string, unknown, string]> = [
      ['relative path', identity({ path: 'books\\x.pdf' }), 'path'],
      ['no .pdf', identity({ path: 'D:\\Books\\x.txt' }), 'path'],
      ['32,768 characters', identity({ path: `D:\\${'a'.repeat(32_768 - 7)}.pdf` }), 'path'],
      ['fingerprint 257', identity({ fingerprint: 'f'.repeat(257) }), 'fingerprint'],
      ['pageCount 0', identity({ pageCount: 0 }), 'pageCount'],
      ['fileSize -1', identity({ fileSize: -1 }), 'fileSize'],
      ['extra key', { ...identity(), extra: 1 }, ''],
      ['missing key', { path: identity().path, fingerprint: '', pageCount: 1 }, ''],
      ['not an object', 'D:\\x.pdf', '']
    ]
    expect(identity({ path: `D:\\${'a'.repeat(32_767 - 7)}.pdf` }).path).toHaveLength(32_767)
    expect(checkBookIdentity(identity({ path: `D:\\${'a'.repeat(32_767 - 7)}.pdf` })).ok).toBe(true)
    for (const [label, value, field] of bad) {
      const result = checkBookIdentity(value)
      expect(result.ok, label).toBe(false)
      if (!result.ok && field !== '') expect(result.field, label).toBe(field)
    }
  })

  it('F007_AC7_isHighlightStoredItemRules', () => {
    const good = stored(1)
    expect(isHighlight(good, COUNT)).toBe(true)
    expect(isHighlight({ ...good, page: 'x' }, COUNT)).toBe(false)
    expect(isHighlight({ ...good, future: { color: 'sunny' } }, COUNT)).toBe(true)
    expect(isHighlight(null, COUNT)).toBe(false)

    const withFuture = { ...stored(3), future: 1 }
    const items = [good, { ...stored(2), page: 'x' }, withFuture, 'junk', { ...stored(4), page: 999 }]
    const split = splitValid(items, COUNT)
    expect(split.invalidCount).toBe(3)
    expect(split.valid).toEqual([good, withFuture])
    expect(uuid(1)).toBe(good.id)
  })

  it('F007_AC4_compareIdentityTable', () => {
    const keyOf = (path: string): string => path.toLowerCase().replaceAll('/', '\\')
    const opened = identity()
    const key = keyOf(opened.path)
    expect(compareIdentity(null, opened, key, keyOf)).toBe('ok')
    expect(compareIdentity({ ...opened }, opened, key, keyOf)).toBe('ok')
    expect(compareIdentity({ ...opened, fingerprint: 'other' }, opened, key, keyOf)).toBe('changed')
    expect(compareIdentity({ ...opened, pageCount: 66 }, opened, key, keyOf)).toBe('changed')
    expect(compareIdentity({ ...opened, fileSize: 1001 }, opened, key, keyOf)).toBe('changed')
    // a stored path whose key is another one (a copied-in file, a hash clash)
    expect(compareIdentity({ ...opened, path: 'D:\\Other\\Rahula.pdf' }, opened, key, keyOf)).toBe('changed')
    // another spelling of the same path (same key)
    expect(compareIdentity({ ...opened, path: 'd:/books/RAHULA.PDF' }, opened, key, keyOf)).toBe('ok')
    // both fingerprints empty, same count and size: taken as the same
    const noPrint = identity({ fingerprint: '' })
    expect(compareIdentity({ ...noPrint }, noPrint, keyOf(noPrint.path), keyOf)).toBe('ok')
    // the default keyOf is the real book key: a stored path that doesn't give this key is changed
    expect(compareIdentity({ ...opened }, opened, 'f'.repeat(32))).toBe('changed')
  })

  it('F016_AC1_checkNewHighlightColor', () => {
    for (const color of ['sunny', 'mint', 'sky', 'pink', 'lavender']) {
      for (const base of [newText(), newArea()]) {
        const result = checkNewHighlight({ ...base, color }, COUNT)
        expect(result.ok, color).toBe(true)
        if (result.ok) expect(result.value).toEqual({ ...base, color })
      }
    }
    // without a color the value has no color key
    const plain = checkNewHighlight(newText(), COUNT)
    expect(plain.ok).toBe(true)
    if (plain.ok) expect('color' in plain.value).toBe(false)
    for (const color of ['red', 3, null, 'Sunny', '']) {
      const result = checkNewHighlight({ ...newText(), color }, COUNT)
      expect(result.ok, String(color)).toBe(false)
      if (!result.ok) expect(result.field, String(color)).toBe('color')
    }
  })

  it('F016_AC4_checkHighlightKeepsAnyColorAndNote', () => {
    const odd = { ...stored(1), color: 'red', note: 42, future: { a: [1] } }
    const result = checkHighlight(odd, COUNT)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value).toEqual(odd)
      expect(result.value).not.toBe(odd)
      expect((result.value as { color?: unknown }).color).toBe('red')
      expect((result.value as { note?: unknown }).note).toBe(42)
    }
    for (const extra of [{ color: null }, { color: 7 }, { note: null }, { note: { x: 1 } }, { note: '' }]) {
      expect(checkHighlight({ ...stored(2), ...extra }, COUNT).ok, JSON.stringify(extra)).toBe(true)
    }
    expect(isHighlight(odd, COUNT)).toBe(true)
  })

  it('F016_AC5_checkChangesTable', () => {
    expect(MAX_NOTE_LENGTH).toBe(2000)
    const accepted: Array<[string, unknown, unknown]> = [
      ['color', { color: 'mint' }, { color: 'mint' }],
      ['note 1 char', { note: 'a' }, { note: 'a' }],
      ['note 2,000 chars', { note: 'a'.repeat(2000) }, { note: 'a'.repeat(2000) }],
      ['note null', { note: null }, { note: null }],
      ['both', { color: 'lavender', note: 'hi' }, { color: 'lavender', note: 'hi' }],
      ['CRLF counts one', { note: 'a\r\n'.repeat(1000) }, { note: 'a\n'.repeat(1000) }],
      // 2,001 raw characters, 2,000 once \r\n is one
      ['CRLF at the limit', { note: `${'a'.repeat(1999)}\r\n` }, { note: `${'a'.repeat(1999)}\n` }]
    ]
    for (const [label, input, expected] of accepted) {
      const result = checkChanges(input)
      expect(result.ok, label).toBe(true)
      if (result.ok) expect(result.value, label).toEqual(expected)
    }
    const refused: Array<[string, unknown]> = [
      ['no key', {}],
      ['unknown key', { colour: 'mint' }],
      ['known plus unknown key', { color: 'mint', id: 'x' }],
      ['bad color', { color: 'red' }],
      ['color number', { color: 3 }],
      ['color null', { color: null }],
      ['note empty', { note: '' }],
      ['note 2,001 chars', { note: 'a'.repeat(2001) }],
      ['note number', { note: 5 }],
      ['note array', { note: ['a'] }],
      ['note undefined key', { note: undefined }],
      ['null', null],
      ['string', 'mint'],
      ['array', [{ color: 'mint' }]],
      ['number', 5]
    ]
    for (const [label, input] of refused) {
      const result = checkChanges(input)
      expect(result.ok, label).toBe(false)
      if (!result.ok) expect(result.reason.length, label).toBeGreaterThan(0)
    }
    const badColor = checkChanges({ color: 'red' })
    if (!badColor.ok) expect(badColor.field).toBe('color')
    const badNote = checkChanges({ note: 'a'.repeat(2001) })
    if (!badNote.ok) expect(badNote.field).toBe('note')
    // the input is not changed
    const input = { note: 'a\r\nb' }
    checkChanges(input)
    expect(input).toEqual({ note: 'a\r\nb' })
  })
})
