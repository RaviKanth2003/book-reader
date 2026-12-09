import { win32 } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSkippedFolder, SCAN_LIMITS, scanLibrary, sortBooks, type ScanFs } from './library-scan'
import { createFakeScanFs, normKey as norm, type FakeKind as Kind } from '../../../test-utils/fake-scan-fs'

/** A fake file system over `entries`, as the scan's injected ScanFs. */
function fakeFs(entries: Record<string, Kind>, failures: { realpath?: string[]; readdir?: string[] } = {}) {
  const { fs, calls } = createFakeScanFs(entries, failures)
  return { fs: fs as ScanFs, calls }
}

const names = (books: Array<{ fileName: string }>): string[] => books.map((b) => b.fileName)

describe('scanLibrary', () => {
  it('F011_AC1_scanKeepsPdfsOfAnyCaseInSubfolders', async () => {
    const { fs } = fakeFs({
      'D:\\Books\\a.pdf': 'file',
      'D:\\Books\\B.PDF': 'file',
      'D:\\Books\\sub\\c.pdf': 'file',
      'D:\\Books\\sub\\Mixed.PdF': 'file',
      'D:\\Books\\notes.txt': 'file',
      'D:\\Books\\shortcut.lnk': 'file',
      'D:\\Books\\sub\\readme.md': 'file',
      'D:\\Books\\pdf': 'file',
      'D:\\Books\\fake.pdf.txt': 'file'
    })
    const result = await scanLibrary(['D:\\Books'], fs)
    expect(result.folders).toEqual([{ path: 'D:\\Books', status: 'ok' }])
    expect(result.truncated).toBe(false)
    expect(names(result.books)).toEqual(['a.pdf', 'B.PDF', 'c.pdf', 'Mixed.PdF'])
    expect(result.books.map((b) => b.path)).toEqual([
      'D:\\Books\\a.pdf',
      'D:\\Books\\B.PDF',
      'D:\\Books\\sub\\c.pdf',
      'D:\\Books\\sub\\Mixed.PdF'
    ])
  })

  it('F011_AC1_scanStopsAtDepth5AndAt5000Books', async () => {
    expect(SCAN_LIMITS).toEqual({ maxDepth: 5, maxBooks: 5000 })
    const { fs, calls } = fakeFs({
      'D:\\R\\l0.pdf': 'file',
      'D:\\R\\l1\\l1.pdf': 'file',
      'D:\\R\\l1\\l2\\l2.pdf': 'file',
      'D:\\R\\l1\\l2\\l3\\l3.pdf': 'file',
      'D:\\R\\l1\\l2\\l3\\l4\\l4.pdf': 'file',
      'D:\\R\\l1\\l2\\l3\\l4\\l5\\l5.pdf': 'file',
      'D:\\R\\l1\\l2\\l3\\l4\\l5\\l6\\l6.pdf': 'file'
    })
    const result = await scanLibrary(['D:\\R'], fs)
    expect(names(result.books)).toEqual(['l0.pdf', 'l1.pdf', 'l2.pdf', 'l3.pdf', 'l4.pdf', 'l5.pdf'])
    expect(result.folders).toEqual([{ path: 'D:\\R', status: 'ok' }])
    // the level 6 folder is not even listed
    expect(calls.readdir.map(norm)).not.toContain(norm('D:\\R\\l1\\l2\\l3\\l4\\l5\\l6'))

    // the limit is injectable: the 4th book sets `truncated`, the first 3 are the stable ones
    const flat = fakeFs({
      'D:\\F\\e.pdf': 'file',
      'D:\\F\\c.pdf': 'file',
      'D:\\F\\a.pdf': 'file',
      'D:\\F\\d.pdf': 'file',
      'D:\\F\\b.pdf': 'file'
    })
    const cut = await scanLibrary(['D:\\F'], flat.fs, { maxBooks: 3 })
    expect(cut.truncated).toBe(true)
    expect(names(cut.books)).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
    const again = await scanLibrary(['D:\\F'], flat.fs, { maxBooks: 3 })
    expect(names(again.books)).toEqual(names(cut.books))
    // exactly the limit is not truncated
    const three = fakeFs({ 'D:\\F\\a.pdf': 'file', 'D:\\F\\b.pdf': 'file', 'D:\\F\\c.pdf': 'file' })
    const exact = await scanLibrary(['D:\\F'], three.fs, { maxBooks: 3 })
    expect(exact.truncated).toBe(false)
    expect(exact.books).toHaveLength(3)
    // a smaller depth is injectable too
    const shallow = await scanLibrary(['D:\\R'], fs, { maxDepth: 1 })
    expect(names(shallow.books)).toEqual(['l0.pdf', 'l1.pdf'])
  })

  it('F011_AC1_scanSkipsHiddenAndSystemFolderNames', async () => {
    expect(isSkippedFolder('.git')).toBe(true)
    expect(isSkippedFolder('.hidden')).toBe(true)
    expect(isSkippedFolder('$RECYCLE.BIN')).toBe(true)
    expect(isSkippedFolder('System Volume Information')).toBe(true)
    expect(isSkippedFolder('Books')).toBe(false)
    expect(isSkippedFolder('git')).toBe(false)
    expect(isSkippedFolder('My.Folder')).toBe(false)

    const { fs } = fakeFs(
      {
        'D:\\Books\\keep.pdf': 'file',
        'D:\\Books\\.git\\hidden.pdf': 'file',
        'D:\\Books\\$RECYCLE.BIN\\bin.pdf': 'file',
        'D:\\Books\\System Volume Information\\sys.pdf': 'file',
        'D:\\Books\\ok\\inside.pdf': 'file',
        'D:\\Books\\locked\\secret.pdf': 'file'
      },
      { readdir: ['D:\\Books\\locked'] }
    )
    const result = await scanLibrary(['D:\\Books'], fs)
    expect(names(result.books)).toEqual(['inside.pdf', 'keep.pdf'])
    // an unlistable subfolder doesn't make the root unreachable
    expect(result.folders).toEqual([{ path: 'D:\\Books', status: 'ok' }])
  })

  it('F011_AC4_nestedFoldersGiveOneBookPerKey', async () => {
    const { fs } = fakeFs({
      'D:\\Books\\a.pdf': 'file',
      'D:\\Books\\sub\\b.pdf': 'file',
      'D:\\Books\\sub\\deep\\c.pdf': 'file'
    })
    const result = await scanLibrary(['D:\\Books', 'd:/books/sub'], fs)
    expect(result.folders).toEqual([
      { path: 'D:\\Books', status: 'ok' },
      { path: 'd:/books/sub', status: 'ok' }
    ])
    expect(names(result.books)).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
    // the first spelling found wins (root order)
    expect(result.books.map((b) => b.path)).toEqual([
      'D:\\Books\\a.pdf',
      'D:\\Books\\sub\\b.pdf',
      'D:\\Books\\sub\\deep\\c.pdf'
    ])
    // the other order: the inner root's spelling wins for its books
    const reversed = await scanLibrary(['d:/books/sub', 'D:\\Books'], fs)
    expect(names(reversed.books)).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
    expect(reversed.books.find((b) => b.fileName === 'b.pdf')?.path).toBe('d:\\books\\sub\\b.pdf')
  })

  it('F011_AC4_scanUsesTheInjectedKeyOf', async () => {
    const { fs } = fakeFs({ 'D:\\X\\one.pdf': 'file', 'D:\\X\\two.pdf': 'file', 'D:\\X\\three.pdf': 'file' })
    const result = await scanLibrary(['D:\\X'], fs, { keyOf: () => 'same-key' })
    expect(result.books).toHaveLength(1)
  })

  it('F011_AC4_unreachableRootIsMarkedOthersListed', async () => {
    const { fs } = fakeFs(
      {
        'D:\\Gone\\x.pdf': 'file',
        'E:\\Locked\\y.pdf': 'file',
        'F:\\Fine\\z.pdf': 'file'
      },
      { realpath: ['D:\\Gone'], readdir: ['E:\\Locked'] }
    )
    const result = await scanLibrary(['D:\\Gone', 'E:\\Locked', 'F:\\Fine'], fs)
    expect(result.folders).toEqual([
      { path: 'D:\\Gone', status: 'unreachable' },
      { path: 'E:\\Locked', status: 'unreachable' },
      { path: 'F:\\Fine', status: 'ok' }
    ])
    expect(names(result.books)).toEqual(['z.pdf'])
    // no roots at all
    expect(await scanLibrary([], fs)).toEqual({ folders: [], books: [], truncated: false })
  })

  it('F011_AC5_linksAndJunctionsAreSkipped', async () => {
    const { fs, calls } = fakeFs({
      'D:\\Books\\real.pdf': 'file',
      'D:\\Books\\linked.pdf': 'link-file',
      'D:\\Books\\junction': 'link-dir',
      'D:\\Books\\junction\\behind.pdf': 'file',
      'D:\\Books\\realdir\\inside.pdf': 'file'
    })
    const result = await scanLibrary(['D:\\Books'], fs)
    expect(names(result.books)).toEqual(['inside.pdf', 'real.pdf'])
    expect(calls.readdir.map(norm)).not.toContain(norm('D:\\Books\\junction'))
    // every folder and .pdf entry is checked with lstat
    expect(calls.lstat.map(norm)).toContain(norm('D:\\Books\\junction'))
    expect(calls.lstat.map(norm)).toContain(norm('D:\\Books\\linked.pdf'))
  })

  it('F011_AC5_aRootThatIsItselfALinkIsScanned', async () => {
    const { fs } = fakeFs({ 'D:\\Root': 'link-dir', 'D:\\Root\\a.pdf': 'file' })
    const result = await scanLibrary(['D:\\Root'], fs)
    expect(result.folders).toEqual([{ path: 'D:\\Root', status: 'ok' }])
    expect(names(result.books)).toEqual(['a.pdf'])
  })
})

