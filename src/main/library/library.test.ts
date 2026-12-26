import { win32 } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeScanFs, type FakeKind } from '../../../test-utils/fake-scan-fs'
import type { LibraryScan, RecentBook } from '../../shared/ipc'
import type { BookFs } from '../book-files'
import { coverFileName, coverStamp, type Covers } from './covers'
import { createLibrary, LibraryRefusal, MAX_LIBRARY_READ_BYTES, type LibraryDeps } from './library'
import type { ScanFs } from './library-scan'

const MIB = 1024 * 1024
const PDF = new Uint8Array(Buffer.from('%PDF-1.7\n%binary\n1 0 obj'))
const NOT_PDF = new Uint8Array(Buffer.from('just some text, not a book'))
const A = 'D:\\Books\\a.pdf'
const B = 'D:\\Books\\sub\\b.pdf'
const C = 'D:\\Books\\c.pdf'

function webp(length = 40): Uint8Array {
  const bytes = new Uint8Array(length)
  bytes.set([0x52, 0x49, 0x46, 0x46], 0)
  bytes.set([0x57, 0x45, 0x42, 0x50], 8)
  return bytes
}

/** The deterministic fake key: the lower-case path with every non-word character replaced. */
const keyOf = (path: string): string => `key_${win32.resolve(path).toLowerCase().replace(/\W/g, '_')}`

interface FileSpec {
  bytes?: Uint8Array
  /** What stat reports; default the bytes' length. */
  size?: number
  mtimeMs?: number
}

function setup(
  options: {
    folders?: string[]
    tree?: Record<string, FakeKind>
    failures?: { realpath?: string[]; readdir?: string[] }
    files?: Record<string, FileSpec>
    coverFiles?: Record<string, Uint8Array>
    extra?: () => readonly string[]
    recent?: RecentBook[]
    /** F-027: the entries of titles.json (book key → { stamp, title }). */
    titles?: Record<string, { stamp: string; title: string | null }>
    /** F-027: titles.patch rejects with an error of this name. */
    titlesPatchFails?: string
    /** F-062: the key without realpath, for a network path. */
    networkKey?: (path: string) => string
    scanKeyOf?: (path: string) => string
    bookKey?: (path: string) => string
    /** Whether the reader opened this path in this session. */
    openedThisSession?: (path: string) => boolean
    onOpen?: (path: string) => void
  } = {}
) {
  const tree: Record<string, FakeKind> = options.tree ?? { [A]: 'file', [B]: 'file', [C]: 'file' }
  const scan = createFakeScanFs(tree, options.failures)
  let folders = options.folders ?? ['D:\\Books']
  const patches: Array<{ libraryFolders: string[] }> = []
  const settings = {
    get: vi.fn(() => ({ data: { libraryFolders: [...folders] }, readOnly: false })),
    patch: vi.fn(async (changes: { libraryFolders?: string[] }) => {
      // a slow disk: another call can start before this one ends
      await Promise.resolve()
      await Promise.resolve()
      if (changes.libraryFolders !== undefined) {
        folders = [...changes.libraryFolders]
        patches.push({ libraryFolders: [...folders] })
      }
      return { data: { libraryFolders: [...folders] }, readOnly: false }
    })
  }

  const files: Record<string, FileSpec> = {
    [A]: { bytes: PDF, mtimeMs: 1000.7 },
    [B]: { bytes: PDF, mtimeMs: 2000 },
    [C]: { bytes: NOT_PDF, mtimeMs: 3000 },
    ...options.files
  }
  const bookFs = {
    stat: vi.fn((path: string) => {
      const spec = files[path] ?? files[Object.keys(files).find((k) => k.toLowerCase() === path.toLowerCase()) ?? '']
      if (spec === undefined) return Promise.reject(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }))
      return Promise.resolve({ isFile: () => true, size: spec.size ?? spec.bytes?.length ?? 0, mtimeMs: spec.mtimeMs ?? 0 })
    }),
    readFile: vi.fn((path: string) => {
      const spec = files[path]
      if (spec?.bytes === undefined) return Promise.reject(Object.assign(new Error('EIO'), { code: 'EIO' }))
      return Promise.resolve(new Uint8Array(spec.bytes))
    })
  }

  const coverFiles = new Map<string, Uint8Array>(Object.entries(options.coverFiles ?? {}))
  const covers = {
    cached: vi.fn(() => Promise.resolve(new Set(coverFiles.keys()))),
    read: vi.fn((key: string, stamp: string) => Promise.resolve(coverFiles.get(coverFileName(key, stamp)) ?? null)),
    readLatest: vi.fn<(key: string) => Promise<Uint8Array | null>>(() => Promise.resolve(null)),
    save: vi.fn(() => Promise.resolve())
  }

  let titleEntries: Record<string, { stamp: string; title: string | null }> = { ...(options.titles ?? {}) }
  const titles = {
    get: vi.fn(() => ({ data: { titles: titleEntries }, readOnly: false })),
    patch: vi.fn((changes: { titles?: Record<string, { stamp: string; title: string | null }> }) => {
      if (options.titlesPatchFails !== undefined) {
        return Promise.reject(Object.assign(new Error('could not write'), { name: options.titlesPatchFails }))
      }
      if (changes.titles !== undefined) titleEntries = { ...changes.titles }
      return Promise.resolve({ data: { titles: titleEntries }, readOnly: false })
    })
  }

  const access = { allow: vi.fn<(path: string) => void>() }
  const info = vi.fn<(line: string) => void>()
  const warn = vi.fn<(line: string) => void>()
  const notify = vi.fn<(message: string) => void>()
  const chooseFolder = vi.fn<() => Promise<string | null>>(() => Promise.resolve(null))
  const now = vi.fn<() => number>()
  now.mockReturnValueOnce(1000).mockReturnValue(1012)

  const deps: LibraryDeps = {
    settings: settings as never,
    covers: covers as unknown as Covers,
    titles: titles as never,
    scanFs: scan.fs as ScanFs,
    bookFs: bookFs as unknown as BookFs,
    access,
    bookKey: options.bookKey ?? keyOf,
    ...(options.networkKey === undefined ? {} : { networkKey: options.networkKey }),
    ...(options.scanKeyOf === undefined ? {} : { scanKeyOf: options.scanKeyOf }),
    ...(options.openedThisSession === undefined ? {} : { openedThisSession: options.openedThisSession }),
    ...(options.onOpen === undefined ? {} : { onOpen: options.onOpen }),
    extraPaths: options.extra ?? (() => []),
    recent: () => Promise.resolve(options.recent ?? []),
    chooseFolder,
    notify,
    log: { info, warn },
    now
  }
  const library = createLibrary(deps)
  const lines = (): string[] => [...info.mock.calls, ...warn.mock.calls].map((call) => String(call[0]))
  return { library, deps, scan, settings, patches, bookFs, covers, titles, entries: () => titleEntries, access, notify, chooseFolder, lines, folders: () => folders }
}

