import { describe, expect, it } from 'vitest'
import type { PageGeometry } from '../pdf/types'
import { cleanOcrText, OCR_CONFIDENCE_CUTOFF, toOcrPage, type TesseractLike } from './ocr-result'

const geometry = (rotation: PageGeometry['rotation']): PageGeometry => ({
  width: 300,
  height: 400,
  rotation,
  originX: 0,
  originY: 0
})

/** A one-word engine result. */
const word = (text: string, confidence: number, x0 = 120, y0 = 160, x1 = 400, y1 = 240) => ({
  text,
  confidence,
  bbox: { x0, y0, x1, y1 }
})
const resultOf = (...lines: Array<Array<ReturnType<typeof word>>>): TesseractLike => ({
  blocks: [{ paragraphs: [{ lines: lines.map((words) => ({ words })) }] }]
})
const textsOf = (page: { lines: Array<{ words: Array<{ text: string }> }> }): string[][] =>
  page.lines.map((line) => line.words.map((w) => w.text))

describe('toOcrPage', () => {
  it('F019_AC1_toOcrPageMapsBoxesCleansAndLimits', () => {
    expect(OCR_CONFIDENCE_CUTOFF).toBe(30)

    // Rotation 0: the image is 1,200 x 1,600 px for a 300 x 400 unit page (4 px per unit).
    // x 120..400 px = 30..100 units; y 160..240 px = 40..60 units from the top = 340..360 from the bottom.
    const upright = toOcrPage(resultOf([word('Hello', 95)]), geometry(0), { width: 1200, height: 1600 })
    expect(upright.lines).toHaveLength(1)
    expect(upright.lines[0].words).toHaveLength(1)
    expect(upright.lines[0].words[0].text).toBe('Hello')
    expect(upright.lines[0].words[0].conf).toBe(95)
    expect(upright.lines[0].words[0].rect).toEqual([30, 340, 100, 360])

    // Rotation 90: the shown page is 800 x 600 px (2 px per unit), so the box x 20..100, y 40..60 px
    // is the unrotated rect [20, 10, 30, 50].
    const turned = toOcrPage(resultOf([word('Turned', 90, 20, 40, 100, 60)]), geometry(90), {
      width: 800,
      height: 600
    })
    expect(turned.lines[0].words[0].rect).toEqual([20, 10, 30, 50])

    const shown = { width: 1200, height: 1600 }
    // A word under the cut-off is dropped; one exactly at it stays.
    const cut = toOcrPage(
      resultOf([word('keep', 30), word('drop', 29), word('also', 100)]),
      geometry(0),
      shown
    )
    expect(textsOf(cut)).toEqual([['keep', 'also']])

    // Empty words (and words only of spaces) are dropped; a line left empty is dropped.
    const empty = toOcrPage(resultOf([word('', 90), word('   ', 90)], [word('real', 90)]), geometry(0), shown)
    expect(textsOf(empty)).toEqual([['real']])

    // Control characters, U+2028/U+2029 and bidirectional overrides and isolates are removed.
    const dirty = toOcrPage(
      resultOf([word('a\u202Eb', 90), word('c\u2028d\u2029e', 90), word('f\u0007g\u0000h', 90), word('i\u2066j\u2069k', 90)]),
      geometry(0),
      shown
    )
    expect(textsOf(dirty)).toEqual([['ab', 'cde', 'fgh', 'ijk']])
    expect(cleanOcrText('x\u202Ay\u202Cz\u2067w')).toBe('xyzw')
    expect(cleanOcrText('plain')).toBe('plain')

    // Text is cut to 100 characters.
    const long = toOcrPage(resultOf([word('a'.repeat(101), 90), word('b'.repeat(100), 90)]), geometry(0), shown)
    expect(long.lines[0].words[0].text).toBe('a'.repeat(100))
    expect(long.lines[0].words[1].text).toBe('b'.repeat(100))

    // The engine's order is kept.
    const ordered = toOcrPage(
      resultOf([word('one', 90, 500, 10, 600, 50)], [word('two', 90, 10, 10, 100, 50)]),
      geometry(0),
      shown
    )
    expect(textsOf(ordered)).toEqual([['one'], ['two']])

    // Limits: 1,000 lines and 5,000 words.
    const manyLines = toOcrPage(
      resultOf(...Array.from({ length: 1001 }, (_, i) => [word(`w${i}`, 90)])),
      geometry(0),
      shown
    )
    expect(manyLines.lines).toHaveLength(1000)
    expect(manyLines.lines[999].words[0].text).toBe('w999')
    const manyWords = toOcrPage(
      resultOf(Array.from({ length: 5001 }, (_, i) => word(`w${i}`, 90))),
      geometry(0),
      shown
    )
    expect(manyWords.lines.reduce((sum, line) => sum + line.words.length, 0)).toBe(5000)

    // No blocks (the engine found nothing): an empty page, not an error.
    expect(toOcrPage({ blocks: null }, geometry(0), shown)).toEqual({ lines: [] })
  })
})
