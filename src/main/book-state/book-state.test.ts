import { existsSync } from 'node:fs'
import { readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  deferred,
  FIXED_NOW,
  fsError,
  makeFs,
  makeHarness,
  makeTempFolder,
  type Harness,
  type TempFolder
} from '../../../test-utils/storage-harness'
import { identity, RAHULA_PATH } from '../../../test-utils/highlights'
import type { BookIdentity, StorageNotice } from '../../shared/ipc'
import { bookKey } from '../highlights/book-key'
import type { RecentEntry } from '../saved/recent-books'
import { nodeStorageFs, type StorageFs } from '../storage/storage-fs'
import { createBookStates, type BookStates } from './book-state'
import { wrapBookStateNotices } from './book-state-notices'

const failing = (): string => {
  throw new Error('ENOENT')
}
const KEY = bookKey(RAHULA_PATH, failing)
const KEY8 = KEY.slice(0, 8)
const OPENED = identity()
const CHANGED = identity({ fileSize: 999 })
const OTHER_PATH = 'D:\\Books\\Other.pdf'
const OTHER = identity({ path: OTHER_PATH, fingerprint: 'fp-other', pageCount: 20, fileSize: 500 })
const OTHER_KEY = bookKey(OTHER_PATH, failing)
const THIRD_PATH = 'D:\\Books\\Third.pdf'
const THIRD = identity({ path: THIRD_PATH, fingerprint: 'fp-third', pageCount: 30, fileSize: 700 })
const BLOCKED_PATH = 'D:\\Blocked\\x.pdf'

let tmp: TempFolder
let h: Harness
let info: ReturnType<typeof vi.fn<(message: string) => void>>
let warn: ReturnType<typeof vi.fn<(message: string) => void>>
let bookNames: Map<string, string>
let sessionData: { recentBooks: RecentEntry[] }
let sessionPatch: ReturnType<typeof vi.fn<(changes: { recentBooks: RecentEntry[] }) => Promise<unknown>>>
let existing: Set<string>

const fileOf = (key = KEY): string => join(tmp.dir, `${key}.json`)
const raw = (key = KEY): Promise<string> => readFile(fileOf(key), 'utf8')
const parsed = async (
  key = KEY
): Promise<{ schemaVersion: number; book: unknown; page: number; direction?: unknown; pageOffset?: unknown }> =>
  JSON.parse(await raw(key))
const listing = async (): Promise<string[]> => (await readdir(tmp.dir)).sort()
const lines = (): string[] => [...info.mock.calls, ...warn.mock.calls].map(([line]) => String(line))
const recentPaths = (): string[] => sessionData.recentBooks.map((entry) => entry.path)

async function seed(
  page: unknown,
  options: { book?: unknown; schemaVersion?: number; key?: string; direction?: unknown; pageOffset?: unknown } = {}
): Promise<string> {
  const book = 'book' in options ? options.book : OPENED
  const text = JSON.stringify(
    {
      schemaVersion: options.schemaVersion ?? 1,
      book,
      page,
      ...('direction' in options ? { direction: options.direction } : {}),
      ...('pageOffset' in options ? { pageOffset: options.pageOffset } : {})
    },
    null,
    2
  )
  await writeFile(fileOf(options.key ?? KEY), text, 'utf8')
  return text
}

function make(
  options: {
    fs?: StorageFs
    harness?: Harness
    realpath?: (path: string) => string
    exists?: (path: string) => Promise<boolean>
    /** The app's notice wrapper (as index.ts wires it): the storage's sink. */
    notices?: ReturnType<typeof wrapBookStateNotices>
  } = {}
): BookStates {
  const storage = (options.harness ?? h).create({
    ...(options.fs === undefined ? {} : { fs: options.fs }),
    ...(options.notices === undefined ? {} : { notify: options.notices })
  })
  return createBookStates({
    storage,
    access: { isAllowed: (path) => path !== BLOCKED_PATH },
    session: {
      get: () => ({ data: sessionData, readOnly: false }),
      patch: (changes: Partial<{ recentBooks: RecentEntry[] }>) => sessionPatch(changes as never)
    } as never,
    log: { info, warn },
    bookNames,
    exists: options.exists ?? ((path) => Promise.resolve(existing.has(path))),
    now: () => FIXED_NOW,
    realpath: options.realpath ?? failing,
    // F-057: true unless the file is surely absent
    ...({ hasFile: (key: string) => Promise.resolve(existsSync(fileOf(key))) } as object)
  })
}

beforeEach(async () => {
  tmp = await makeTempFolder()
  h = makeHarness(tmp.dir)
  info = vi.fn<(message: string) => void>()
  warn = vi.fn<(message: string) => void>()
  bookNames = new Map()
  sessionData = { recentBooks: [] }
  sessionPatch = vi.fn((changes: { recentBooks: RecentEntry[] }) => {
    sessionData = { recentBooks: structuredClone(changes.recentBooks) }
    return Promise.resolve({ data: sessionData, readOnly: false })
  })
  existing = new Set([RAHULA_PATH, OTHER_PATH, THIRD_PATH])
})
afterEach(async () => {
  await tmp.cleanup()
})

describe('book state module: load and setPage', () => {
  it('F012_AC1_loadWithoutFileGivesPageOneWritesNothing', async () => {
    const states = make()
    const result = await states.load(OPENED)
    expect(result).toEqual({ bookKey: KEY, status: 'ok', page: 1, direction: null, pageOffset: 0, bookmarks: [], readOnly: false })
    expect(await listing()).toEqual([])
    expect(bookNames.get(KEY)).toBe('Rahula.pdf')
  })

  it('F012_AC1_setPageWritesIdentityAndPage', async () => {
    const states = make()
    await states.load(OPENED)

    await states.setPage(OPENED, 12)

    // at resolve, the file is on disk
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 12, direction: null, pageOffset: 0, bookmarks: [], shelfIds: [] })
    // a restart sees the page
    const again = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(again).toEqual({ bookKey: KEY, status: 'ok', page: 12, direction: null, pageOffset: 0, bookmarks: [], readOnly: false })
    // the log line has the key start and the page, never the path
    expect(lines()).toContain(`[book-state] ${KEY8}: saved (page 12)`)
    expect(lines()).toContain(`[book-state] ${KEY8}: opened (page 1)`)
    const joined = lines().join('\n').toLowerCase()
    expect(joined).not.toContain(RAHULA_PATH.toLowerCase())
    expect(joined).not.toContain('rahula')
    expect(joined).not.toContain(KEY)
  })

  it('F012_AC1_setPageIgnoredForUnloadedOrOtherIdentity', async () => {
    const states = make()
    // not loaded this session
    let before = lines().length
    await expect(states.setPage(OPENED, 5)).resolves.toBeUndefined()
    expect(lines().length).toBe(before + 1)
    expect(lines().at(-1)).toContain('[book-state]')
    expect(lines().at(-1)).toContain('ignored setPage')
    expect(await listing()).toEqual([])

    await states.load(OPENED)
    const others: Array<[string, BookIdentity]> = [
      ['fingerprint', identity({ fingerprint: 'fp-other' })],
      ['fileSize', identity({ fileSize: 1001 })],
      ['pageCount', identity({ pageCount: 66 })]
    ]
    for (const [label, other] of others) {
      before = lines().length
      await expect(states.setPage(other, 5), label).resolves.toBeUndefined()
      expect(lines().length, label).toBe(before + 1)
      expect(lines().at(-1), label).toContain('ignored setPage')
      expect(lines().at(-1)?.toLowerCase(), label).not.toContain('d:\\')
      expect(await listing(), label).toEqual([])
    }
  })

  it('F012_AC1_pageAbovePageCountLoadsAsPageOne', async () => {
    const small = identity({ pageCount: 40 })
    const bytes = await seed(50, { book: small })
    const result = await make().load(small)
    expect(result.status).toBe('ok')
    expect(result.page).toBe(1)
    expect(await raw()).toBe(bytes)
    // control: a page inside the count is used
    await seed(40, { book: small })
    expect((await make({ harness: makeHarness(tmp.dir) }).load(small)).page).toBe(40)
  })

  it('F012_AC1_flushAllWaitsForPendingSaves', async () => {
    const renameReached = deferred()
    const release = deferred()
    const fs = makeFs({
      rename: async (from, to) => {
        renameReached.resolve()
        await release.promise
        return nodeStorageFs.rename(from, to)
      }
    })
    const states = make({ fs })
    await states.load(OPENED)
    expect(Object.keys(states.flushAll())).toEqual([`books\\${KEY}.json`])

    const pending = states.setPage(OPENED, 44)
    await renameReached.promise
    const flush = states.flushAll()[`books\\${KEY}.json`]
    expect(flush).toBeDefined()
    let flushed = false
    void flush?.then(() => {
      flushed = true
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(flushed).toBe(false)
    expect(existsSync(fileOf())).toBe(false)

    release.resolve()
    await flush
    expect(flushed).toBe(true)
    await pending
    expect((await parsed()).page).toBe(44)
  })
})