type Setup = ReturnType<typeof setup>

/** Nothing the page could notice or that touches the disk changed. */
function expectUntouched(w: Setup): void {
  expect(w.settings.patch).not.toHaveBeenCalled()
  expect(w.covers.save).not.toHaveBeenCalled()
  expect(w.covers.read).not.toHaveBeenCalled()
  expect(w.bookFs.readFile).not.toHaveBeenCalled()
  expect(w.access.allow).not.toHaveBeenCalled()
}

const attempt = (call: () => unknown): Promise<unknown> => Promise.resolve().then(call)
const scanOf = (scan: LibraryScan | null): string[] => (scan?.books ?? []).map((b) => b.path)

let w: Setup
beforeEach(() => {
  w = setup()
})

describe('every channel refuses what the latest scan did not return', () => {
  type Channel = 'library:read' | 'library:open' | 'library:get-cover' | 'library:save-cover' | 'library:remove-folder'
  const unlisted: Array<{ label: string; input: unknown; reason: string[] }> = [
    { label: 'an unlisted path', input: 'D:\\Other\\x.pdf', reason: ['not-allowed'] },
    { label: 'a .. spelling of a listed file', input: 'D:\\Books\\sub\\..\\a.pdf', reason: ['not-allowed'] },
    { label: 'a path through a junction', input: 'D:\\Books\\junction\\x.pdf', reason: ['not-allowed'] },
    { label: 'another case of a listed file', input: 'd:\\books\\a.pdf', reason: ['not-allowed'] },
    { label: 'a number', input: 42, reason: ['not-a-string'] },
    { label: 'null', input: null, reason: ['not-a-string'] },
    { label: 'an object', input: { toString: () => A }, reason: ['not-a-string'] }
  ]
  const calls: Array<{ channel: Channel; run: (input: unknown) => unknown }> = [
    { channel: 'library:read', run: (input) => w.library.read(input) },
    { channel: 'library:open', run: (input) => w.library.open(input) },
    { channel: 'library:get-cover', run: (input) => w.library.getCover(input) },
    { channel: 'library:save-cover', run: (input) => w.library.saveCover(input, webp()) }
  ]

  for (const { channel, run } of calls) {
    for (const { label, input, reason } of unlisted) {
      it(`F011_AC5_everyChannelRefusesUnlistedPaths: ${channel} with ${label}`, async () => {
        await w.library.scan()
        const before = w.lines().length
        const result = attempt(() => run(input))
        await expect(result).rejects.toBeInstanceOf(LibraryRefusal)
        await expect(result).rejects.toMatchObject({ channel })
        const error = (await result.catch((e: unknown) => e)) as LibraryRefusal
        expect(reason).toContain(error.reason)
        // state and file system untouched
        expectUntouched(w)
        // exactly one line with the channel and the reason, and no path in it
        const added = w.lines().slice(before)
        expect(added).toHaveLength(1)
        expect(added[0]).toContain(`[library] ${channel} refused: ${error.reason}`)
        expect(added[0]).not.toMatch(/Books|Other|junction|\.pdf/i)
      })
    }
  }

  const folderCases: Array<{ label: string; input: unknown; reason: string[] }> = [
    { label: 'an unlisted folder', input: 'D:\\Other', reason: ['unknown-folder'] },
    { label: 'a subfolder that is not listed', input: 'D:\\Books\\sub', reason: ['unknown-folder'] },
    { label: 'the parent of a listed folder', input: 'D:\\Books\\..', reason: ['unknown-folder'] },
    { label: 'a file of the library', input: A, reason: ['unknown-folder'] },
    { label: 'a number', input: 7, reason: ['not-a-string', 'unknown-folder'] },
    { label: 'undefined', input: undefined, reason: ['not-a-string', 'unknown-folder'] },
    { label: 'a list', input: ['D:\\Books'], reason: ['not-a-string', 'unknown-folder'] }
  ]
  for (const { label, input, reason } of folderCases) {
    it(`F011_AC5_everyChannelRefusesUnlistedPaths: library:remove-folder with ${label}`, async () => {
      await w.library.scan()
      const before = w.lines().length
      const result = attempt(() => w.library.removeFolder(input))
      await expect(result).rejects.toBeInstanceOf(LibraryRefusal)
      await expect(result).rejects.toMatchObject({ channel: 'library:remove-folder' })
      const error = (await result.catch((e: unknown) => e)) as LibraryRefusal
      expect(reason).toContain(error.reason)
      expectUntouched(w)
      expect(w.folders()).toEqual(['D:\\Books'])
      const added = w.lines().slice(before)
      expect(added).toHaveLength(1)
      expect(added[0]).toContain(`[library] library:remove-folder refused: ${error.reason}`)
      expect(added[0]).not.toMatch(/Books|Other/i)
    })
  }

  it('F011_AC5_nothingIsAllowedBeforeTheFirstScan', async () => {
    // the allow-list is the latest scan: with no scan yet, even a path in a library folder is refused
    await expect(attempt(() => w.library.read(A))).rejects.toBeInstanceOf(LibraryRefusal)
    await expect(attempt(() => w.library.open(A))).rejects.toBeInstanceOf(LibraryRefusal)
    expectUntouched(w)
  })
})