describe('sortBooks', () => {
  const book = (path: string): { fileName: string; path: string } => ({
    fileName: win32.basename(path),
    path
  })

  it('F011_AC1_sortBooksNaturalCaseInsensitive', () => {
    const sorted = sortBooks([book('D:\\x\\c.pdf'), book('D:\\x\\B.PDF'), book('D:\\x\\a.pdf')])
    expect(names(sorted)).toEqual(['a.pdf', 'B.PDF', 'c.pdf'])

    expect(
      names(sortBooks([book('D:\\x\\book 10.pdf'), book('D:\\x\\book 2.pdf'), book('D:\\x\\Book 1.pdf')]))
    ).toEqual(['Book 1.pdf', 'book 2.pdf', 'book 10.pdf'])

    // the title is the name without .pdf: "a b.pdf" and "a.pdf" compare as "a b" and "a"
    expect(names(sortBooks([book('D:\\x\\a b.pdf'), book('D:\\x\\a.pdf')]))).toEqual(['a.pdf', 'a b.pdf'])

    // ties by full path
    expect(sortBooks([book('D:\\2\\A.pdf'), book('D:\\1\\a.pdf')]).map((b) => b.path)).toEqual([
      'D:\\1\\a.pdf',
      'D:\\2\\A.pdf'
    ])

    // does not change its input
    const input = [book('D:\\x\\b.pdf'), book('D:\\x\\a.pdf')]
    const copy = [...input]
    sortBooks(input)
    expect(input).toEqual(copy)
  })
})
