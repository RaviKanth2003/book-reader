// F-060: the scan carries each book's saved page and page count.
import { win32 } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createFakeScanFs } from '../../../test-utils/fake-scan-fs'
import type { BookFs } from '../book-files'
import type { Covers } from './covers'
import { createLibrary, type LibraryDeps } from './library'
import type { ScanFs } from './library-scan'

const A = 'D:\\Books\\a.pdf'
const B = 'D:\\Books\\sub\\b.pdf'
/** The scan's key and the path key differ here, to show which one is used. */
const scanKeyOf = (path: string): string => `scan:${win32.resolve(path).toLowerCase()}`

function setup(positions: NonNullable<LibraryDeps['positions']>) {
  const scan = createFakeScanFs({ [A]: 'file', [B]: 'file' })
  const warn = vi.fn<(line: string) => void>()
  const library = createLibrary({
    settings: { get: () => ({ data: { libraryFolders: ['D:\\Books'] }, readOnly: false }) } as never,
    covers: { cached: () => Promise.resolve(new Set<string>()) } as unknown as Covers,
    titles: { get: () => ({ data: { titles: {} }, readOnly: false }) } as never,
    scanFs: scan.fs as ScanFs,
    bookFs: { stat: () => Promise.resolve({ isFile: () => true, size: 10, mtimeMs: 1 }) } as unknown as BookFs,
    access: { allow: () => undefined },
    bookKey: (path) => `path:${path.toLowerCase()}`,
    scanKeyOf,
    extraPaths: () => [],
    // neither book is in Recent
    recent: () => Promise.resolve([]),
    positions,
    chooseFolder: () => Promise.resolve(null),
    notify: () => undefined,
    log: { info: () => undefined, warn },
    now: () => 0
  })
  return { library, warn }
}

describe('library:scan positions (F-060)', () => {
  // Catches: fields only for Recent books, looked up by another key, set as 0 for an unread book,
  // a failed read of the positions emptying the Library.
  it('F060_AC3_scanCarriesPageAndPageCount', async () => {
    const positions = vi.fn<NonNullable<LibraryDeps['positions']>>((keys) =>
      Promise.resolve(new Map(keys.includes(scanKeyOf(A)) ? [[scanKeyOf(A), { page: 95, pageCount: 190 }]] : []))
    )
    const { library } = setup(positions)
    const books = (await library.scan()).books
    expect(books.find((b) => b.path === A)).toMatchObject({ page: 95, pageCount: 190 })
    const other = books.find((b) => b.path === B)
    expect(other).toBeDefined()
    expect(other).not.toHaveProperty('page')
    expect(other).not.toHaveProperty('pageCount')

    const broken = setup(() => Promise.reject(new Error('EIO')))
    const after = (await broken.library.scan()).books
    expect(after.map((b) => b.path).sort()).toEqual([A, B])
    for (const each of after) expect(each).not.toHaveProperty('page')
    expect(broken.warn).toHaveBeenCalledTimes(1)
  })
})