describe('library:save-cover and library:get-cover', () => {
  it('F011_AC5_saveCoverRejectsNonWebpAndOversize', async () => {
    await w.library.scan()
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0])
    const bad: Array<[string, unknown]> = [
      ['PNG bytes', png],
      ['empty bytes', new Uint8Array(0)],
      ['513 KB of WebP', webp(513 * 1024)],
      ['a string', 'RIFF....WEBP'],
      ['a plain array', Array.from(webp())],
      ['an ArrayBuffer', webp().buffer],
      ['null', null]
    ]
    for (const [label, bytes] of bad) {
      const before = w.lines().length
      const result = attempt(() => w.library.saveCover(A, bytes))
      await expect(result, label).rejects.toBeInstanceOf(LibraryRefusal)
      await expect(result, label).rejects.toMatchObject({ channel: 'library:save-cover', reason: 'not-webp' })
      expect(w.lines().slice(before), label).toHaveLength(1)
      expect(w.lines().slice(before)[0]).toContain('[library] library:save-cover refused: not-webp')
    }
    // nothing was written to covers\
    expect(w.covers.save).not.toHaveBeenCalled()
  })

  it('F011_AC2_saveCoverNamesTheFileFromTheKeyAndAFreshStamp', async () => {
    await w.library.scan()
    const bytes = webp(80)
    await w.library.saveCover(A, bytes)
    expect(w.covers.save).toHaveBeenCalledTimes(1)
    const [key, stamp, saved] = w.covers.save.mock.calls[0] as unknown as [string, string, Uint8Array]
    expect(key).toBe(keyOf(A))
    expect(stamp).toBe(coverStamp({ size: PDF.length, mtimeMs: 1000.7 }))
    expect(stamp).toBe(`${PDF.length}-1000`)
    expect([...saved]).toEqual([...bytes])
    // exactly 512 KB is fine
    await w.library.saveCover(B, webp(512 * 1024))
    expect(w.covers.save).toHaveBeenCalledTimes(2)
  })

  it('F011_AC2_getCoverGivesTheCachedBytesOrNull', async () => {
    const stampA = `${PDF.length}-1000`
    const cover = webp(60)
    w = setup({ coverFiles: { [coverFileName(keyOf(A), stampA)]: cover } })
    await w.library.scan()
    const bytes = await w.library.getCover(A)
    expect(bytes).not.toBeNull()
    expect([...(bytes as Uint8Array)]).toEqual([...cover])
    expect(await w.library.getCover(B)).toBeNull()
    // the page never chooses a file name: main reads by key and stamp
    expect(w.covers.read).toHaveBeenCalledWith(keyOf(A), stampA)
  })
})

describe('library:read', () => {
  it('F011_AC5_readOver128MiBRejectsWithInjectedStat', async () => {
    expect(MAX_LIBRARY_READ_BYTES).toBe(128 * MIB)
    w = setup({
      files: {
        [A]: { bytes: PDF, size: 128 * MIB + 1, mtimeMs: 1 },
        [B]: { bytes: PDF, size: 128 * MIB, mtimeMs: 1 }
      }
    })
    await w.library.scan()
    const before = w.lines().length
    const result = attempt(() => w.library.read(A))
    await expect(result).rejects.toBeInstanceOf(LibraryRefusal)
    await expect(result).rejects.toMatchObject({ channel: 'library:read', reason: 'too-large' })
    expect(w.bookFs.readFile).not.toHaveBeenCalled()
    const added = w.lines().slice(before)
    expect(added.filter((line) => line.includes('library:read refused: too-large'))).toHaveLength(1)
    expect(added.join('\n')).not.toMatch(/Books|a\.pdf/)

    // exactly at the limit still reads
    const ok = await w.library.read(B)
    expect(ok).toMatchObject({ ok: true, path: B, fileName: 'b.pdf' })
    expect(w.bookFs.readFile).toHaveBeenCalledTimes(1)
  })

  it('F011_AC5_readGivesTheBookResultShapeForFilesThatAreNotPdfs', async () => {
    await w.library.scan()
    const good = await w.library.read(A)
    expect(good).toMatchObject({ ok: true, path: A, fileName: 'a.pdf' })
    if (good.ok) expect([...good.bytes]).toEqual([...PDF])
    // header is not %PDF-
    expect(await w.library.read(C)).toEqual({ ok: false, path: C, fileName: 'c.pdf', reason: 'not-pdf' })
  })

  it('F011_AC5_readOfAFileThatCannotBeReadIsUnreadableNotARejection', async () => {
    w = setup({ files: { [A]: { size: 10, mtimeMs: 1 } } }) // readFile fails for it
    await w.library.scan()
    expect(await w.library.read(A)).toMatchObject({ ok: false, path: A, fileName: 'a.pdf', reason: 'unreadable' })
  })

  it('F011_AC2_readsDoneCountsOnlyCallsThatReachedTheFileSystem', async () => {
    await w.library.scan()
    expect(w.library.readsDone()).toBe(0)
    await attempt(() => w.library.read('D:\\Other\\x.pdf')).catch(() => undefined)
    await attempt(() => w.library.read(7)).catch(() => undefined)
    expect(w.library.readsDone()).toBe(0)
    await w.library.read(A)
    expect(w.library.readsDone()).toBe(1)
    await w.library.read(B)
    expect(w.library.readsDone()).toBe(2)
    // scanning, covers and open read no book
    await w.library.scan()
    await w.library.getCover(A)
    w.library.open(A)
    expect(w.library.readsDone()).toBe(2)
  })
})

describe('library:open', () => {
  it('F011_AC3_openAllowsAListedBookForF001AndReturnsTrue', async () => {
    await w.library.scan()
    expect(w.library.open(A)).toBe(true)
    expect(w.access.allow).toHaveBeenCalledExactlyOnceWith(A)
    expect(w.bookFs.readFile).not.toHaveBeenCalled()
  })
})