describe('book state module: changed books (F-007 identity rule)', () => {
  it('F012_AC3_changedLoadPageOneFirstWriteKeepsAside', async () => {
    const bytes = await seed(50, { book: CHANGED })
    const states = make()

    const result = await states.load(OPENED)

    expect(result).toEqual({ bookKey: KEY, status: 'changed', page: 1, direction: null, pageOffset: 0, bookmarks: [], readOnly: false })
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])

    await states.setPage(OPENED, 3)

    expect(await readFile(join(tmp.dir, `${KEY}.changed-20261120-143005.json`), 'utf8')).toBe(bytes)
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 3, direction: null, pageOffset: 0, bookmarks: [], shelfIds: [] })
    // the book is ok now, and a later page does not keep another file aside
    await states.setPage(OPENED, 4)
    expect((await parsed()).page).toBe(4)
    expect(await listing()).toEqual([`${KEY}.changed-20261120-143005.json`, `${KEY}.json`])
    const next = await states.load(OPENED)
    expect(next).toEqual({ bookKey: KEY, status: 'ok', page: 4, direction: null, pageOffset: 0, bookmarks: [], readOnly: false })
  })

  it('F012_AC3_keepAsideFailureLeavesOldFile', async () => {
    const bytes = await seed(50, { book: CHANGED })
    const fs = makeFs({
      rename: (from, to) =>
        from.endsWith(`${KEY}.json`) ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to)
    })
    const states = make({ fs })
    await states.load(OPENED)

    await expect(states.setPage(OPENED, 3)).resolves.toBeUndefined()

    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
    const again = await states.load(OPENED)
    expect(again.status).toBe('changed')
    expect(again.page).toBe(1)
  })
})

