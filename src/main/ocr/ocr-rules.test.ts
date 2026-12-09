import { describe, expect, it } from 'vitest'
import type { OcrBookIdentity, OcrPage } from '../../shared/ipc'
import { checkOcrInput, OCR_LIMITS, readOcrFile } from './ocr-rules'

const BOOK: OcrBookIdentity = { fingerprint: 'abc123', pageCount: 4, fileSize: 120_000 }
const word = (text = 'Hello') => ({ text, rect: [10, 10, 50, 30], conf: 90 })
const validInput = () => ({ engine: 'tesseract.js 7.0.0', lines: [{ words: [word('Hello'), word('world')] }] })
const validFile = (): OcrPage =>
  ({
    format: 1,
    lang: 'eng',
    engine: 'tesseract.js 7.0.0',
    book: { ...BOOK },
    page: 2,
    lines: [{ words: [word('Hello'), word('world')] }],
    createdAt: '2026-11-26T10:00:00.000Z'
  }) as unknown as OcrPage
const expected = { page: 2, book: BOOK }

describe('readOcrFile', () => {
  it('F019_AC3_readOcrFileIgnoresBadFiles', () => {
    // A valid file comes back as the page.
    expect(readOcrFile(JSON.stringify(validFile()), expected)).toEqual(validFile())

    const bad: Array<[string, string]> = [
      ['damaged JSON', '{broken'],
      ['not JSON at all', ''],
      ['an array', '[]'],
      ['null', 'null'],
      ['format 2', JSON.stringify({ ...validFile(), format: 2 })],
      ['lang deu', JSON.stringify({ ...validFile(), lang: 'deu' })],
      ['another fingerprint', JSON.stringify({ ...validFile(), book: { ...BOOK, fingerprint: 'other' } })],
      ['another page count', JSON.stringify({ ...validFile(), book: { ...BOOK, pageCount: 6 } })],
      ['another file size', JSON.stringify({ ...validFile(), book: { ...BOOK, fileSize: 1 } })],
      ['another page', JSON.stringify({ ...validFile(), page: 3 })],
      ['an empty word', JSON.stringify({ ...validFile(), lines: [{ words: [word('')] }] })],
      [
        'a word with a bidirectional override',
        JSON.stringify({ ...validFile(), lines: [{ words: [word('a‮b')] }] })
      ],
      [
        'a bad rect',
        JSON.stringify({ ...validFile(), lines: [{ words: [{ text: 'x', rect: [5, 5, 1, 1], conf: 90 }] }] })
      ],
      // Valid content, but over 1 MB (padding after the JSON).
      ['over 1 MB', JSON.stringify(validFile()) + ' '.repeat(OCR_LIMITS.maxBytes + 1)]
    ]
    for (const [label, text] of bad) {
      expect(readOcrFile(text, expected), label).toBeNull()
    }

    // The same file read for another expected page or book is ignored too.
    expect(readOcrFile(JSON.stringify(validFile()), { page: 1, book: BOOK }), 'expected page 1').toBeNull()
    expect(
      readOcrFile(JSON.stringify(validFile()), { page: 2, book: { ...BOOK, fileSize: 2 } }),
      'expected another size'
    ).toBeNull()
  })
})