describe('library folders', () => {
  it('F011_AC1_addFolderIgnoresSameFolderTwiceAndStopsAtTwenty', async () => {
    // a cancelled dialog is null and changes nothing
    w.chooseFolder.mockResolvedValueOnce(null)
    expect(await w.library.addFolder()).toBeNull()
    expect(w.settings.patch).not.toHaveBeenCalled()

    // a new folder is saved with its resolved spelling and a fresh scan comes back
    w.chooseFolder.mockResolvedValueOnce('E:/Scans/')
    const added = await w.library.addFolder()
    expect(w.folders()).toEqual(['D:\\Books', 'E:\\Scans'])
    expect(w.settings.patch).toHaveBeenCalledTimes(1)
    expect(added?.folders.map((f) => f.path)).toEqual(['D:\\Books', 'E:\\Scans'])
    expect(w.notify).not.toHaveBeenCalled()

    // another spelling of a listed folder: the list is unchanged
    for (const spelling of ['d:/books/', 'D:\\BOOKS', 'D:\\Books\\sub\\..']) {
      w.settings.patch.mockClear()
      w.chooseFolder.mockResolvedValueOnce(spelling)
      const again = await w.library.addFolder()
      expect(again, spelling).not.toBeNull()
      expect(w.settings.patch, spelling).not.toHaveBeenCalled()
      expect(w.folders(), spelling).toEqual(['D:\\Books', 'E:\\Scans'])
    }

    // the 21st folder: the toast text, the list unchanged, the scan returned
    const twenty = Array.from({ length: 20 }, (_, i) => `F:\\Folder${i}`)
    const full = setup({ folders: twenty })
    full.chooseFolder.mockResolvedValueOnce('G:\\One more')
    const result = await full.library.addFolder()
    expect(full.notify).toHaveBeenCalledExactlyOnceWith('Book Reader can show up to 20 library folders.')
    expect(full.settings.patch).not.toHaveBeenCalled()
    expect(full.folders()).toEqual(twenty)
    expect(result).not.toBeNull()
    expect(result?.folders).toHaveLength(20)

    // the 20th still fits
    const nineteen = setup({ folders: twenty.slice(0, 19) })
    nineteen.chooseFolder.mockResolvedValueOnce('G:\\Twentieth')
    await nineteen.library.addFolder()
    expect(nineteen.folders()).toHaveLength(20)
    expect(nineteen.notify).not.toHaveBeenCalled()
  })

  it('F011_AC1_twoFoldersAddedAtOnceAreBothKept', async () => {
    w.chooseFolder.mockResolvedValueOnce('E:\\One').mockResolvedValueOnce('F:\\Two')
    await Promise.all([w.library.addFolder(), w.library.addFolder()])
    expect(w.folders().sort()).toEqual(['D:\\Books', 'E:\\One', 'F:\\Two'].sort())
  })

  it('F011_AC4_removeFolderPatchesOnlyTheList', async () => {
    w = setup({
      folders: ['D:\\Books', 'E:\\Scans'],
      tree: { [A]: 'file', [B]: 'file', 'E:\\Scans\\s.pdf': 'file' },
      files: { 'E:\\Scans\\s.pdf': { bytes: PDF, mtimeMs: 7 } }
    })
    await w.library.scan()
    // a spelling of a listed folder is the listed folder
    const after = await w.library.removeFolder('e:/scans/')
    expect(w.folders()).toEqual(['D:\\Books'])
    expect(w.settings.patch).toHaveBeenCalledTimes(1)
    expect(scanOf(after).sort()).toEqual([A, B].sort())
    // nothing else was touched: no cover written, no book read, nothing allowed for opening
    expect(w.covers.save).not.toHaveBeenCalled()
    expect(w.bookFs.readFile).not.toHaveBeenCalled()
    expect(w.access.allow).not.toHaveBeenCalled()
    // the removed folder's books are refused now (the new scan replaced the allow-list)
    await expect(attempt(() => w.library.open('E:\\Scans\\s.pdf'))).rejects.toBeInstanceOf(LibraryRefusal)
    expect(w.library.open(A)).toBe(true)
    // removing it again is an unlisted folder
    await expect(attempt(() => w.library.removeFolder('E:\\Scans'))).rejects.toMatchObject({
      reason: 'unknown-folder'
    })
  })
})

