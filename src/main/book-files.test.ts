import { closeSync, openSync, readSync } from 'node:fs'
import { win32 } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { REAL_BOOK_FILES } from '../../test-utils/fixtures'
import { createBookAccess } from './book-access'
import {
  checkBookPath,
  chooseBookPath,
  hasPdfHeader,
  MAX_BOOK_BYTES,
  openDialogOptions,
  readBook,
  type BookFs
} from './book-files'

const BOOK = 'C:\\Books\\a.pdf'
const pdfBytes = (): Uint8Array => new Uint8Array(Buffer.from('%PDF-1.7\n%binary\n1 0 obj'))
const fsError = (code: string): Error =>
  Object.assign(new Error(`${code}: cannot open '${BOOK}'`), { code })

describe('dialog options', () => {
  it('F001_AC1_dialogOptionsHaveSinglePdfFilter', () => {
    const options = openDialogOptions()
    expect(options).toEqual({
      properties: ['openFile'],
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    const again = openDialogOptions()
    expect(again).toEqual(options)
    expect(again).not.toBe(options)
    expect(again.filters).not.toBe(options.filters)
  })
})

describe('chooseBookPath', () => {
  it('chooseBookPath_cancelOrFailureReturnsNull', async () => {
    const path = 'C:\\Books\\chosen.pdf'
    const cases: Array<{
      show: () => Promise<{ canceled: boolean; filePaths: string[] }>
      logs: number
    }> = [
      { show: () => Promise.resolve({ canceled: true, filePaths: [] }), logs: 0 },
      { show: () => Promise.resolve({ canceled: true, filePaths: [path] }), logs: 0 },
      { show: () => Promise.resolve({ canceled: false, filePaths: [] }), logs: 0 },
      { show: () => Promise.reject(new Error('dialog broke')), logs: 1 }
    ]
    for (const { show, logs } of cases) {
      const access = createBookAccess()
      const log = vi.fn()
      expect(await chooseBookPath(show, access, log)).toBeNull()
      expect(access.isAllowed(path)).toBe(false)
      // The rejection is logged once; a cancel needs no log.
      if (logs > 0) expect(log).toHaveBeenCalledTimes(logs)
    }
  })

  it('chooseBookPath_allowsChosenPath', async () => {
    const path = 'C:\\Books\\chosen.pdf'
    const access = createBookAccess()
    expect(access.isAllowed(path)).toBe(false)
    const chosen = await chooseBookPath(
      () => Promise.resolve({ canceled: false, filePaths: [path, 'C:\\Books\\second.pdf'] }),
      access,
      vi.fn()
    )
    expect(chosen).toBe(path)
    expect(access.isAllowed(path)).toBe(true)
  })
})

describe('checkBookPath', () => {
  const longPath = `C:\\${'a'.repeat(5000)}.pdf`
  const unusable: Array<[string, unknown]> = [
    ['a number', 42],
    ['null', null],
    ['an empty string', ''],
    ['a 5000 character path', longPath],
    ['a path with a NUL', 'C:\\a\0.pdf'],
    ['a relative path', 'book.pdf'],
    ['a drive-relative path', 'C:book.pdf'],
    ['a rooted path with backslash and no drive', '\\book.pdf'],
    ['a rooted path with slash and no drive', '/book.pdf']
  ]

  it('bookPath_checkRules', () => {
    const access = createBookAccess()
    // Allowed on purpose: the text rules must refuse them even then.
    for (const [, input] of unusable) if (typeof input === 'string') access.allow(input)
    access.allow('C:\\Books\\A.PDF')
    access.allow('C:\\Books\\a.pdf')

    for (const [label, input] of unusable) {
      expect(checkBookPath(input, access), label).toEqual({ ok: false, reason: 'unreadable' })
    }
    // The extension is checked before the allow-list: these aren't allowed, and say not-pdf.
    expect(checkBookPath('C:\\Books\\a.txt', access)).toEqual({ ok: false, reason: 'not-pdf' })
    expect(checkBookPath('C:\\Books\\notes', access)).toEqual({ ok: false, reason: 'not-pdf' })
    // A .pdf that was never chosen.
    expect(checkBookPath('C:\\Books\\Other.pdf', access)).toEqual({
      ok: false,
      reason: 'unreadable'
    })

    // Controls: allowed paths pass, and come back resolved.
    expect(checkBookPath('C:\\Books\\A.PDF', access)).toEqual({ ok: true, path: 'C:\\Books\\A.PDF' })
    expect(checkBookPath('c:\\books\\A.pdf', access)).toEqual({ ok: true, path: 'c:\\books\\A.pdf' })
    expect(win32.resolve('C:/Books/a.pdf')).toBe('C:\\Books\\a.pdf')
    expect(checkBookPath('C:/Books/a.pdf', access)).toEqual({ ok: true, path: 'C:\\Books\\a.pdf' })
  })
})

describe('PDF header', () => {
  it('F001_AC5_pdfHeaderCheck', () => {
    expect(hasPdfHeader(pdfBytes())).toBe(true)
    expect(hasPdfHeader(new Uint8Array(Buffer.from('%PDF-')))).toBe(true)
    expect(hasPdfHeader(new Uint8Array(0))).toBe(false)
    expect(hasPdfHeader(new Uint8Array(Buffer.from('%PDF')))).toBe(false)
    expect(hasPdfHeader(new Uint8Array(Buffer.from(' %PDF-1.7')))).toBe(false)
    expect(hasPdfHeader(new Uint8Array(Buffer.from('%pdf-1.7')))).toBe(false)
    expect(hasPdfHeader(new Uint8Array(Buffer.from('This is a plain text file.')))).toBe(false)
  })

  it('pdfHeader_allRealBooksPass', () => {
    // P5: the spec's `%PDF-` at byte 0 must not refuse any of the 17 books.
    for (const name of REAL_BOOK_FILES) {
      const path = `test-fixtures/books/${name}`
      let fd: number
      try {
        fd = openSync(path, 'r')
      } catch {
        throw new Error(`Test book missing: ${path}`)
      }
      try {
        const head = Buffer.alloc(8)
        const read = readSync(fd, head, 0, 8, 0)
        expect(hasPdfHeader(new Uint8Array(head.subarray(0, read))), name).toBe(true)
      } finally {
        closeSync(fd)
      }
    }
  })
})

function makeFs(options: {
  stat?: BookFs['stat']
  readFile?: BookFs['readFile']
}) {
  return {
    stat: vi.fn<BookFs['stat']>(
      options.stat ?? (() => Promise.resolve({ isFile: () => true, size: 10 }))
    ),
    readFile: vi.fn<BookFs['readFile']>(options.readFile ?? (() => Promise.resolve(pdfBytes())))
  }
}
type FakeFs = ReturnType<typeof makeFs>

const allowed = () => {
  const access = createBookAccess()
  access.allow(BOOK)
  return access
}

describe('readBook', () => {
  const textBytes = new Uint8Array(Buffer.from('Just some notes, not a PDF.'))
  // A 512 MiB + 1 byte result without allocating it: only `length` is looked at.
  const hugeResult = { length: MAX_BOOK_BYTES + 1 } as unknown as Uint8Array

  const failures: Array<{
    label: string
    fs: () => FakeFs
    reason: 'not-pdf' | 'unreadable'
    code: string
  }> = [
    {
      label: 'stat ENOENT',
      fs: () => makeFs({ stat: () => Promise.reject(fsError('ENOENT')) }),
      reason: 'unreadable',
      code: 'ENOENT'
    },
    {
      label: 'stat EACCES',
      fs: () => makeFs({ stat: () => Promise.reject(fsError('EACCES')) }),
      reason: 'unreadable',
      code: 'EACCES'
    },
    {
      label: 'readFile EBUSY',
      fs: () => makeFs({ readFile: () => Promise.reject(fsError('EBUSY')) }),
      reason: 'unreadable',
      code: 'EBUSY'
    },
    {
      label: 'readFile EISDIR',
      fs: () => makeFs({ readFile: () => Promise.reject(fsError('EISDIR')) }),
      reason: 'unreadable',
      code: 'EISDIR'
    },
    {
      label: 'not a file',
      fs: () => makeFs({ stat: () => Promise.resolve({ isFile: () => false, size: 0 }) }),
      reason: 'unreadable',
      code: 'not-a-file'
    },
    {
      label: 'size over the limit',
      fs: () =>
        makeFs({
          stat: () => Promise.resolve({ isFile: () => true, size: MAX_BOOK_BYTES + 1 })
        }),
      reason: 'unreadable',
      code: 'too-large'
    },
    {
      label: 'read length over the limit',
      fs: () => makeFs({ readFile: () => Promise.resolve(hugeResult) }),
      reason: 'unreadable',
      code: 'too-large'
    },
    {
      label: 'zero bytes',
      fs: () => makeFs({ readFile: () => Promise.resolve(new Uint8Array(0)) }),
      reason: 'not-pdf',
      code: 'not-pdf'
    },
    {
      label: 'text',
      fs: () => makeFs({ readFile: () => Promise.resolve(textBytes) }),
      reason: 'not-pdf',
      code: 'not-pdf'
    }
  ]

  it.each(failures)('F001_AC5_readBookResults: $label', async ({ fs, reason, code }) => {
    const log = vi.fn()
    const result = await readBook(BOOK, allowed(), { fs: fs(), log })

    expect(result).toEqual({ ok: false, path: BOOK, fileName: 'a.pdf', reason })
    // The result carries the reason, never the technical code.
    expect(Object.keys(result).sort()).toEqual(['fileName', 'ok', 'path', 'reason'])
    // One log line with the file name (F-023, a deliberate change from F-001's "a book") and the
    // code; never the path.
    expect(log).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledWith(`[open] couldn't open a.pdf: ${code}`)
  })

  it('F001_AC5_readBookResults: a PDF opens with the same bytes', async () => {
    const bytes = pdfBytes()
    const log = vi.fn()
    const fs = makeFs({ readFile: () => Promise.resolve(bytes) })
    const result = await readBook('c:/Books/a.pdf', allowed(), { fs, log })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.bytes).toBe(bytes)
    expect(result.path).toBe(BOOK.replace('C:', 'c:'))
    expect(result.fileName).toBe('a.pdf')
    expect(log).not.toHaveBeenCalled()
  })

  it('readBook_refusedPathsNeverReachTheDisk', async () => {
    const fs = makeFs({})
    const log = vi.fn()
    const access = allowed()

    expect(await readBook('C:\\Books\\other.pdf', access, { fs, log })).toEqual({
      ok: false,
      path: 'C:\\Books\\other.pdf',
      fileName: 'other.pdf',
      reason: 'unreadable'
    })
    expect(await readBook('C:\\Books\\a.txt', access, { fs, log })).toEqual({
      ok: false,
      path: 'C:\\Books\\a.txt',
      fileName: 'a.txt',
      reason: 'not-pdf'
    })
    expect(await readBook(42, access, { fs, log })).toEqual({
      ok: false,
      path: '',
      fileName: '',
      reason: 'unreadable'
    })
    expect(log.mock.calls.map((call) => call[0])).toEqual([
      "[open] couldn't open a book: not-allowed",
      "[open] couldn't open a book: not-pdf",
      "[open] couldn't open a book: invalid-path"
    ])
    expect(fs.stat).not.toHaveBeenCalled()
    expect(fs.readFile).not.toHaveBeenCalled()

    // Control: the allowed path does reach the disk.
    expect((await readBook(BOOK, access, { fs, log })).ok).toBe(true)
    expect(fs.stat).toHaveBeenCalledTimes(1)
  })

  it('readBook_waitsForTestDelay', async () => {
    const events: string[] = []
    const fs = makeFs({
      stat: () => {
        events.push('stat')
        return Promise.resolve({ isFile: () => true, size: 10 })
      }
    })
    const sleep = vi.fn((ms: number) => {
      events.push(`sleep ${ms}`)
      return Promise.resolve()
    })

    await readBook(BOOK, allowed(), { fs, sleep, delayMs: 50 })
    expect(events).toEqual(['sleep 50', 'stat'])

    events.length = 0
    sleep.mockClear()
    await readBook(BOOK, allowed(), { fs, sleep, delayMs: 0 })
    expect(sleep).not.toHaveBeenCalled()
    expect(events).toEqual(['stat'])
  })
})

describe('readBook maxBytes (F-011)', () => {
  it('F011_AC5_readBookMaxBytesOption', async () => {
    const limit = 128 * 1024 * 1024
    // Smaller than MAX_BOOK_BYTES: a file over it is `unreadable` and never read.
    const log = vi.fn<(line: string) => void>()
    const over = makeFs({ stat: () => Promise.resolve({ isFile: () => true, size: limit + 1 }) })
    const refused = await readBook(BOOK, allowed(), { fs: over, log, maxBytes: limit })
    expect(refused).toMatchObject({ ok: false, reason: 'unreadable', fileName: 'a.pdf' })
    expect(over.readFile).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledTimes(1)
    expect(String(log.mock.calls[0]?.[0])).toContain('too-large')
    expect(String(log.mock.calls[0]?.[0])).not.toContain('Books')

    // The same size is fine with the default limit (control: the option is what refused it).
    const sameSize = makeFs({ stat: () => Promise.resolve({ isFile: () => true, size: limit + 1 }) })
    expect((await readBook(BOOK, allowed(), { fs: sameSize })).ok).toBe(true)
    expect(sameSize.readFile).toHaveBeenCalledTimes(1)

    // Exactly at the limit reads.
    const exact = makeFs({ stat: () => Promise.resolve({ isFile: () => true, size: limit }) })
    expect((await readBook(BOOK, allowed(), { fs: exact, maxBytes: limit })).ok).toBe(true)

    // A file that grew after stat: the bytes read are checked against the same limit.
    const grew = makeFs({ readFile: () => Promise.resolve({ length: limit + 1 } as unknown as Uint8Array) })
    expect(await readBook(BOOK, allowed(), { fs: grew, maxBytes: limit })).toMatchObject({
      ok: false,
      reason: 'unreadable'
    })

    // The default is unchanged: over MAX_BOOK_BYTES is still refused.
    const huge = makeFs({ stat: () => Promise.resolve({ isFile: () => true, size: MAX_BOOK_BYTES + 1 }) })
    expect(await readBook(BOOK, allowed(), { fs: huge })).toMatchObject({ ok: false, reason: 'unreadable' })
  })
})