describe('checkOcrInput', () => {
  it('F019_AC6_checkOcrInputRefusals', () => {
    expect(OCR_LIMITS).toMatchObject({
      maxLines: 1000,
      maxWords: 5000,
      maxWordChars: 100,
      maxBytes: 1_048_576,
      maxCoord: 100_000
    })

    // A valid input passes, unchanged.
    const ok = checkOcrInput(validInput())
    expect(ok.ok).toBe(true)
    if (ok.ok) expect(ok.value).toEqual(validInput())

    // The boundaries pass: 1 and 100 characters, conf 0 and 100, 1,000 lines, 5,000 words.
    const thousand = () => Array.from({ length: 1000 }, () => word())
    const edges = [
      { engine: 'e', lines: [{ words: [word('a'), word('b'.repeat(100))] }] },
      {
        engine: 'e',
        lines: [
          {
            words: [
              { text: 'x', rect: [0, 0, 1, 1], conf: 0 },
              { text: 'y', rect: [-100_000, -100_000, 100_000, 100_000], conf: 100 }
            ]
          }
        ]
      },
      { engine: 'e', lines: Array.from({ length: 1000 }, () => ({ words: [word()] })) },
      { engine: 'e', lines: Array.from({ length: 5 }, () => ({ words: thousand() })) },
      { engine: 'e', lines: [] }
    ]
    for (const [i, input] of edges.entries()) expect(checkOcrInput(input).ok, `edge ${i}`).toBe(true)

    const withWord = (w: unknown) => ({ engine: 'e', lines: [{ words: [w] }] })
    const withRect = (rect: unknown) => withWord({ text: 'x', rect, conf: 90 })
    // Over 1 MB with every other rule met: 5,000 words of 100 characters and long coordinates.
    const long = {
      text: 'a'.repeat(100),
      rect: [-99999.1234567891, -99999.1234567892, 99999.1234567893, 99999.1234567894],
      conf: 99.1234567891
    }
    const huge = {
      engine: 'e',
      lines: Array.from({ length: 5 }, () => ({ words: Array.from({ length: 1000 }, () => long) }))
    }
    expect(JSON.stringify(huge).length).toBeGreaterThan(OCR_LIMITS.maxBytes)

    const rows: Array<[string, unknown]> = [
      ['word of 0 characters', withWord(word(''))],
      ['word of 101 characters', withWord(word('a'.repeat(101)))],
      ['control character U+0007', withWord(word('a\u0007b'))],
      ['newline in a word', withWord(word('a\nb'))],
      ['U+2028', withWord(word('a b'))],
      ['U+2029', withWord(word('a b'))],
      ['U+202E', withWord(word('a‮b'))],
      ['U+2066', withWord(word('a⁦b'))],
      ['rect x1 equal to x2', withRect([10, 10, 10, 30])],
      ['rect x1 above x2', withRect([50, 10, 10, 30])],
      ['rect y1 above y2', withRect([10, 30, 50, 10])],
      ['rect with NaN', withRect([10, 10, Number.NaN, 30])],
      ['rect with Infinity', withRect([10, 10, Number.POSITIVE_INFINITY, 30])],
      ['rect above 100,000', withRect([10, 10, 100_001, 30])],
      ['rect below -100,000', withRect([-100_001, 10, 50, 30])],
      ['rect with 3 numbers', withRect([10, 10, 50])],
      ['rect not an array', withRect('x')],
      ['conf 101', withWord({ text: 'x', rect: [10, 10, 50, 30], conf: 101 })],
      ['conf not a number', withWord({ text: 'x', rect: [10, 10, 50, 30], conf: '90' })],
      ['text not a string', withWord({ text: 5, rect: [10, 10, 50, 30], conf: 90 })],
      ['1,001 lines', { engine: 'e', lines: Array.from({ length: 1001 }, () => ({ words: [word()] })) }],
      [
        '5,001 words',
        {
          engine: 'e',
          lines: [
            ...Array.from({ length: 5 }, () => ({ words: thousand() })),
            { words: [word()] }
          ]
        }
      ],
      ['lines not an array', { engine: 'e', lines: 'x' }],
      ['a line without words', { engine: 'e', lines: [{}] }],
      ['engine missing', { lines: [] }],
      ['over 1 MB', huge],
      ['null', null],
      ['a number', 5],
      ['a string', 'text'],
      ['an array', []],
      ['undefined', undefined]
    ]
    for (const [label, input] of rows) {
      const result = checkOcrInput(input)
      expect(result.ok, label).toBe(false)
      if (!result.ok) {
        expect(result.field.length, `${label}: field`).toBeGreaterThan(0)
        expect(result.reason.length, `${label}: reason`).toBeGreaterThan(0)
      }
    }
  })
})
