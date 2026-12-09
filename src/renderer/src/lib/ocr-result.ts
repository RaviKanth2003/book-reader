// F-019: an OCR engine result as the cache stores it (pure, no DOM). Word boxes come in image
// pixels; the image is the page as shown (with its /Rotate), so a box is a box on the shown page,
// and F-008's boxToPdfRect turns it into a rect in unrotated PDF user space, like a highlight's.
//
//   engine word { text, confidence, bbox in image px }
//     ─► drop: confidence < cut-off, text empty after cleaning, an empty box
//     ─► clean the text (no control, separator or bidi characters; at most 100 characters)
//     ─► boxToPdfRect(box, geometry, image size) ─► { text, rect, conf }
//
// Lines keep the engine's reading order; at most 1,000 lines and 5,000 words are kept.
import type { OcrLine, OcrWord } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
import { boxToPdfRect } from './highlight-geometry'
import type { Size } from './render-size'

export interface TesseractWord {
  text: string
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
}
export interface TesseractLike {
  blocks: Array<{ paragraphs: Array<{ lines: Array<{ words: TesseractWord[] }> }> }> | null
}

/** Words below this confidence are dropped (spike S6: 30 kept every real word of ocr-text.pdf). */
export const OCR_CONFIDENCE_CUTOFF = 30
export const OCR_MAX_LINES = 1000
export const OCR_MAX_WORDS = 5000
export const OCR_MAX_WORD_CHARS = 100

/** Control characters (Cc), U+2028/U+2029 and bidirectional embeddings, overrides and isolates. */
// eslint-disable-next-line no-control-regex
const FORBIDDEN_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g

/** The text without forbidden characters and outer whitespace, cut to 100 UTF-16 units. */
export function cleanOcrText(text: string): string {
  const clean = text.replace(FORBIDDEN_CHARACTERS, '').trim()
  if (clean.length <= OCR_MAX_WORD_CHARS) return clean
  // Never split a surrogate pair at the cut.
  const last = clean.charCodeAt(OCR_MAX_WORD_CHARS - 1)
  const end = last >= 0xd800 && last <= 0xdbff ? OCR_MAX_WORD_CHARS - 1 : OCR_MAX_WORD_CHARS
  return clean.slice(0, end).trimEnd()
}

const round = (value: number): number => Math.round(value * 100) / 100

function toWord(word: TesseractWord, geometry: PageGeometry, shown: Size): OcrWord | null {
  if (!(word.confidence >= OCR_CONFIDENCE_CUTOFF)) return null
  const text = cleanOcrText(typeof word.text === 'string' ? word.text : '')
  if (text === '') return null
  const { x0, y0, x1, y1 } = word.bbox
  if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) return null
  const [a, b, c, d] = boxToPdfRect({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, geometry, shown)
  const rect: OcrWord['rect'] = [round(a), round(b), round(c), round(d)]
  if (!(rect[0] < rect[2] && rect[1] < rect[3])) return null
  return { text, rect, conf: Math.min(100, Math.max(0, round(word.confidence))) }
}

/** The engine's result as cached lines (`shown` is the image size in pixels). */
export function toOcrPage(result: TesseractLike, geometry: PageGeometry, shown: Size): { lines: OcrLine[] } {
  const lines: OcrLine[] = []
  let wordCount = 0
  for (const block of result.blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        if (lines.length >= OCR_MAX_LINES || wordCount >= OCR_MAX_WORDS) return { lines }
        const words: OcrWord[] = []
        for (const word of line.words) {
          if (wordCount >= OCR_MAX_WORDS) break
          const kept = toWord(word, geometry, shown)
          if (kept === null) continue
          words.push(kept)
          wordCount += 1
        }
        if (words.length > 0) lines.push({ words })
      }
    }
  }
  return { lines }
}