describe('library:restore-folder (ADV-04: Undo after removing a folder)', () => {
  const S = 'E:\\Scans\\s.pdf'
  const three = (): Setup =>
    setup({
      folders: ['D:\\Books', 'E:\\Scans', 'F:\\Other'],
      tree: { [A]: 'file', [B]: 'file', [S]: 'file' },
      files: { [S]: { bytes: PDF, mtimeMs: 7 } }
    })

  it('ADV04_restoreFolderPutsARemovedFolderBackInItsPlace', async () => {
    w = three()
    await w.library.removeFolder('E:\\Scans')
    expect(w.folders()).toEqual(['D:\\Books', 'F:\\Other'])
    // any spelling of the removed folder brings it back where it was, with its books
    const after = await w.library.restoreFolder('e:/scans/')
    expect(w.folders()).toEqual(['D:\\Books', 'E:\\Scans', 'F:\\Other'])
    expect(scanOf(after)).toContain(S)
    expect(w.library.open(S)).toBe(true)
    // once only: a second Undo is refused and changes nothing
    w.settings.patch.mockClear()
    await expect(attempt(() => w.library.restoreFolder('E:\\Scans'))).rejects.toMatchObject({
      channel: 'library:restore-folder',
      reason: 'unknown-folder'
    })
    expect(w.settings.patch).not.toHaveBeenCalled()
  })

  it('ADV04_restoreFolderRefusesWhatMainDidNotRemove', async () => {
    w = three()
    await w.library.scan()
    await w.library.removeFolder('E:\\Scans')
    w.settings.patch.mockClear()
    const before = w.lines().length
    const cases: Array<[string, unknown]> = [
      ['a folder never in the library', 'G:\\Elsewhere'],
      ['a listed folder', 'D:\\Books'],
      ['the parent of the removed folder', 'E:\\'],
      ['a folder inside the removed folder', 'E:\\Scans\\sub'],
      ['a number', 7],
      ['null', null]
    ]
    for (const [label, input] of cases) {
      const result = attempt(() => w.library.restoreFolder(input))
      await expect(result, label).rejects.toBeInstanceOf(LibraryRefusal)
      await expect(result, label).rejects.toMatchObject({ channel: 'library:restore-folder' })
    }
    expect(w.settings.patch).not.toHaveBeenCalled()
    expect(w.folders()).toEqual(['D:\\Books', 'F:\\Other'])
    const added = w.lines().slice(before)
    expect(added).toHaveLength(cases.length)
    for (const line of added) {
      expect(line).toMatch(/\[library\] library:restore-folder refused: (not-a-string|unknown-folder)/)
      expect(line).not.toMatch(/Books|Scans|Other|Elsewhere/i)
    }
    // the removed folder itself still comes back
    await w.library.restoreFolder('E:\\Scans')
    expect(w.folders()).toEqual(['D:\\Books', 'E:\\Scans', 'F:\\Other'])
  })

  it('ADV04_restoreFolderAfterTheFolderWasAddedAgainChangesNothing', async () => {
    w = three()
    await w.library.removeFolder('E:\\Scans')
    w.chooseFolder.mockResolvedValueOnce('E:\\Scans')
    await w.library.addFolder()
    expect(w.folders()).toEqual(['D:\\Books', 'F:\\Other', 'E:\\Scans'])
    w.settings.patch.mockClear()
    // the dialog added it back: Undo has nothing left to undo (no second copy)
    await expect(attempt(() => w.library.restoreFolder('E:\\Scans'))).rejects.toMatchObject({ reason: 'unknown-folder' })
    expect(w.settings.patch).not.toHaveBeenCalled()
    expect(w.folders()).toEqual(['D:\\Books', 'F:\\Other', 'E:\\Scans'])
  })

  it('ADV04_restoreFolderStopsAtTwentyFolders', async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => `F:\\Folder${i}`)
    w = setup({ folders: twenty })
    await w.library.removeFolder('F:\\Folder3')
    w.chooseFolder.mockResolvedValueOnce('G:\\New one')
    await w.library.addFolder()
    expect(w.folders()).toHaveLength(20)
    w.settings.patch.mockClear()
    const result = await w.library.restoreFolder('F:\\Folder3')
    expect(w.notify).toHaveBeenCalledExactlyOnceWith('Book Reader can show up to 20 library folders.')
    expect(w.settings.patch).not.toHaveBeenCalled()
    expect(result.folders).toHaveLength(20)
  })
})

