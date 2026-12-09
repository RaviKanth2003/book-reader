import { describe, expect, it, vi } from 'vitest'
import { createBookAccess } from '../book-access'
import { createAppSavedFiles } from './app-files'
import { isLastBook, lastBookField, lastBookPathCheck } from './last-book'

const WINDOW = { x: 10, y: 20, width: 900, height: 600, maximized: false }
const VALID = {
  path: 'C:\\Books\\Secret Title.pdf',
  page: 40,
  pageCount: 65,
  fingerprint: 'fp-abc',
  fileSize: 1234
}

describe('isLastBook', () => {
  const invalid: Array<{ label: string; value: unknown }> = [
    { label: 'a relative path', value: { ...VALID, path: 'books\\a.pdf' } },
    { label: 'a rooted path without a drive', value: { ...VALID, path: '\\book.pdf' } },
    { label: 'a path without .pdf', value: { ...VALID, path: 'C:\\Books\\a.txt' } },
    { label: 'a path of 32,768 chars', value: { ...VALID, path: `C:\\${'a'.repeat(32_761)}.pdf` } },
    { label: 'page 0', value: { ...VALID, page: 0 } },
    { label: 'page above pageCount', value: { ...VALID, page: 66 } },
    { label: 'page 1.5', value: { ...VALID, page: 1.5 } },
    { label: 'pageCount 0', value: { ...VALID, page: 1, pageCount: 0 } },
    { label: 'a fingerprint of 257 chars', value: { ...VALID, fingerprint: 'f'.repeat(257) } },
    { label: 'a fingerprint that is not a string', value: { ...VALID, fingerprint: 5 } },
    { label: 'fileSize -1', value: { ...VALID, fileSize: -1 } },
    { label: 'fileSize 1.5', value: { ...VALID, fileSize: 1.5 } },
    { label: 'a missing key', value: { path: VALID.path, page: 1, pageCount: 65, fingerprint: 'f' } },
    { label: 'an extra key', value: { ...VALID, extra: true } },
    { label: 'an array', value: [VALID] },
    { label: 'a string', value: JSON.stringify(VALID) },
    { label: 'null', value: null }
  ]

  it('F026_AC5_lastBookValidationRules', () => {
    expect(isLastBook(VALID)).toBe(true)
    // The edges that are still valid.
    expect(isLastBook({ ...VALID, path: 'C:\\Books\\A.PDF' })).toBe(true)
    expect(isLastBook({ ...VALID, path: '\\\\server\\share\\a.pdf' })).toBe(true)
    expect(isLastBook({ ...VALID, page: 65 })).toBe(true)
    expect(isLastBook({ ...VALID, page: 1, pageCount: 1 })).toBe(true)
    expect(isLastBook({ ...VALID, fingerprint: '' })).toBe(true)
    expect(isLastBook({ ...VALID, fingerprint: 'f'.repeat(256) })).toBe(true)
    expect(isLastBook({ ...VALID, fileSize: 0 })).toBe(true)
    expect(isLastBook({ ...VALID, path: `C:\\${'a'.repeat(32_760)}.pdf` })).toBe(true) // 32,767

    for (const { label, value } of invalid) expect(isLastBook(value), label).toBe(false)

    expect(lastBookField.default).toBeNull()
    expect(lastBookField.isValid(null)).toBe(true)
    expect(lastBookField.isValid(VALID)).toBe(true)
    expect(lastBookField.isValid({ ...VALID, page: 0 })).toBe(false)
    expect(lastBookField.isValid(undefined)).toBe(false)
  })
})

describe('session.json with a stored lastBook', () => {
  function filesWith(session: Record<string, unknown>) {
    const warn = vi.fn<(message: string) => void>()
    const storage = {
      load: vi.fn((name: string) =>
        Promise.resolve({ data: structuredClone(name === 'session' ? session : {}), readOnly: false })
      ),
      save: vi.fn(() => Promise.resolve())
    }
    const files = createAppSavedFiles({
      storage: storage as never,
      log: { info: vi.fn(), warn, error: vi.fn() },
      testMode: true
    })
    return { files, warn }
  }

  it('F026_AC5_invalidStoredLastBookLoadsAsNull', async () => {
    const { files, warn } = filesWith({ window: WINDOW, lastBook: { ...VALID, page: 0 } })
    await files.session.load()

    const data = files.session.get().data
    expect(data.lastBook).toBeNull()
    expect(data.window).toEqual(WINDOW)
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toContain('lastBook')
    expect(line).not.toContain('Secret Title')
    expect(line).not.toContain('Books')
  })

  it('F026_AC5_validStoredLastBookIsKept', async () => {
    const { files, warn } = filesWith({ window: WINDOW, lastBook: VALID })
    await files.session.load()

    expect(files.session.get().data.lastBook).toEqual(VALID)
    expect(warn).not.toHaveBeenCalled()
  })

  it('F026_AC5_noStoredLastBookIsNull', async () => {
    const { files, warn } = filesWith({ window: WINDOW })
    await files.session.load()

    expect(files.session.get().data.lastBook).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('lastBookPathCheck', () => {
  it('F026_lastBookPathMustBeChosen', () => {
    const access = createBookAccess()
    access.allow('C:\\Books\\Secret Title.pdf')
    const check = lastBookPathCheck(access)

    expect(check('session', 'lastBook', { ...VALID, path: 'C:\\Books\\Other.pdf' })).toBe('not-chosen')
    expect(check('session', 'lastBook', VALID)).toBeNull()
    // The same file in another letter case is the same book (F-001's key).
    expect(check('session', 'lastBook', { ...VALID, path: 'c:\\books\\SECRET TITLE.PDF' })).toBeNull()

    // Everything else passes this rule: null, other fields, other files.
    expect(check('session', 'lastBook', null)).toBeNull()
    expect(check('session', 'window', { ...VALID, path: 'C:\\Books\\Other.pdf' })).toBeNull()
    expect(check('settings', 'lastBook', { ...VALID, path: 'C:\\Books\\Other.pdf' })).toBeNull()
    expect(check('settings', 'testA', 'x')).toBeNull()
  })
})
