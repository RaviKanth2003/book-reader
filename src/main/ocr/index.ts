// The OCR module (F-019): `ocr:pages`, `ocr:get` and `ocr:save` over the cache folder.
//
//   ocr:save(bookKey, page, result)
//     bookKey ─► a book loaded this session? (SessionBooks: identity from main's own record)
//     page    ─► 1…pageCount
//     result  ─► checkOcrInput (limits, characters, rects, 1 MB)
//     ─► main builds the file (format 1, 'eng', page, identity, createdAt) ─► cache.save
//
// A refusal rejects, writes nothing and logs one line naming the operation, the field and the
// reason, never a value (D10). A failed write rejects with OcrCacheWriteError and logs nothing:
// the page logs that once per book.
import type { OcrPage } from '../../shared/ipc'
import type { Log } from '../log'
import type { SessionBooks } from '../session-books'
import type { OcrCache } from './ocr-cache'
import { checkOcrInput, readOcrFile } from './ocr-rules'

export { createOcrCache, OcrCacheWriteError, type OcrCache } from './ocr-cache'

export interface Ocr {
  pages(bookKey: unknown): Promise<number[]>
  get(bookKey: unknown, page: unknown): Promise<OcrPage | null>
  save(bookKey: unknown, page: unknown, result: unknown): Promise<void>
}

const BOOK_KEY = /^[0-9a-f]{32}$/

export function createOcr(deps: {
  cache: OcrCache
  books: Pick<SessionBooks, 'get'>
  log: Pick<Log, 'warn'>
  now?: () => Date
}): Ocr {
  const now = deps.now ?? ((): Date => new Date())

  /** One warn line, then the Error to reject with. Never the value, never a path. */
  function refusal(op: string, key: string | null, field: string, reason: string): Error {
    deps.log.warn(`[ocr] ${key === null ? 'unknown book' : key.slice(0, 8)}: refused ${op}: "${field}" (${reason})`)
    const error = new Error(`ocr:${op} was refused: "${field}" (${reason}).`)
    error.name = 'OcrRefusedError'
    return error
  }

  /** The key and the identity of a book loaded this session, or the refusal. */
  function bookOf(op: string, bookKey: unknown) {
    if (typeof bookKey !== 'string' || !BOOK_KEY.test(bookKey)) {
      return { error: refusal(op, null, 'bookKey', 'not-a-book-key') }
    }
    const book = deps.books.get(bookKey)
    if (book === undefined) return { error: refusal(op, null, 'bookKey', 'not-loaded') }
    return { key: bookKey, book }
  }

  const validPage = (page: unknown, pageCount: number): page is number =>
    typeof page === 'number' && Number.isInteger(page) && page >= 1 && page <= pageCount

  return {
    async pages(bookKey) {
      const found = bookOf('pages', bookKey)
      if ('error' in found) throw found.error
      const pages = await deps.cache.pages(found.key)
      return pages.filter((page) => page <= found.book.pageCount)
    },

    async get(bookKey, page) {
      const found = bookOf('get', bookKey)
      if ('error' in found) throw found.error
      const { key, book } = found
      if (!validPage(page, book.pageCount)) throw refusal('get', key, 'page', 'out-of-range')
      const text = await deps.cache.read(key, page)
      if (text === null) return null
      const { fingerprint, pageCount, fileSize } = book
      return readOcrFile(text, { page, book: { fingerprint, pageCount, fileSize } })
    },

    async save(bookKey, page, result) {
      const found = bookOf('save', bookKey)
      if ('error' in found) throw found.error
      const { key, book } = found
      if (!validPage(page, book.pageCount)) throw refusal('save', key, 'page', 'out-of-range')
      const check = checkOcrInput(result)
      if (!check.ok) throw refusal('save', key, check.field, check.reason)
      const { fingerprint, pageCount, fileSize } = book
      const file: OcrPage = {
        format: 1,
        lang: 'eng',
        engine: check.value.engine,
        book: { fingerprint, pageCount, fileSize },
        page,
        lines: check.value.lines,
        createdAt: now().toISOString()
      }
      await deps.cache.save(key, page, file)
    }
  }
}