describe('library:scan', () => {
  it('F011_AC1_scanListsSortedBooksWithFolderStatus', async () => {
    w = setup({
      folders: ['D:\\Books', 'X:\\Gone'],
      failures: { realpath: ['X:\\Gone'] },
      tree: { [A]: 'file', 'D:\\Books\\B.PDF': 'file', [B]: 'file', 'D:\\Books\\notes.txt': 'file' },
      files: { 'D:\\Books\\B.PDF': { bytes: PDF, mtimeMs: 5 } }
    })
    const result = await w.library.scan()
    expect(result.folders).toEqual([
      { path: 'D:\\Books', status: 'ok' },
      { path: 'X:\\Gone', status: 'unreachable' }
    ])
    expect(result.books.map((b) => b.fileName)).toEqual(['a.pdf', 'B.PDF', 'b.pdf'])
    expect(result.books.every((b) => b.cover === 'missing')).toBe(true)
    expect(result.books.every((b) => b.title.state === 'unread')).toBe(true)
    expect(result.truncated).toBe(false)
  })

  it('F011_AC2_scanMarksCachedOnlyForTheSameStamp', async () => {
    const stampA = `${PDF.length}-1000`
    w = setup({
      coverFiles: {
        [coverFileName(keyOf(A), stampA)]: webp(), // current stamp: cached
        [coverFileName(keyOf(B), '1-1')]: webp() // an old stamp: missing
      }
    })
    const result = await w.library.scan()
    const cover = (path: string): string | undefined => result.books.find((b) => b.path === path)?.cover
    expect(cover(A)).toBe('cached')
    expect(cover(B)).toBe('missing')
    expect(cover(C)).toBe('missing')
    // covers\ is listed once per scan, not once per book
    expect(w.covers.cached).toHaveBeenCalledTimes(1)
  })

  it('F011_AC2_onlyTheNewestOfTwoOverlappingScansSetsTheAllowList', async () => {
    w = setup({ files: { 'D:\\Books\\new.pdf': { bytes: PDF, mtimeMs: 9 } } })
    await w.library.scan()
    // scan 1 starts and waits inside the file system
    let release!: () => void
    w.scan.state.hold = new Promise<void>((resolve) => {
      release = resolve
    })
    const first = w.library.scan()
    await new Promise((resolve) => setTimeout(resolve, 0))
    // the folder changes; scan 2 runs to the end
    w.scan.state.hold = null
    delete w.scan.entries[A]
    w.scan.entries['D:\\Books\\new.pdf'] = 'file'
    const second = await w.library.scan()
    expect(scanOf(second)).toContain('D:\\Books\\new.pdf')
    expect(scanOf(second)).not.toContain(A)
    // the older scan finishes last
    release()
    await first
    expect(w.library.open('D:\\Books\\new.pdf')).toBe(true)
    await expect(attempt(() => w.library.open(A))).rejects.toBeInstanceOf(LibraryRefusal)
  })

  it('F011_AC5_extraPathsStayAllowedAcrossScans', async () => {
    const recent = 'D:\\Elsewhere\\recent.pdf'
    w = setup({ extra: () => [recent] })
    await w.library.scan()
    expect(w.library.open(recent)).toBe(true)
    expect(w.library.open(A)).toBe(true)
  })

  it('F012_backlog_recentPathsGetCoversWithTheSameLimits', async () => {
    const elsewhere = 'D:\\Elsewhere\\recent.pdf'
    const huge = 'D:\\Elsewhere\\huge.pdf'
    w = setup({
      extra: () => [elsewhere, huge],
      files: { [elsewhere]: { bytes: PDF, mtimeMs: 5000 }, [huge]: { size: MAX_LIBRARY_READ_BYTES + 1 } }
    })
    await w.library.scan()

    // a Recent book outside the folders is read and its cover saved like a library book's
    expect(await w.library.read(elsewhere)).toMatchObject({ ok: true, path: elsewhere })
    const bytes = webp()
    await w.library.saveCover(elsewhere, bytes)
    expect(w.covers.save).toHaveBeenCalledWith(keyOf(elsewhere), coverStamp({ size: PDF.length, mtimeMs: 5000 }), bytes)
    // the same size and WebP limits
    await expect(attempt(() => w.library.read(huge))).rejects.toMatchObject({ reason: 'too-large' })
    await expect(attempt(() => w.library.saveCover(elsewhere, NOT_PDF))).rejects.toMatchObject({ reason: 'not-webp' })
    await expect(attempt(() => w.library.saveCover(elsewhere, webp(512 * 1024 + 1)))).rejects.toMatchObject({
      reason: 'not-webp'
    })
    // a path that is neither scanned nor recent is still refused
    await expect(attempt(() => w.library.saveCover('D:\\Elsewhere\\other.pdf', webp()))).rejects.toMatchObject({
      reason: 'not-allowed'
    })
    expect(w.covers.save).toHaveBeenCalledTimes(1)
  })

  it('F012_AC2_scanCarriesRecentAndRecentPathsOpenable', async () => {
    const elsewhere = 'D:\\Elsewhere\\recent.pdf'
    const recent: RecentBook[] = [
      { path: elsewhere, fileName: 'recent.pdf', page: 4, pageCount: 9, exists: true },
      { path: A, fileName: 'a.pdf', page: 1, pageCount: 0, exists: true }
    ]
    w = setup({ recent, extra: () => [elsewhere] })

    const scan = await w.library.scan()

    // F-027: main adds each Recent book's title state (nothing cached here: unread)
    expect(scan.recent).toEqual(recent.map((book) => ({ ...book, title: { state: 'unread' } })))
    // the library's own fields are as before
    expect(scanOf(scan).sort()).toEqual([A, B, C].sort())
    expect(w.library.open(elsewhere)).toBe(true)
    expect(w.access.allow).toHaveBeenCalledWith(elsewhere)
    // another unlisted path is still refused
    await expect(attempt(() => w.library.open('D:\\Elsewhere\\other.pdf'))).rejects.toBeInstanceOf(LibraryRefusal)
    expect(w.access.allow).toHaveBeenCalledTimes(1)
  })

  // Catches: any library call that touches a Recent share path the reader did not open in this
  // session (a planted session.json would make the app contact a network host), and a share book
  // that stays unchecked after it was opened or that is in a library folder.
  it('F012_backlog_recentShareNotOpenedThisSessionIsNeverTouched', async () => {
    const share = '\\\\nas\\books\\far.pdf'
    const bare = '//nas2/books/bare.pdf'
    const cover = webp()
    const opened = new Set<string>()
    const bookKey = vi.fn(keyOf)
    const recent = [share, bare].map((path) => ({ path, fileName: win32.basename(path), page: 1, pageCount: 0, exists: true }))
    w = setup({
      recent,
      extra: () => [share, bare],
      files: { [share]: { bytes: PDF, mtimeMs: 5000 } },
      titles: { [`net_${share}`]: { stamp: '1-1', title: 'Far title' } },
      bookKey,
      networkKey: (path) => `net_${path}`,
      openedThisSession: (path) => opened.has(path),
      onOpen: (path) => opened.add(path)
    })
    w.covers.readLatest.mockImplementation((key) => Promise.resolve(key === `net_${share}` ? cover : null))
    const touched = (): string[] =>
      [...w.bookFs.stat.mock.calls, ...w.bookFs.readFile.mock.calls, ...bookKey.mock.calls]
        .map(([path]) => path)
        .filter((path) => /^[\\/]{2}/.test(path))

    const scan = await w.library.scan()
    expect(touched()).toEqual([])
    // the saved title is shown whatever its stamp; with none, the page has nothing to read
    expect(scan.recent?.map((book) => book.title)).toEqual([
      { state: 'read', title: 'Far title' },
      { state: 'read', title: null }
    ])
    // the page's own calls while the Library draws
    expect(await w.library.getCover(share)).toBe(cover)
    expect(await w.library.getCover(bare)).toBeNull()
    expect(await w.library.read(share)).toEqual({ ok: false, path: share, fileName: 'far.pdf', reason: 'unreadable', notOpened: true })
    await w.library.saveCover(share, webp())
    await w.library.saveTitle(share, 'Planted')
    expect(w.covers.save).not.toHaveBeenCalled()
    expect(w.titles.patch).not.toHaveBeenCalled()
    expect(touched()).toEqual([])

    // the reader can still open it, and then it is read like any other book
    await expect(attempt(() => w.library.open('\\\\evil\\x\\y.pdf'))).rejects.toBeInstanceOf(LibraryRefusal)
    expect([...opened]).toEqual([])
    expect(w.library.open(share)).toBe(true)
    expect([...opened]).toEqual([share])
    expect(await w.library.read(share)).toMatchObject({ ok: true })
    expect((await w.library.scan()).recent?.[0]?.title).toEqual({ state: 'unread' })
    expect(touched()).toContain(share)
    expect(touched()).not.toContain(bare)
  })

  it('F012_backlog_aShareBookInALibraryFolderIsStillRead', async () => {
    const share = '\\\\nas\\books\\far.pdf'
    w = setup({
      folders: ['\\\\nas\\books'],
      tree: { [share]: 'file' },
      extra: () => [share],
      files: { [share]: { bytes: PDF, mtimeMs: 5000 } },
      titles: { [keyOf(share)]: { stamp: `${PDF.length}-5000`, title: 'Far title' } },
      openedThisSession: () => false
    })
    // also in the first scan, before the allow-list holds it
    expect((await w.library.scan()).books[0]?.title).toEqual({ state: 'read', title: 'Far title' })
    expect(await w.library.read(share)).toMatchObject({ ok: true })
  })

  it('F011_AC5_scanLogLineHasCountsNeverPaths', async () => {
    w = setup({
      folders: ['D:\\Books', 'X:\\Gone'],
      failures: { realpath: ['X:\\Gone'] },
      tree: { [A]: 'file', [B]: 'file', [C]: 'file' }
    })
    await w.library.scan()
    const scanLines = w.lines().filter((line) => line.includes('scan:'))
    expect(scanLines).toEqual(['[library] scan: 3 books, 1 folders unreachable (12 ms)'])
    for (const line of w.lines()) expect(line).not.toMatch(/Books|Gone|\.pdf|D:|X:/)
  })
})

