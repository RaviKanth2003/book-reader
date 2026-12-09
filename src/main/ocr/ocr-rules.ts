// The OCR cache's rules (F-019), pure: what `ocr:save` accepts from the page, and which cache
// files are read back. No I/O here; ocr-cache.ts and index.ts do the files and the log.
//
//   ocr:save(result) ──checkOcrInput──► { ok, value } | { ok: false, field, reason }
//   page-<n>.json text ──readOcrFile(expected page + identity)──► OcrPage | null (ignored)
//
// A refusal names the field (a path such as `lines[3].words[0].text`) and a reason; never the
// text itself (D10).
import type { OcrBookIdentity, OcrLine, OcrPage, OcrSaveInput, OcrWord } from '../../shared/ipc'

export const OCR_LIMITS = {
  maxLines: 1000,
  maxWords: 5000,
  maxWordChars: 100,
  maxBytes: 1_048_576,
  maxCoord: 100_000,
  /** The engine name ("tesseract.js 7.0.0"). */
  maxEngineChars: 100
} as const

export type OcrCheck = { ok: true; value: OcrSaveInput } | { ok: false; field: string; reason: string }

/**
 * Characters a word or engine name may not hold: control characters (category Cc), the line and
 * paragraph separators, and the bidirectional embeddings, overrides and isolates.
 */
// eslint-disable-next-line no-control-regex
const FORBIDDEN_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/

export const ocrFileName = (page: number): string => `page-${page}.json`
export const OCR_FILE_PATTERN = /^page-([1-9][0-9]{0,6})\.json$/

type Failure = { ok: false; field: string; reason: string }
const fail = (field: string, reason: string): Failure => ({ ok: false, field, reason })

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The UTF-8 length of a string, without allocating its bytes. */
function utf8Length(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code < 0x80) bytes += 1
    else if (code < 0x800) bytes += 2
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      bytes += 4
      i += 1
    } else bytes += 3
  }
  return bytes
}

function checkText(value: unknown, field: string, maxChars: number): string | Failure {
  if (typeof value !== 'string') return fail(field, 'not-a-string')
  if (value.length === 0) return fail(field, 'empty')
  if (value.length > maxChars) return fail(field, 'too-long')
  if (FORBIDDEN_CHARACTERS.test(value)) return fail(field, 'forbidden-character')
  return value
}

function checkRect(value: unknown, field: string): OcrWord['rect'] | Failure {
  if (!Array.isArray(value) || value.length !== 4) return fail(field, 'not-four-numbers')
  const numbers: number[] = []
  for (const item of value as unknown[]) {
    if (typeof item !== 'number' || !Number.isFinite(item)) return fail(field, 'not-a-finite-number')
    if (Math.abs(item) > OCR_LIMITS.maxCoord) return fail(field, 'out-of-range')
    numbers.push(item)
  }
  const [x1, y1, x2, y2] = numbers as [number, number, number, number]
  if (!(x1 < x2) || !(y1 < y2)) return fail(field, 'empty-or-inverted')
  return [x1, y1, x2, y2]
}

function checkWord(value: unknown, field: string): OcrWord | Failure {
  if (!isRecord(value)) return fail(field, 'not-an-object')
  const text = checkText(value['text'], `${field}.text`, OCR_LIMITS.maxWordChars)
  if (typeof text !== 'string') return text
  const rect = checkRect(value['rect'], `${field}.rect`)
  if (!Array.isArray(rect)) return rect
  const conf = value['conf']
  if (typeof conf !== 'number' || !Number.isFinite(conf) || conf < 0 || conf > 100) {
    return fail(`${field}.conf`, 'not-0-to-100')
  }
  return { text, rect, conf }
}

function checkLines(value: unknown): OcrLine[] | Failure {
  if (!Array.isArray(value)) return fail('lines', 'not-an-array')
  if (value.length > OCR_LIMITS.maxLines) return fail('lines', 'too-many-lines')
  const lines: OcrLine[] = []
  let wordCount = 0
  for (const [i, line] of (value as unknown[]).entries()) {
    const field = `lines[${i}]`
    if (!isRecord(line)) return fail(field, 'not-an-object')
    const words = line['words']
    if (!Array.isArray(words)) return fail(`${field}.words`, 'not-an-array')
    wordCount += words.length
    if (wordCount > OCR_LIMITS.maxWords) return fail('lines', 'too-many-words')
    const checked: OcrWord[] = []
    for (const [j, word] of (words as unknown[]).entries()) {
      const result = checkWord(word, `${field}.words[${j}]`)
      if ('ok' in result) return result
      checked.push(result)
    }
    lines.push({ words: checked })
  }
  return lines
}

/** Every rule on the page's part of an OCR result, plus the 1 MB cap on its JSON. */
export function checkOcrInput(value: unknown): OcrCheck {
  if (!isRecord(value)) return fail('result', 'not-an-object')
  let json: string
  try {
    json = JSON.stringify(value)
  } catch {
    return fail('result', 'not-json')
  }
  if (utf8Length(json) > OCR_LIMITS.maxBytes) return fail('result', 'too-large')
  const engine = checkText(value['engine'], 'engine', OCR_LIMITS.maxEngineChars)
  if (typeof engine !== 'string') return engine
  const lines = checkLines(value['lines'])
  if (!Array.isArray(lines)) return lines
  return { ok: true, value: { engine, lines } }
}

const sameIdentity = (value: unknown, expected: OcrBookIdentity): boolean =>
  isRecord(value) &&
  value['fingerprint'] === expected.fingerprint &&
  value['pageCount'] === expected.pageCount &&
  value['fileSize'] === expected.fileSize

/**
 * Parses one cache file. null (the page is read again) when damaged, over 1 MB, another format or
 * language, another page than expected, another identity (fingerprint, page count, file size), or
 * when any line or word breaks a rule.
 */
export function readOcrFile(text: string, expected: { page: number; book: OcrBookIdentity }): OcrPage | null {
  if (text.length > OCR_LIMITS.maxBytes || utf8Length(text) > OCR_LIMITS.maxBytes) return null
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(data)) return null
  if (data['format'] !== 1 || data['lang'] !== 'eng' || data['page'] !== expected.page) return null
  if (!sameIdentity(data['book'], expected.book)) return null
  const createdAt = data['createdAt']
  if (typeof createdAt !== 'string' || createdAt.length > 64) return null
  const check = checkOcrInput({ engine: data['engine'], lines: data['lines'] })
  if (!check.ok) return null
  const { fingerprint, pageCount, fileSize } = expected.book
  return {
    format: 1,
    lang: 'eng',
    engine: check.value.engine,
    book: { fingerprint, pageCount, fileSize },
    page: expected.page,
    lines: check.value.lines,
    createdAt
  }
}