describe('book state module: damaged, newer and failing files', () => {
  it('F012_AC4_damagedFileGivesPageOneKeptAside', async () => {
    await writeFile(fileOf(), '{broken', 'utf8')
    const otherBytes = await seed(7, { book: OTHER, key: OTHER_KEY })
    const states = make()

    const result = await states.load(OPENED)

    expect(result).toEqual({ bookKey: KEY, status: 'ok', page: 1, direction: null, pageOffset: 0, bookmarks: [], readOnly: false })
    expect(await readFile(join(tmp.dir, `${KEY}.corrupt-20261120-143005.json`), 'utf8')).toBe('{broken')
    expect(h.notices.map((n) => n.kind)).toEqual(['recovered'])
    // another book is unaffected
    expect((await states.load(OTHER)).page).toBe(7)
    expect(await raw(OTHER_KEY)).toBe(otherBytes)
    expect(h.notices.map((n) => n.kind)).toEqual(['recovered'])
  })

  it('F012_AC4_newerVersionServesPageNeverWrites', async () => {
    const bytes = await seed(30, { schemaVersion: 999 })
    const states = make()

    const result = await states.load(OPENED)
    expect(result.status).toBe('ok')
    expect(result.page).toBe(30)
    expect(result.readOnly).toBe(true)

    await expect(states.setPage(OPENED, 5)).resolves.toBeUndefined()
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])

    // newer version and a changed identity: no keep-aside rename either
    const changedBytes = await seed(30, { schemaVersion: 999, book: CHANGED })
    const other = make({ harness: makeHarness(tmp.dir) })
    const changed = await other.load(OPENED)
    expect(changed.status).toBe('changed')
    expect(changed.readOnly).toBe(true)
    expect(changed.page).toBe(1)
    await other.setPage(OPENED, 5)
    expect(await raw()).toBe(changedBytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  it('F012_AC4_failedSaveKeepsPageNextSetPageRetries', async () => {
    const failNext = { on: true }
    const fs = makeFs({
      rename: (from, to) => {
        if (failNext.on) {
          failNext.on = false
          return Promise.reject(fsError('EACCES'))
        }
        return nodeStorageFs.rename(from, to)
      }
    })
    const states = make({ fs })
    await states.load(OPENED)

    await expect(states.setPage(OPENED, 5)).resolves.toBeUndefined()
    expect(h.notices.map((n) => n.kind)).toEqual(['save-failed'])
    expect(existsSync(fileOf())).toBe(false)

    await states.setPage(OPENED, 9)
    expect((await parsed()).page).toBe(9)
    const restarted = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(restarted.page).toBe(9)
  })

  it('F012_AC4_badLoadRefusedOneLogLineNoPath', async () => {
    const states = make()
    const secret = 'D:\\Secret\\Hidden Title.pdf'
    const rows: Array<[string, unknown, RegExp]> = [
      ['a number', 5, /\(/],
      ['null', null, /\(/],
      ['a string', 'D:\\Secret\\Hidden Title.pdf', /\(/],
      ['path not chosen', identity({ path: BLOCKED_PATH }), /not-chosen/],
      ['a relative path', identity({ path: 'Secret\\Hidden Title.pdf' }), /path/],
      ['page count 0', identity({ pageCount: 0, path: secret }), /pageCount/]
    ]
    for (const [label, input, reason] of rows) {
      const before = lines().length
      await expect(states.load(input), label).rejects.toBeInstanceOf(Error)
      expect(lines().length, `${label}: exactly one line`).toBe(before + 1)
      const line = lines().at(-1) ?? ''
      expect(line, label).toContain('[book-state]')
      expect(line, label).toContain('book-state:load')
      expect(line, label).toMatch(reason)
      expect(line.toLowerCase(), label).not.toContain('d:\\')
      expect(line.toLowerCase(), label).not.toContain('hidden title')
      expect(line.toLowerCase(), label).not.toContain('secret')
    }
    expect(await listing()).toEqual([])
    expect(sessionPatch).not.toHaveBeenCalled()
    expect(recentPaths()).toEqual([])
  })
})

describe('book state module: the Recent list', () => {
  it('F012_AC2_loadMovesBookToFrontOfRecentBooks', async () => {
    const states = make()

    await states.load(OPENED)
    expect(sessionPatch).toHaveBeenLastCalledWith({
      recentBooks: [{ path: RAHULA_PATH, openedAt: FIXED_NOW.toISOString() }]
    })
    await states.load(OTHER)
    expect(recentPaths()).toEqual([OTHER_PATH, RAHULA_PATH])
    expect(states.recentPaths()).toEqual([OTHER_PATH, RAHULA_PATH])

    // a changed book moves to the front too
    await seed(10, { book: { ...THIRD, fileSize: 1 }, key: bookKey(THIRD_PATH, failing) })
    expect((await states.load(THIRD)).status).toBe('changed')
    expect(recentPaths()).toEqual([THIRD_PATH, OTHER_PATH, RAHULA_PATH])
    await states.load(OTHER)
    expect(recentPaths()).toEqual([OTHER_PATH, THIRD_PATH, RAHULA_PATH])

    // the same book through another spelling: one entry, still three in all
    await states.load(identity({ path: 'd:/books/RAHULA.pdf' }))
    expect(sessionData.recentBooks).toHaveLength(3)
    expect(sessionData.recentBooks[0] && bookKey(sessionData.recentBooks[0].path, failing)).toBe(KEY)
    expect(await listing()).toEqual([bookKey(THIRD_PATH, failing) + '.json'])
  })

  it('B11_recentScanLeavesADamagedFileAndItsToastUntilItsBookOpens', async () => {
    await writeFile(fileOf(), '{broken', 'utf8')
    sessionData = { recentBooks: [{ path: RAHULA_PATH, openedAt: '2026-11-19T10:00:00.000Z' }] }
    const seen: StorageNotice[] = []
    const states = make({ notices: wrapBookStateNotices((notice) => seen.push(notice), (key) => bookNames.get(key)) })

    // browsing the library: the card shows page 1, the damaged file is left as it is, no toast
    expect((await states.recent())[0]).toMatchObject({ path: RAHULA_PATH, page: 1, pageCount: 0 })
    expect(await listing()).toEqual([`${KEY}.json`])
    expect(await raw()).toBe('{broken')
    expect(seen).toEqual([])
    await states.recent()
    expect(seen).toEqual([])

    // opening the book shows the toast, once
    expect((await states.load(OPENED)).page).toBe(1)
    expect(seen.map((notice) => notice.message)).toEqual([
      'Couldn\'t read the reading position and bookmarks for "Rahula.pdf". They were kept aside and the book opens at the first page.'
    ])
    expect(await readFile(join(tmp.dir, `${KEY}.corrupt-20261120-143005.json`), 'utf8')).toBe('{broken')
    await states.load(OPENED)
    await states.recent()
    expect(seen).toHaveLength(1)
  })

  it('F012_AC4_damagedFileNoticeShowsOnOpenAfterRecentLoadAndRestart', async () => {
    await writeFile(fileOf(), '{broken', 'utf8')
    sessionData = { recentBooks: [{ path: RAHULA_PATH, openedAt: '2026-11-19T10:00:00.000Z' }] }
    const seen: StorageNotice[] = []
    const notices = (): ReturnType<typeof wrapBookStateNotices> =>
      wrapBookStateNotices((notice) => seen.push(notice), (key) => bookNames.get(key))

    // first session: only browsing the library, then the app closes before the book opens
    const first = make({ notices: notices() })
    expect((await first.recent())[0]).toMatchObject({ path: RAHULA_PATH, page: 1, pageCount: 0 })
    await Promise.all(Object.values(first.flushAll()))
    expect(seen).toEqual([])

    // next session (a new module on the same folder): opening the book still tells the reader
    const second = make({ notices: notices() })
    expect((await second.load(OPENED)).page).toBe(1)
    expect(seen.map((notice) => notice.message)).toEqual([
      'Couldn\'t read the reading position and bookmarks for "Rahula.pdf". They were kept aside and the book opens at the first page.'
    ])
    expect(await readFile(join(tmp.dir, `${KEY}.corrupt-20261120-143005.json`), 'utf8')).toBe('{broken')
  })

  it('F012_AC1_v02LastBookWritesBooksFileOnceAndGoesFirstInRecent', async () => {
    sessionData = { recentBooks: [{ path: OTHER_PATH, openedAt: '2026-11-18T10:00:00.000Z' }] }
    const lastBook = { ...OPENED, page: 40 }
    const states = make()

    await states.keepLastBookPage(lastBook)

    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 40, direction: null, pageOffset: 0, bookmarks: [], shelfIds: [] })
    expect(recentPaths()).toEqual([RAHULA_PATH, OTHER_PATH])
    expect((await states.load(OPENED)).page).toBe(40)
    expect(lines().join('\n')).not.toContain('Rahula')

    // a book that has its file: nothing written, Recent unchanged
    await seed(9, { book: OTHER, key: OTHER_KEY })
    const before = await raw(OTHER_KEY)
    sessionPatch.mockClear()
    await make().keepLastBookPage({ ...OTHER, page: 3 })
    expect(await raw(OTHER_KEY)).toBe(before)
    expect(sessionPatch).not.toHaveBeenCalled()
  })

  it('F012_AC2_recentReadsPagesAndExists', async () => {
    sessionData = {
      recentBooks: [
        { path: THIRD_PATH, openedAt: '2026-11-19T10:00:00.000Z' },
        { path: OTHER_PATH, openedAt: '2026-11-18T10:00:00.000Z' }
      ]
    }
    await seed(7, { book: OTHER, key: OTHER_KEY })
    existing = new Set([RAHULA_PATH, THIRD_PATH]) // Other.pdf was deleted
    const states = make()
    await states.load(OPENED)
    await states.setPage(OPENED, 12)

    const recent = await states.recent()

    expect(recent).toEqual([
      { path: RAHULA_PATH, fileName: 'Rahula.pdf', page: 12, pageCount: 65, exists: true },
      // no file: page 1, count 0
      { path: THIRD_PATH, fileName: 'Third.pdf', page: 1, pageCount: 0, exists: true },
      // from its file; the PDF is gone
      { path: OTHER_PATH, fileName: 'Other.pdf', page: 7, pageCount: 20, exists: false }
    ])
  })

  // Catches: a planted or restored session.json that makes the app contact a network host while the
  // Library draws (exists or realpath on a share), and an opened share book that is never checked.
  it('F012_backlog_recentShareNotOpenedThisSessionIsNeverTouched', async () => {
    const share = '\\\\nas\\books\\Far.pdf'
    const slashes = '//nas2/books/Near.pdf'
    const shareKey = bookKey(share, failing)
    sessionData = {
      recentBooks: [share, slashes, OTHER_PATH].map((path) => ({ path, openedAt: '2026-11-18T10:00:00.000Z' }))
    }
    await seed(7, { book: identity({ path: share, pageCount: 20 }), key: shareKey })
    const realpath = vi.fn<(path: string) => string>(failing)
    const exists = vi.fn((path: string) => Promise.resolve(existing.has(path)))
    const states = make({ realpath, exists })
    const touched = (): string[] =>
      [...realpath.mock.calls, ...exists.mock.calls].map(([path]) => path).filter((path) => /^[\\/]{2}/.test(path))

    const recent = await states.recent()

    expect(touched()).toEqual([])
    // still listed with its saved page, and not called missing: nobody looked
    expect(recent[0]).toEqual({ path: share, fileName: 'Far.pdf', page: 7, pageCount: 20, exists: true })
    expect(recent[1]).toMatchObject({ path: slashes, exists: true })
    // control: a book on a drive is checked as before
    expect(exists).toHaveBeenCalledWith(OTHER_PATH)

    // opening a drive book, or removing it, looks at no share either
    await states.load(OPENED)
    await states.remove(OTHER_PATH)
    expect(touched()).toEqual([])

    // the reader opens the share book: from now on it is checked, and only it
    await states.load(identity({ path: share, pageCount: 20 }))
    const after = await states.recent()
    expect(after.find((book) => book.path === share)?.exists).toBe(false)
    expect(exists).toHaveBeenCalledWith(share)
    expect(touched().some((path) => path.includes('nas2'))).toBe(false)
  })

  // Catches: a moved share book that never shows Missing: its file can't be read, so `load` never
  // runs, and only the reader's request to open it tells main to look.
  it('F012_backlog_goneShareBookIsMissingAfterTheReaderAskedToOpenIt', async () => {
    const share = '\\\\nas\\books\\Far.pdf'
    const other = '\\\\nas2\\books\\Near.pdf'
    sessionData = { recentBooks: [share, other].map((path) => ({ path, openedAt: '2026-11-18T10:00:00.000Z' })) }
    const exists = vi.fn(() => Promise.resolve(false))
    const states = make({ realpath: failing, exists })
    expect((await states.recent()).map((book) => book.exists)).toEqual([true, true])
    expect(exists).not.toHaveBeenCalled()

    states.markOpened(share)

    expect((await states.recent()).map((book) => book.exists)).toEqual([false, true])
    expect(exists.mock.calls).toEqual([[share]])
  })

  it('F012_AC3_removeDropsEntryOnly', async () => {
    sessionData = {
      recentBooks: [
        { path: RAHULA_PATH, openedAt: '2026-11-19T10:00:00.000Z' },
        { path: OTHER_PATH, openedAt: '2026-11-18T10:00:00.000Z' }
      ]
    }
    const bytes = await seed(7, { book: OTHER, key: OTHER_KEY })
    const states = make()

    const left = await states.remove('d:/books/OTHER.PDF')

    expect(left.map((book) => book.path)).toEqual([RAHULA_PATH])
    expect(recentPaths()).toEqual([RAHULA_PATH])
    expect(await raw(OTHER_KEY)).toBe(bytes)
    expect(await listing()).toEqual([`${OTHER_KEY}.json`])
    expect(lines().some((line) => line.includes('removed from recent'))).toBe(true)

    // an unknown path changes nothing
    const patches = sessionPatch.mock.calls.length
    const same = await states.remove('D:\\Books\\unknown.pdf')
    expect(same.map((book) => book.path)).toEqual([RAHULA_PATH])
    expect(sessionPatch.mock.calls.length).toBe(patches)

    // a non-string rejects with one line naming the channel, not the value
    for (const input of [5, null, { toString: () => RAHULA_PATH }]) {
      const before = lines().length
      await expect(states.remove(input)).rejects.toBeInstanceOf(Error)
      expect(lines().length).toBe(before + 1)
      expect(lines().at(-1)).toContain('recent:remove')
    }
    expect(recentPaths()).toEqual([RAHULA_PATH])
  })

  it('F012_AC3_removeNeverLooksUpThePagePath', async () => {
    // gap-report-v0.3 blocker 1: the page's string never reaches the disk (a UNC path would make
    // main contact a remote host); only listed paths are ever resolved
    sessionData = {
      recentBooks: [
        { path: RAHULA_PATH, openedAt: '2026-11-19T10:00:00.000Z' },
        { path: OTHER_PATH, openedAt: '2026-11-18T10:00:00.000Z' }
      ]
    }
    const realpath = vi.fn<(path: string) => string>(failing)
    const states = make({ realpath })
    const looked = (): string[] => realpath.mock.calls.map(([path]) => path)

    // an unlisted UNC path: nothing changes, and it is never looked up
    const patches = sessionPatch.mock.calls.length
    const same = await states.remove('\\\\evil-host\\share\\x.pdf')
    expect(same.map((book) => book.path)).toEqual([RAHULA_PATH, OTHER_PATH])
    expect(sessionPatch.mock.calls.length).toBe(patches)
    expect(looked().some((path) => path.toLowerCase().includes('evil-host'))).toBe(false)

    // another spelling of a listed book still removes it, without looking up that spelling
    const left = await states.remove('d:/books/OTHER.PDF')
    expect(left.map((book) => book.path)).toEqual([RAHULA_PATH])
    expect(looked()).not.toContain('d:\\books\\OTHER.PDF')

    // a string that is no book path rejects before any lookup: one line, channel, field, reason
    const rows: Array<[string, string, string]> = [
      ['100,000 characters', `D:\\${'x'.repeat(100_000)}.pdf`, 'too-long'],
      ['relative', 'Other.pdf', 'invalid-value'],
      ['not a pdf', 'D:\\Books\\Other.txt', 'invalid-value'],
      ['a NUL character', 'D:\\Books\\Oth\u0000er.pdf', 'invalid-value']
    ]
    for (const [label, input, reason] of rows) {
      const before = lines().length
      const calls = realpath.mock.calls.length
      await expect(states.remove(input), label).rejects.toBeInstanceOf(Error)
      expect(lines().length, label).toBe(before + 1)
      expect(lines().at(-1), label).toContain('recent:remove')
      expect(lines().at(-1), label).toContain('"path"')
      expect(lines().at(-1), label).toContain(reason)
      expect(realpath.mock.calls.length, label).toBe(calls)
    }
    expect(recentPaths()).toEqual([RAHULA_PATH])
  })
})

// F-021: `direction` per book, written by setDirection (book-state:set-direction).
describe('book state module: direction (F-021)', () => {
  it('F021_AC1_loadReturnsSavedDirection', async () => {
    const states = make()
    // never set: null
    expect((await states.load(OPENED)).direction).toBeNull()

    const result = await states.setDirection(KEY, 'rtl')

    expect(result).toEqual({ direction: 'rtl', readOnly: false })
    // at resolve, the file is on disk with the identity, the default page and the direction
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 1, direction: 'rtl', pageOffset: 0, bookmarks: [], shelfIds: [] })
    // the same session and a restart both see it
    expect((await states.load(OPENED)).direction).toBe('rtl')
    const again = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(again).toEqual({ bookKey: KEY, status: 'ok', page: 1, direction: 'rtl', pageOffset: 0, bookmarks: [], readOnly: false })
    // the other direction replaces it, and the page of an earlier save is kept
    await states.setPage(OPENED, 9)
    await states.setDirection(KEY, 'ltr')
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 9, direction: 'ltr', pageOffset: 0, bookmarks: [], shelfIds: [] })
    // the log lines have no path and no title
    const joined = lines().join('\n').toLowerCase()
    expect(joined).not.toContain(RAHULA_PATH.toLowerCase())
    expect(joined).not.toContain('rahula')
  })

  it('F021_AC1_loadReturnsDirectionOfASeededFile', async () => {
    await seed(7, { direction: 'ltr' })
    expect(await make().load(OPENED)).toEqual({
      bookKey: KEY,
      status: 'ok',
      page: 7,
      direction: 'ltr',
      pageOffset: 0,
      bookmarks: [],
      readOnly: false
    })
    // a value that is neither 'ltr' nor 'rtl' nor null is not valid: the default (null) is used
    await seed(7, { direction: 'up' })
    const damaged = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(damaged.direction).toBeNull()
    expect(damaged.page).toBe(7)
  })

  it('F021_AC3_changedBookDirectionNullAndKeptAside', async () => {
    const bytes = await seed(50, { book: CHANGED, direction: 'rtl' })
    const states = make()

    const result = await states.load(OPENED)

    // the saved direction belongs to the old file: not used
    expect(result).toEqual({ bookKey: KEY, status: 'changed', page: 1, direction: null, pageOffset: 0, bookmarks: [], readOnly: false })
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])

    await expect(states.setDirection(KEY, 'ltr')).resolves.toEqual({ direction: 'ltr', readOnly: false })

    // F-007 AC-4's steps: the old file kept aside unchanged, a fresh file with the new identity
    expect(await readFile(join(tmp.dir, `${KEY}.changed-20261120-143005.json`), 'utf8')).toBe(bytes)
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 1, direction: 'ltr', pageOffset: 0, bookmarks: [], shelfIds: [] })
    expect(await listing()).toEqual([`${KEY}.changed-20261120-143005.json`, `${KEY}.json`])
    // the book is ok now: the next load returns the new direction
    expect(await states.load(OPENED)).toEqual({
      bookKey: KEY,
      status: 'ok',
      page: 1,
      direction: 'ltr',
      pageOffset: 0,
      bookmarks: [],
      readOnly: false
    })
  })

  it('F021_AC3_keepAsideFailureLeavesOldFile', async () => {
    const bytes = await seed(50, { book: CHANGED, direction: 'rtl' })
    const fs = makeFs({
      rename: (from, to) =>
        from.endsWith(`${KEY}.json`) ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to)
    })
    const states = make({ fs })
    await states.load(OPENED)

    // like setPage: when keeping the old file aside fails, nothing changes
    await states.setDirection(KEY, 'ltr').catch(() => undefined)

    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
    expect((await states.load(OPENED)).direction).toBeNull()
  })

  it('F021_AC3_setDirectionCheckTable', async () => {
    const states = make()
    await states.load(OPENED)
    // OTHER is known to the module (its entry exists for the Recent list) but was never loaded
    sessionData = { recentBooks: [{ path: OTHER_PATH, openedAt: '2026-11-18T10:00:00.000Z' }] }
    const otherBytes = await seed(7, { book: OTHER, key: OTHER_KEY })
    await states.recent()
    const before = await listing()

    const rows: Array<[string, unknown, unknown, string, string]> = [
      ['a number as key', 5, 'rtl', 'bookKey', 'not-a-string'],
      ['null as key', null, 'rtl', 'bookKey', 'not-a-string'],
      ['an unknown key', 'f'.repeat(32), 'rtl', 'bookKey', 'not-loaded'],
      ['a key never loaded (only in Recent)', OTHER_KEY, 'rtl', 'bookKey', 'not-loaded'],
      ['"up"', KEY, 'up', 'direction', 'not-ltr-or-rtl'],
      ['null direction', KEY, null, 'direction', 'not-ltr-or-rtl'],
      ['a number direction', KEY, 1, 'direction', 'not-ltr-or-rtl'],
      ['an object direction', KEY, { toString: () => 'rtl' }, 'direction', 'not-ltr-or-rtl']
    ]
    for (const [label, key, direction, field, reason] of rows) {
      const count = lines().length
      await expect(states.setDirection(key, direction), label).rejects.toBeInstanceOf(Error)
      expect(lines().length, `${label}: exactly one line`).toBe(count + 1)
      const line = lines().at(-1) ?? ''
      expect(line, label).toContain('[book-state]')
      expect(line, label).toContain('book-state:set-direction')
      expect(line, label).toContain(field)
      expect(line, label).toContain(reason)
      expect(line.toLowerCase(), label).not.toContain('d:\\')
      expect(line.toLowerCase(), label).not.toContain('rahula')
    }
    // nothing was saved
    expect(await listing()).toEqual(before)
    expect(await raw(OTHER_KEY)).toBe(otherBytes)
    expect((await states.load(OPENED)).direction).toBeNull()
  })

  it('F021_AC3_setDirectionRefusesBadKeyBeforeQueueing', async () => {
    // gap-report-v0.3 blocker 1: a bad or unknown key is refused during the call itself, before
    // it is queued (the queue keeps one chain per key it ever saw)
    const states = make()
    await states.load(OPENED)
    sessionData = { recentBooks: [{ path: OTHER_PATH, openedAt: '2026-11-18T10:00:00.000Z' }] }
    await states.recent()
    const before = await listing()

    const rows: Array<[string, string, string]> = [
      ['100,000 characters', 'a'.repeat(100_000), 'not-a-book-key'],
      ['33 hex characters', 'a'.repeat(33), 'not-a-book-key'],
      ['upper case hex', KEY.toUpperCase(), 'not-a-book-key'],
      ['not hex', 'g'.repeat(32), 'not-a-book-key'],
      ['an unknown key', 'f'.repeat(32), 'not-loaded'],
      ['a key never loaded (only in Recent)', OTHER_KEY, 'not-loaded']
    ]
    for (const [label, key, reason] of rows) {
      const count = lines().length
      const call = states.setDirection(key, 'rtl')
      // refused synchronously: the line is already written when the call returns
      expect(lines().length, `${label}: refused during the call`).toBe(count + 1)
      expect(lines().at(-1), label).toContain('book-state:set-direction')
      expect(lines().at(-1), label).toContain('bookKey')
      expect(lines().at(-1), label).toContain(reason)
      await expect(call, label).rejects.toBeInstanceOf(Error)
      expect(lines().length, label).toBe(count + 1)
    }
    expect(await listing()).toEqual(before)
    // the loaded book still works
    await expect(states.setDirection(KEY, 'rtl')).resolves.toEqual({ direction: 'rtl', readOnly: false })
  })

  it('F021_AC3_readOnlyFileKeepsFileUnchanged', async () => {
    const bytes = await seed(30, { schemaVersion: 999 })
    const states = make()
    expect((await states.load(OPENED)).readOnly).toBe(true)

    await expect(states.setDirection(KEY, 'rtl')).resolves.toEqual({ direction: 'rtl', readOnly: true })

    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])

    // newer version and a changed identity: no keep-aside rename either
    const changedBytes = await seed(30, { schemaVersion: 999, book: CHANGED })
    const other = make({ harness: makeHarness(tmp.dir) })
    expect((await other.load(OPENED)).status).toBe('changed')
    await expect(other.setDirection(KEY, 'ltr')).resolves.toEqual({ direction: 'ltr', readOnly: true })
    expect(await raw()).toBe(changedBytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  it('F021_AC3_rapidSetDirectionLastWins', async () => {
    const states = make()
    await states.load(OPENED)

    // started back to back, no await between: the per-book queue keeps the order
    const results = await Promise.all([
      states.setDirection(KEY, 'rtl'),
      states.setDirection(KEY, 'rtl'),
      states.setDirection(KEY, 'ltr')
    ])

    expect(results.map((result) => result.direction)).toEqual(['rtl', 'rtl', 'ltr'])
    expect((await parsed()).direction).toBe('ltr')
    const again = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(again.direction).toBe('ltr')
  })
})