describe('library:save-title and the titles in a scan (F-027)', () => {
  const STAMP_A = `${PDF.length}-1000`
  const STAMP_B = `${PDF.length}-2000`

  it('F027_AC6_saveTitleChecksAndCuts', async () => {
    await w.library.scan()

    // Refused: not a string, not listed, and a title that is not a string or null, or too long.
    const bad: Array<[string, unknown, unknown, string]> = [
      ['a number as path', 42, 'T', 'not-a-string'],
      ['null as path', null, 'T', 'not-a-string'],
      ['an unlisted path', 'D:\\Other\\x.pdf', 'T', 'not-allowed'],
      ['another case of a listed file', 'd:\\books\\a.pdf', 'T', 'not-allowed'],
      ['a number as title', A, 42, 'bad-title'],
      ['undefined as title', A, undefined, 'bad-title'],
      ['a list as title', A, ['x'], 'bad-title'],
      ['an object as title', A, { toString: () => 'x' }, 'bad-title'],
      ['4,001 characters', A, 'x'.repeat(4001), 'bad-title'],
      ['4,001 code points of astral characters', A, '\u{1F4DA}'.repeat(4001), 'bad-title']
    ]
    for (const [label, path, title, reason] of bad) {
      const before = w.lines().length
      const result = attempt(() => w.library.saveTitle(path, title))
      await expect(result, label).rejects.toBeInstanceOf(LibraryRefusal)
      await expect(result, label).rejects.toMatchObject({ channel: 'library:save-title', reason })
      const added = w.lines().slice(before)
      expect(added, label).toHaveLength(1)
      expect(added[0], label).toContain(`[library] library:save-title refused: ${reason}`)
      expect(added[0], label).not.toMatch(/xxx|Books|Other|\.pdf/i)
    }
    expect(w.titles.patch).not.toHaveBeenCalled()

    // Exactly 4,000 characters is accepted (and cut to 400); null means "read, none".
    await w.library.saveTitle(A, 'y'.repeat(4000))
    expect(w.entries()[keyOf(A)]).toEqual({ stamp: STAMP_A, title: 'y'.repeat(400) })
    await w.library.saveTitle(B, null)
    expect(w.entries()[keyOf(B)]).toEqual({ stamp: STAMP_B, title: null })
  })

  it('F027_AC6_saveTitleCutsAt400CodePointsAndComputesKeyAndStamp', async () => {
    await w.library.scan()
    // 399 letters, then a surrogate pair as the 400th code point, then more: the pair is not split.
    const title = `${'a'.repeat(399)}\u{1F4DA}${'b'.repeat(100)}`
    await w.library.saveTitle(A, title)
    const saved = w.entries()[keyOf(A)]
    expect(saved?.title).toBe(`${'a'.repeat(399)}\u{1F4DA}`)
    expect([...(saved?.title ?? '')]).toHaveLength(400)
    // main computed the key and the stamp itself
    expect(Object.keys(w.entries())).toEqual([keyOf(A)])
    expect(saved?.stamp).toBe(STAMP_A)
  })

  it('F027_AC6_aNewStampReplacesTheOldEntryAndOtherEntriesStay', async () => {
    w = setup({
      titles: {
        [keyOf(A)]: { stamp: '1-1', title: 'Old title' },
        [keyOf('D:\\Gone\\moved.pdf')]: { stamp: '5-5', title: 'Moved away' }
      }
    })
    await w.library.scan()
    await w.library.saveTitle(A, 'New title')
    expect(w.titles.patch).toHaveBeenCalledTimes(1)
    expect(w.entries()[keyOf(A)]).toEqual({ stamp: STAMP_A, title: 'New title' })
    // an entry for a book that is gone is kept (spec section 8.1)
    expect(w.entries()[keyOf('D:\\Gone\\moved.pdf')]).toEqual({ stamp: '5-5', title: 'Moved away' })
    expect(Object.keys(w.entries())).toHaveLength(2)
  })

  it('F027_AC8_anEqualEntryIsNotWrittenAgain', async () => {
    w = setup({ titles: { [keyOf(A)]: { stamp: STAMP_A, title: 'Same' } } })
    await w.library.scan()
    await w.library.saveTitle(A, 'Same')
    expect(w.titles.patch).not.toHaveBeenCalled()
    // a different title for the same stamp is written
    await w.library.saveTitle(A, 'Different')
    expect(w.titles.patch).toHaveBeenCalledTimes(1)
    expect(w.entries()[keyOf(A)]).toEqual({ stamp: STAMP_A, title: 'Different' })
  })

  it('F027_AC8_aRecentBookOutsideTheFoldersCanSaveItsTitle', async () => {
    const elsewhere = 'D:\\Elsewhere\\recent.pdf'
    w = setup({
      extra: () => [elsewhere],
      files: { [elsewhere]: { bytes: PDF, mtimeMs: 5000 } }
    })
    await w.library.scan()
    await w.library.saveTitle(elsewhere, 'Outside title')
    expect(w.entries()[keyOf(elsewhere)]).toEqual({ stamp: `${PDF.length}-5000`, title: 'Outside title' })
    await expect(attempt(() => w.library.saveTitle('D:\\Elsewhere\\other.pdf', 'x'))).rejects.toMatchObject({
      reason: 'not-allowed'
    })
  })

  it('F027_AC5_aFailedWriteIsCaughtAndNeverLogsTheTitle', async () => {
    w = setup({ titlesPatchFails: 'EIOError' })
    await w.library.scan()
    const before = w.lines().length
    await expect(w.library.saveTitle(A, 'Secret Title Text')).resolves.toBeUndefined()
    const added = w.lines().slice(before)
    expect(added.length).toBeGreaterThanOrEqual(1)
    expect(added.join('\n')).toContain('EIOError')
    expect(added.join('\n')).not.toContain('Secret')
    expect(added.join('\n')).not.toMatch(/Books|\.pdf/)
  })

  it('F027_AC7_scanReturnsTitleStates', async () => {
    const elsewhere = 'D:\\Elsewhere\\recent.pdf'
    const recent: RecentBook[] = [
      { path: elsewhere, fileName: 'recent.pdf', page: 4, pageCount: 9, exists: true },
      { path: A, fileName: 'a.pdf', page: 1, pageCount: 0, exists: true }
    ]
    w = setup({
      recent,
      extra: () => [elsewhere],
      files: { [elsewhere]: { bytes: PDF, mtimeMs: 5000 } },
      titles: {
        [keyOf(A)]: { stamp: STAMP_A, title: 'A title' }, // current stamp: read
        [keyOf(B)]: { stamp: STAMP_B, title: null }, // read, none
        [keyOf(C)]: { stamp: '1-1', title: 'Stale' }, // another stamp: unread
        [keyOf(elsewhere)]: { stamp: `${PDF.length}-5000`, title: 'Outside' },
        [keyOf('D:\\Gone\\moved.pdf')]: { stamp: '9-9', title: 'Moved' }
      }
    })
    const result = await w.library.scan()
    const title = (path: string): unknown => result.books.find((b) => b.path === path)?.title
    expect(title(A)).toEqual({ state: 'read', title: 'A title' })
    expect(title(B)).toEqual({ state: 'read', title: null })
    expect(title(C)).toEqual({ state: 'unread' })
    // recents get their title by key and stamp
    expect(result.recent?.find((r) => r.path === elsewhere)?.title).toEqual({ state: 'read', title: 'Outside' })
    expect(result.recent?.find((r) => r.path === A)?.title).toEqual({ state: 'read', title: 'A title' })
    // a scan writes nothing, and the moved book's entry is still in the file
    expect(w.titles.patch).not.toHaveBeenCalled()
    expect(w.entries()[keyOf('D:\\Gone\\moved.pdf')]).toEqual({ stamp: '9-9', title: 'Moved' })
  })

  it('F027_AC7_aStatFailureOrANewStampIsUnread', async () => {
    // The ghost has an entry, but its file cannot be stat-ed (the fake knows no such file): unread
    w = setup({
      tree: { [A]: 'file', 'D:\\Books\\ghost.pdf': 'file' },
      titles: {
        [keyOf(A)]: { stamp: '1-1', title: 'Old stamp' },
        [keyOf('D:\\Books\\ghost.pdf')]: { stamp: '1-1', title: 'Ghost' }
      }
    })
    const result = await w.library.scan()
    expect(result.books.map((b) => b.title)).toEqual([{ state: 'unread' }, { state: 'unread' }])
  })
})