// F-040: `pageOffset` per book, written by setPageOffset (book-state:set-page-offset).
describe('book state module: page offset (F-040)', () => {
  const CHANNEL = 'book-state:set-page-offset'

  // Catches: an offset that is not saved with the identity, not returned by load, lost on a
  // restart, or that changes the saved page; a log line with the number, path or title.
  it('F040_AC6_setPageOffsetSavedAndLoaded', async () => {
    const states = make()
    expect((await states.load(OPENED)).pageOffset).toBe(0)
    await states.setPage(OPENED, 9)

    const result = await states.setPageOffset(KEY, 2)

    expect(result).toEqual({ pageOffset: 2, readOnly: false })
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 9, direction: null, pageOffset: 2, bookmarks: [], shelfIds: [] })
    expect((await states.load(OPENED)).pageOffset).toBe(2)
    const again = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(again).toEqual({ bookKey: KEY, status: 'ok', page: 9, direction: null, pageOffset: 2, bookmarks: [], readOnly: false })
    // 64 (the last page index of the 65-page book) and 0 are the ends; 0 clears
    await expect(states.setPageOffset(KEY, 64)).resolves.toEqual({ pageOffset: 64, readOnly: false })
    await expect(states.setPageOffset(KEY, 0)).resolves.toEqual({ pageOffset: 0, readOnly: false })
    expect((await parsed()).pageOffset).toBe(0)
    // setting the direction keeps the offset, and the other way round
    await states.setPageOffset(KEY, 3)
    await states.setDirection(KEY, 'rtl')
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 9, direction: 'rtl', pageOffset: 3, bookmarks: [], shelfIds: [] })
    await states.setPage(OPENED, 10)
    expect((await parsed()).pageOffset).toBe(3)
    // the log has the fixed line, no number meaning, path or title
    expect(lines()).toContain(`[book-state] ${KEY8}: saved page offset`)
    const joined = lines().join('\n').toLowerCase()
    expect(joined).not.toContain(RAHULA_PATH.toLowerCase())
    expect(joined).not.toContain('rahula')
  })

  // Catches: a validator that lets any value through (the file's garbage is used), or one that
  // is missing the 0..999 integer bounds.
  it('F040_AC7_storedGarbageFallsBackToZero', async () => {
    for (const garbage of [-1, 1.5, 1000, '2', null, true, [2], { n: 2 }, Number.MAX_SAFE_INTEGER]) {
      await seed(7, { pageOffset: garbage })
      const loaded = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
      expect(loaded.pageOffset, JSON.stringify(garbage)).toBe(0)
      expect(loaded.page, JSON.stringify(garbage)).toBe(7)
    }
    await seed(7, { pageOffset: 999 })
    expect((await make({ harness: makeHarness(tmp.dir) }).load(OPENED)).pageOffset).toBe(999)
    await seed(7, { pageOffset: 4 })
    expect((await make({ harness: makeHarness(tmp.dir) }).load(OPENED)).pageOffset).toBe(4)
  })

  // Catches: a refusal that writes, logs twice or leaks the title; a check that accepts a
  // fractional, negative, over-999 or >= pageCount offset (OPENED has 65 pages) or an unloaded key.
  it('F040_AC6_setPageOffsetRefusals', async () => {
    const states = make()
    await states.load(OPENED)
    sessionData = { recentBooks: [{ path: OTHER_PATH, openedAt: '2026-11-18T10:00:00.000Z' }] }
    const otherBytes = await seed(7, { book: OTHER, key: OTHER_KEY })
    await states.recent()
    await states.setPageOffset(KEY, 5)
    const before = await listing()
    const keyBytes = await raw()

    const rows: Array<[string, unknown, unknown, string, string]> = [
      ['a number as key', 5, 2, 'bookKey', 'not-a-string'],
      ['null as key', null, 2, 'bookKey', 'not-a-string'],
      ['an unknown key', 'f'.repeat(32), 2, 'bookKey', 'not-loaded'],
      ['a key never loaded (only in Recent)', OTHER_KEY, 2, 'bookKey', 'not-loaded'],
      ['1.5', KEY, 1.5, 'offset', ''],
      ['-1', KEY, -1, 'offset', ''],
      ['1000', KEY, 1000, 'offset', ''],
      ['the page count (65)', KEY, 65, 'offset', ''],
      ['above the page count', KEY, 66, 'offset', ''],
      ['NaN', KEY, Number.NaN, 'offset', ''],
      ['Infinity', KEY, Infinity, 'offset', ''],
      ['a string "2"', KEY, '2', 'offset', ''],
      ['null', KEY, null, 'offset', ''],
      ['undefined', KEY, undefined, 'offset', ''],
      ['an object', KEY, { valueOf: () => 2 }, 'offset', '']
    ]
    for (const [label, key, offset, field, reason] of rows) {
      const count = lines().length
      await expect(states.setPageOffset(key, offset), label).rejects.toBeInstanceOf(Error)
      expect(lines().length, `${label}: exactly one line`).toBe(count + 1)
      const line = lines().at(-1) ?? ''
      expect(line, label).toContain('[book-state]')
      expect(line, label).toContain(CHANNEL)
      expect(line, label).toContain(field)
      if (reason !== '') expect(line, label).toContain(reason)
      expect(line.toLowerCase(), label).not.toContain('d:\\')
      expect(line.toLowerCase(), label).not.toContain('rahula')
    }
    // nothing was saved
    expect(await listing()).toEqual(before)
    expect(await raw()).toBe(keyBytes)
    expect(await raw(OTHER_KEY)).toBe(otherBytes)
    expect((await states.load(OPENED)).pageOffset).toBe(5)
    // the largest value below the page count is accepted
    await expect(states.setPageOffset(KEY, 64)).resolves.toEqual({ pageOffset: 64, readOnly: false })
  })

  // Catches: a changed book that uses the stored offset, a set that is refused instead of going
  // to a fresh file, no keep-aside, or a fresh file that keeps the old offset.
  it('F040_AC7_changedBookZeroKeptAsideFreshFile', async () => {
    const bytes = await seed(50, { book: CHANGED, pageOffset: 3 })
    const states = make()

    const result = await states.load(OPENED)

    expect(result).toEqual({ bookKey: KEY, status: 'changed', page: 1, direction: null, pageOffset: 0, bookmarks: [], readOnly: false })
    expect(await raw()).toBe(bytes)

    await expect(states.setPageOffset(KEY, 2)).resolves.toEqual({ pageOffset: 2, readOnly: false })

    expect(await readFile(join(tmp.dir, `${KEY}.changed-20261120-143005.json`), 'utf8')).toBe(bytes)
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, page: 1, direction: null, pageOffset: 2, bookmarks: [], shelfIds: [] })
    expect(await listing()).toEqual([`${KEY}.changed-20261120-143005.json`, `${KEY}.json`])
    expect(await states.load(OPENED)).toEqual({
      bookKey: KEY,
      status: 'ok',
      page: 1,
      direction: null,
      pageOffset: 2,
      bookmarks: [],
      readOnly: false
    })
  })

  // Catches: a read-only file that is written, or a result that does not say readOnly: true
  // (the offset then would not apply for the session).
  it('F040_AC7_readOnlyFileAnswersButWritesNothing', async () => {
    const bytes = await seed(30, { schemaVersion: 999, pageOffset: 1 })
    const states = make()
    expect((await states.load(OPENED)).readOnly).toBe(true)

    await expect(states.setPageOffset(KEY, 2)).resolves.toEqual({ pageOffset: 2, readOnly: true })

    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })
})

describe('book state module: offsetOf (F-050, the Notebook reads the loaded entry)', () => {
  it('F050_AC5_offsetOfIsNullWhenNotLoadedAndTheOffsetSetAMomentAgo', async () => {
    await seed(5, { pageOffset: 9 })
    const states = make()
    // catches: reading the file for a book nobody loaded (null means "ask the file, read-only")
    expect(await states.offsetOf(KEY)).toBeNull()

    await states.load(OPENED)
    expect(await states.offsetOf(KEY)).toBe(9)
    await states.setPageOffset(KEY, 3)
    // catches: the loaded value not refreshed by a set that just finished
    expect(await states.offsetOf(KEY)).toBe(3)
  })

  it('F050_AC5_offsetOfIsZeroForAChangedBookAndWritesNothing', async () => {
    await seed(5, { pageOffset: 4 })
    const before = await raw()
    const states = make()
    await states.load(CHANGED)
    // catches: the old book's offset shown for a book that changed (status is not 'ok')
    expect(await states.offsetOf(KEY)).toBe(0)
    expect(await raw()).toBe(before)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  it('F050_AC5_offsetOfADamagedLoadedBookIsZero', async () => {
    await writeFile(fileOf(), '{ damaged', 'utf8')
    const states = make()
    await states.load(OPENED)
    expect(await states.offsetOf(KEY)).toBe(0)
  })
})

describe('book state module: bookmarks (F-039)', () => {
  const AT = FIXED_NOW.toISOString()
  const mark = (page: number): { page: number; createdAt: string } => ({ page, createdAt: AT })
  const marked = async (): Promise<{ schemaVersion: number; bookmarks?: unknown; page: number; direction?: unknown }> =>
    JSON.parse(await raw())

  async function seedMarks(bookmarks: unknown, options: { book?: unknown; schemaVersion?: number } = {}): Promise<string> {
    const text = JSON.stringify({
      schemaVersion: options.schemaVersion ?? 1,
      book: 'book' in options ? options.book : OPENED,
      page: 30,
      direction: 'rtl',
      bookmarks
    })
    await writeFile(fileOf(), text, 'utf8')
    return text
  }

  // Catches: a missing field read as damaged, or a version bump; a non-array that spoils the other
  // fields; bookmarks of a changed file shown, or the old file lost or set aside by a no-op; a
  // newer file rewritten.
  it('F039_AC5_oldFileChangedAndReadOnly', async () => {
    await seed(30, { direction: 'rtl' })
    let states = make()
    expect(await states.load(OPENED)).toMatchObject({ page: 30, direction: 'rtl', bookmarks: [] })
    await expect(states.setBookmarks(KEY, [12], true)).resolves.toEqual({ bookmarks: [mark(12)], readOnly: false })
    expect(await marked()).toMatchObject({ schemaVersion: 1, page: 30, direction: 'rtl', bookmarks: [mark(12)] })
    expect((await states.load(OPENED)).bookmarks).toEqual([mark(12)])
    expect(lines()).toContain(`[book-state] ${KEY8}: bookmarks added (1 pages)`)
    await states.setBookmarks(KEY, [12, 13], false)
    expect((await marked()).bookmarks).toEqual([])
    expect(lines().some((line) => line.startsWith(`[book-state] ${KEY8}: bookmarks removed (`))).toBe(true)

    await seedMarks('not a list')
    states = make()
    expect(await states.load(OPENED)).toMatchObject({ status: 'ok', page: 30, direction: 'rtl', bookmarks: [] })

    const changed = await seedMarks([mark(2)], { book: CHANGED })
    states = make()
    expect(await states.load(OPENED)).toMatchObject({ status: 'changed', bookmarks: [] })
    // nothing to remove: no save, nothing set aside
    await expect(states.setBookmarks(KEY, [2], false)).resolves.toEqual({ bookmarks: [], readOnly: false })
    expect(await raw()).toBe(changed)
    expect(await listing()).toEqual([`${KEY}.json`])
    await states.setBookmarks(KEY, [3], true)
    expect(await readFile(join(tmp.dir, `${KEY}.changed-20261120-143005.json`), 'utf8')).toBe(changed)
    expect((await marked()).bookmarks).toEqual([mark(3)])

    await rm(join(tmp.dir, `${KEY}.changed-20261120-143005.json`))
    const newer = await seedMarks([mark(2)], { schemaVersion: 999 })
    states = make()
    expect(await states.load(OPENED)).toMatchObject({ readOnly: true, bookmarks: [mark(2)] })
    await expect(states.setBookmarks(KEY, [3], true)).resolves.toEqual({ bookmarks: [mark(2)], readOnly: true })
    await expect(states.setBookmarks(KEY, [2], false)).resolves.toEqual({ bookmarks: [mark(2)], readOnly: true })
    await Promise.all(Object.values(states.flushAll()))
    expect(await raw()).toBe(newer)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  // Catches: the new file written over the old one when it couldn't be kept aside.
  it('F039_AC5_keepAsideFailureSavesNothing', async () => {
    const bytes = await seedMarks([mark(2)], { book: CHANGED })
    const fs = makeFs({
      rename: (from, to) =>
        from.endsWith(`${KEY}.json`) ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to)
    })
    const states = make({ fs })
    await states.load(OPENED)

    await expect(states.setBookmarks(KEY, [3], true)).rejects.toBeInstanceOf(Error)
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  // Catches: an argument not checked (a page outside the book, three pages, a repeated page, a
  // string "true"), an unknown key stored, or a refusal that logs the value or the path.
  it('F039_AC7_refusedArguments', async () => {
    const bytes = await seedMarks([mark(2)])
    const states = make()
    await states.load(OPENED)
    const table: Array<[string, unknown, unknown, unknown, string]> = [
      ['key not a string', 5, [2], true, 'bookKey'],
      ['key not a key', 'D:\\Books\\Rahula.pdf', [2], true, 'bookKey'],
      ['key not loaded', OTHER_KEY, [2], true, 'bookKey'],
      ['pages not an array', KEY, 2, true, 'pages'],
      ['no page', KEY, [], true, 'pages'],
      ['three pages', KEY, [1, 2, 3], true, 'pages'],
      ['the same page twice', KEY, [3, 3], true, 'pages'],
      ['page 0', KEY, [0], true, 'pages'],
      ['past the last page', KEY, [66], true, 'pages'],
      ['one good, one bad', KEY, [3, 66], true, 'pages'],
      ['a fraction', KEY, [1.5], true, 'pages'],
      ['a string page', KEY, ['3'], true, 'pages'],
      ['on a string', KEY, [3], 'true', 'on'],
      ['on a number', KEY, [3], 1, 'on'],
      ['on missing', KEY, [3], undefined, 'on']
    ]
    for (const [what, key, pages, on, field] of table) {
      warn.mockClear()
      info.mockClear()
      await expect(states.setBookmarks(key, pages, on), what).rejects.toBeInstanceOf(Error)
      expect(lines(), `${what}: one line`).toHaveLength(1)
      expect(lines()[0], what).toContain('book-state:set-bookmarks')
      expect(lines()[0], what).toContain(`"${field}"`)
      expect(lines()[0], `${what}: no path`).not.toContain('Rahula')
    }
    expect(await raw()).toBe(bytes)
    // the last page is allowed
    await expect(states.setBookmarks(KEY, [65], true)).resolves.toMatchObject({ readOnly: false })
  })
})

describe('book state module: shelves (F-057)', () => {
  const J = '00000000-0000-4000-8000-000000000001'
  const R = '00000000-0000-4000-8000-000000000002'
  const known = new Set([J, R])
  interface ShelfMethods {
    canSetShelves(path: string, key: string): Promise<boolean>
    setShelves(path: string, key: string, change: { on?: string; off?: string }, known: ReadonlySet<string>): Promise<unknown>
  }
  const shelving = (states: BookStates): ShelfMethods => states as unknown as ShelfMethods
  const file = async (): Promise<Record<string, unknown>> => JSON.parse(await raw())

  // Catches: an invented identity or page for a never-opened book, the first saved page dropping the
  // ids, a shelf change rewriting the file without its page, bookmarks or unknown fields, a file
  // made by a change that changes nothing.
  it('F057_AC8_firstPageKeepsShelfIds', async () => {
    const states = make()
    await expect(shelving(states).setShelves(RAHULA_PATH, KEY, { off: J }, known)).resolves.toEqual({
      ok: true,
      stored: [],
      changed: false
    })
    expect(await listing()).toEqual([])

    await expect(shelving(states).setShelves(RAHULA_PATH, KEY, { on: J }, known)).resolves.toEqual({
      ok: true,
      stored: [J],
      changed: true
    })
    expect((await file())['book'] ?? null).toBeNull()
    expect((await file())['shelfIds']).toEqual([J])

    const loaded = await states.load(OPENED)
    expect(loaded.page).toBe(1)
    expect(loaded.status).toBe('ok')
    await states.setPage(OPENED, 12)
    expect(await file()).toMatchObject({ book: OPENED, page: 12, shelfIds: [J] })

    // the other order: a saved book keeps everything it has
    const bookmarks = [{ page: 3, createdAt: '2026-11-20T10:00:00.000Z' }]
    const rich = { schemaVersion: 1, book: OPENED, page: 30, direction: 'rtl', pageOffset: 2, bookmarks, mystery: 'kept' }
    await writeFile(fileOf(), JSON.stringify(rich), 'utf8')
    const restarted = make({ harness: makeHarness(tmp.dir) })
    await expect(shelving(restarted).setShelves(RAHULA_PATH, KEY, { on: R }, known)).resolves.toMatchObject({ ok: true })
    expect(await file()).toEqual({ ...rich, shelfIds: [R] })
    await restarted.load(OPENED)
    await restarted.setPage(OPENED, 31)
    expect(await file()).toEqual({ ...rich, page: 31, shelfIds: [R] })
  })

  // Catches: the changed book's old saved data overwritten by a shelf change, or its shelves carried
  // over to the new file; a change going on though keeping the old file failed.
  it('F057_AC9_changedBookKeepsOldFileAside', async () => {
    const old = JSON.stringify({ schemaVersion: 1, book: CHANGED, page: 50, shelfIds: [J] })
    await writeFile(fileOf(), old, 'utf8')

    const stuck = make({
      fs: makeFs({
        rename: (from, to) => (from.endsWith(`${KEY}.json`) ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to))
      })
    })
    await stuck.load(OPENED)
    await expect(shelving(stuck).setShelves(RAHULA_PATH, KEY, { on: R }, known)).resolves.toEqual({
      ok: false,
      reason: 'save-failed'
    })
    expect(await raw()).toBe(old)
    expect(await listing()).toEqual([`${KEY}.json`])

    const states = make({ harness: makeHarness(tmp.dir) })
    expect((await states.load(OPENED)).status).toBe('changed')
    await expect(shelving(states).setShelves(RAHULA_PATH, KEY, { on: R }, known)).resolves.toEqual({
      ok: true,
      stored: [R],
      changed: true
    })
    expect(await listing()).toEqual([`${KEY}.changed-20261120-143005.json`, `${KEY}.json`])
    expect(await readFile(join(tmp.dir, `${KEY}.changed-20261120-143005.json`), 'utf8')).toBe(old)
    expect(await file()).toMatchObject({ book: OPENED, page: 1, shelfIds: [R] })
  })

  // Catches: load() renaming a damaged file aside and starting a new one (page and bookmarks lost),
  // a newer file rewritten, a failed write kept in memory and written by the next change.
  it('F057_AC9_damagedNewerOrFailedBookFileUntouched', async () => {
    const newer = JSON.stringify({ schemaVersion: 999, book: OPENED, page: 30 })
    for (const [label, bytes] of [
      ['damaged', '{broken'],
      ['newer version', newer]
    ] as const) {
      await writeFile(fileOf(), bytes, 'utf8')
      const states = make({ harness: makeHarness(tmp.dir) })
      await expect(shelving(states).canSetShelves(RAHULA_PATH, KEY), label).resolves.toBe(false)
      await expect(shelving(states).setShelves(RAHULA_PATH, KEY, { on: J }, known), label).resolves.toEqual({
        ok: false,
        reason: 'read-only'
      })
      expect(await raw(), label).toBe(bytes)
      expect(await listing(), label).toEqual([`${KEY}.json`])
    }

    const bytes = await seed(30)
    let fail = true
    const states = make({
      harness: makeHarness(tmp.dir),
      fs: makeFs({
        rename: (from, to) => (fail ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to))
      })
    })
    await expect(shelving(states).canSetShelves(RAHULA_PATH, KEY)).resolves.toBe(true)
    await expect(shelving(states).setShelves(RAHULA_PATH, KEY, { on: J }, known)).resolves.toEqual({
      ok: false,
      reason: 'save-failed'
    })
    expect(await raw()).toBe(bytes)
    fail = false
    await expect(shelving(states).setShelves(RAHULA_PATH, KEY, { on: R }, known)).resolves.toEqual({
      ok: true,
      stored: [R],
      changed: true
    })
    expect(await file()).toMatchObject({ book: OPENED, page: 30, shelfIds: [R] })
  })
})