describe('the key of a known book (F-062)', () => {
  // Catches: a network book's key taken through `bookKey`'s realpath (the share is contacted by
  // only looking at its record), or a scanned book keyed differently from its scan.
  it('F062_AC5_networkBookNeverTouched', async () => {
    const shares = ['\\\\nas\\books\\far.pdf', '//nas/books/other.pdf']
    const bookKey = vi.fn(keyOf)
    const networkKey = vi.fn((path: string) => `net_${path}`)
    const scanKeyOf = vi.fn((path: string) => `scan_${keyOf(path)}`)
    const s = setup({ extra: () => shares, bookKey, networkKey, scanKeyOf })
    await s.library.scan()
    bookKey.mockClear()
    s.bookFs.stat.mockClear()
    s.bookFs.readFile.mockClear()
    const realpath = vi.spyOn(s.scan.fs, 'realpath')
    const library = s.library as unknown as { bookKeyOfKnown(path: string): string }

    for (const share of shares) expect(library.bookKeyOfKnown(share)).toBe(`net_${share}`)
    expect(library.bookKeyOfKnown(A)).toBe(`scan_${keyOf(A)}`)
    expect(bookKey).not.toHaveBeenCalled()
    expect(realpath).not.toHaveBeenCalled()
    expect(s.bookFs.stat).not.toHaveBeenCalled()
    expect(s.bookFs.readFile).not.toHaveBeenCalled()

    // a local book outside the folders keeps its usual key
    expect(library.bookKeyOfKnown('E:\\Other\\x.pdf')).toBe(keyOf('E:\\Other\\x.pdf'))
  })
})

describe('shelfBook (F-057)', () => {
  interface Shelving {
    shelfBook(path: unknown): Promise<unknown>
  }
  const shelving = (w: Setup): Shelving => w.library as unknown as Shelving

  // Catches: any path accepted (the page could make book files for files it names), a `..` spelling,
  // a file that is gone, Recent-only books refused, another key than the scan's.
  it('F057_AC9_shelfBookRefusals', async () => {
    const recentOnly = 'E:\\Loose\\r.pdf'
    const s = setup({ extra: () => [recentOnly], files: { [recentOnly]: { bytes: PDF } } })
    await s.library.scan()
    const refused = async (input: unknown, reason: string): Promise<void> => {
      await expect(shelving(s).shelfBook(input), String(input)).resolves.toEqual({ ok: false, reason })
    }
    await refused(42, 'invalid')
    await refused(null, 'invalid')
    await refused('D:\\Other\\x.pdf', 'not-listed')
    await refused('D:\\Books\\sub\\..\\a.pdf', 'not-listed')
    await expect(shelving(s).shelfBook(A)).resolves.toEqual({ ok: true, path: A, key: keyOf(A) })
    await expect(shelving(s).shelfBook(recentOnly)).resolves.toEqual({ ok: true, path: recentOnly, key: keyOf(recentOnly) })
    s.bookFs.stat.mockImplementation(() => Promise.reject(Object.assign(new Error('ENOENT'), { code: 'ENOENT' })))
    await refused(A, 'missing')

    // the scan's own key, where it differs from the path key
    const scanned = setup({ scanKeyOf: (path) => `scan_${path.toLowerCase()}` })
    await scanned.library.scan()
    await expect(shelving(scanned).shelfBook(A)).resolves.toMatchObject({ ok: true, key: `scan_${A.toLowerCase()}` })
  })
})
