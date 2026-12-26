// F-060: `positions(keys)`, the saved positions the library scan asks for. It only reads.
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FIXED_NOW, makeFs, makeHarness, makeTempFolder, type TempFolder } from '../../../test-utils/storage-harness'
import { identity } from '../../../test-utils/highlights'
import type { BookIdentity } from '../../shared/ipc'
import { bookKey } from '../highlights/book-key'
import type { RecentEntry } from '../saved/recent-books'
import { nodeStorageFs } from '../storage/storage-fs'
import { createBookStates } from './book-state'

const failing = (): string => {
  throw new Error('ENOENT')
}
const book = (name: string, pageCount = 100): BookIdentity =>
  identity({ path: `D:\\Books\\${name}.pdf`, fingerprint: `fp-${name}`, pageCount, fileSize: 500 })
const keyOf = (name: string): string => bookKey(book(name).path, failing)

let tmp: TempFolder
beforeEach(async () => {
  tmp = await makeTempFolder()
})
afterEach(async () => {
  await tmp.cleanup()
})

const fileOf = (name: string): string => join(tmp.dir, `${keyOf(name)}.json`)
const seed = (name: string, page: number, stored: BookIdentity | null = book(name)): Promise<void> =>
  writeFile(fileOf(name), JSON.stringify({ schemaVersion: 1, book: stored, page }), 'utf8')
const snapshot = async (): Promise<Record<string, string>> =>
  Object.fromEntries(
    await Promise.all((await readdir(tmp.dir)).sort().map(async (file) => [file, await readFile(join(tmp.dir, file), 'utf8')]))
  )

describe('book state module: positions (F-060)', () => {
  // Catches: reading the disk for a book whose newer page is only in memory, using load() (which
  // renames a damaged file and toasts), writing while only drawing, reading files nobody asked for.
  it('F060_AC3_positionsReadOnlyLoadedEntryWins', async () => {
    await seed('saved', 12)
    await seed('open', 5)
    await seed('other', 9)
    await seed('empty', 3, null)
    await writeFile(fileOf('damaged'), '{broken', 'utf8')

    const h = makeHarness(tmp.dir)
    const writeSpy = vi.fn(nodeStorageFs.writeFileDurable)
    const storage = h.create({ fs: makeFs({ writeFileDurable: writeSpy }) })
    const peek = vi.spyOn(storage, 'peek')
    const load = vi.spyOn(storage, 'load')
    let session: { recentBooks: RecentEntry[] } = { recentBooks: [] }
    const info = vi.fn<(message: string) => void>()
    const warn = vi.fn<(message: string) => void>()
    const states = createBookStates({
      storage,
      access: { isAllowed: () => true },
      session: {
        get: () => ({ data: session, readOnly: false }),
        patch: (changes: { recentBooks: RecentEntry[] }) => {
          session = changes
          return Promise.resolve({ data: session, readOnly: false })
        }
      } as never,
      log: { info, warn },
      bookNames: new Map(),
      exists: () => Promise.resolve(true),
      now: () => FIXED_NOW,
      realpath: failing,
      storedKeys: async () =>
        (await readdir(tmp.dir)).filter((file) => /^[0-9a-f]{32}\.json$/.test(file)).map((file) => file.slice(0, 32))
    })

    await states.load(book('open'))
    await states.setPage(book('open'), 40)
    // the disk is behind the session
    await seed('open', 5)

    const before = await snapshot()
    writeSpy.mockClear()
    peek.mockClear()
    load.mockClear()
    info.mockClear()

    const names = ['saved', 'open', 'empty', 'damaged', 'never']
    const result = await states.positions(names.map(keyOf))

    expect(Object.fromEntries(result)).toEqual({
      [keyOf('saved')]: { page: 12, pageCount: 100 },
      [keyOf('open')]: { page: 40, pageCount: 100 }
    })
    const peeked = peek.mock.calls.map((call) => call[0])
    expect(peeked).not.toContain(keyOf('other'))
    expect(peeked).not.toContain(keyOf('never'))
    expect(load).not.toHaveBeenCalled()
    expect(writeSpy).not.toHaveBeenCalled()
    expect(await snapshot()).toEqual(before)
    expect(h.notices).toEqual([])
    expect(info).not.toHaveBeenCalled()
  })

  // Catches: a second read (or load()) just for the direction, the disk read over a newer direction
  // in memory, a `direction: null` or a bad value sent on, a changed book keeping its old one.
  it('F070_AC3_directionFromSameReadNoWrite', async () => {
    const seedDirection = (name: string, direction: unknown): Promise<void> =>
      writeFile(fileOf(name), JSON.stringify({ schemaVersion: 1, book: book(name), page: 4, direction }), 'utf8')
    await seedDirection('right', 'rtl')
    await seedDirection('left', 'ltr')
    await seedDirection('open', 'ltr')
    await seedDirection('moved', 'rtl')
    await seedDirection('none', null)
    await seedDirection('bad', 'sideways')
    await seed('old', 4)

    const h = makeHarness(tmp.dir)
    const writeSpy = vi.fn(nodeStorageFs.writeFileDurable)
    const storage = h.create({ fs: makeFs({ writeFileDurable: writeSpy }) })
    const peek = vi.spyOn(storage, 'peek')
    const load = vi.spyOn(storage, 'load')
    let session: { recentBooks: RecentEntry[] } = { recentBooks: [] }
    const states = createBookStates({
      storage,
      access: { isAllowed: () => true },
      session: {
        get: () => ({ data: session, readOnly: false }),
        patch: (changes: { recentBooks: RecentEntry[] }) => {
          session = changes
          return Promise.resolve({ data: session, readOnly: false })
        }
      } as never,
      log: { info: () => {}, warn: () => {} },
      bookNames: new Map(),
      exists: () => Promise.resolve(true),
      now: () => FIXED_NOW,
      realpath: failing
    })

    await states.load(book('open'))
    await states.setDirection(keyOf('open'), 'rtl')
    // the disk is behind the session
    await seedDirection('open', 'ltr')
    // another file at the same path: the saved direction is not this book's
    await states.load({ ...book('moved'), fingerprint: 'another', fileSize: 999 })

    const before = await snapshot()
    writeSpy.mockClear()
    peek.mockClear()
    load.mockClear()

    const names = ['right', 'left', 'open', 'moved', 'none', 'bad', 'old']
    const result = await states.positions(names.map(keyOf))

    expect(Object.fromEntries(result)).toStrictEqual({
      [keyOf('right')]: { page: 4, pageCount: 100, direction: 'rtl' },
      [keyOf('left')]: { page: 4, pageCount: 100, direction: 'ltr' },
      [keyOf('open')]: { page: 4, pageCount: 100, direction: 'rtl' },
      [keyOf('moved')]: { page: 1, pageCount: 100 },
      [keyOf('none')]: { page: 4, pageCount: 100 },
      [keyOf('bad')]: { page: 4, pageCount: 100 },
      [keyOf('old')]: { page: 4, pageCount: 100 }
    })
    // one read per book not loaded, none for the loaded ones: no second pass for the direction
    expect(peek.mock.calls.map((call) => call[0]).sort()).toEqual(
      ['right', 'left', 'none', 'bad', 'old'].map(keyOf).sort()
    )
    expect(load).not.toHaveBeenCalled()
    expect(writeSpy).not.toHaveBeenCalled()
    expect(await snapshot()).toEqual(before)

    // Recent books carry it too
    session = { recentBooks: ['right', 'none'].map((name) => ({ path: book(name).path, openedAt: FIXED_NOW.toISOString() })) }
    const recent = await states.recent()
    expect(recent[0]).toMatchObject({ path: book('right').path, direction: 'rtl' })
    expect(recent[1]).not.toHaveProperty('direction')
  })
})

describe('book state module: positions carry shelves (F-057)', () => {
  const J = '00000000-0000-4000-8000-000000000001'
  const R = '00000000-0000-4000-8000-000000000002'

  // Catches: a never-opened shelved book left out (it vanishes from its shelf), a page invented for
  // it, a second read or a load() for the ids, a changed book keeping the old file's shelves.
  it('F057_AC8_neverOpenedBookKeepsShelfIds', async () => {
    const put = (name: string, data: Record<string, unknown>): Promise<void> =>
      writeFile(fileOf(name), JSON.stringify({ schemaVersion: 1, ...data }), 'utf8')
    await put('shelved', { shelfIds: [J, 'junk', 5, R] })
    await put('neither', { book: null, page: 3, shelfIds: [] })
    await put('read', { book: book('read'), page: 7, shelfIds: [J] })
    await put('moved', { book: book('moved'), page: 7, shelfIds: [J] })

    const h = makeHarness(tmp.dir)
    const writeSpy = vi.fn(nodeStorageFs.writeFileDurable)
    const storage = h.create({ fs: makeFs({ writeFileDurable: writeSpy }) })
    const peek = vi.spyOn(storage, 'peek')
    const load = vi.spyOn(storage, 'load')
    let session: { recentBooks: RecentEntry[] } = { recentBooks: [] }
    const states = createBookStates({
      storage,
      access: { isAllowed: () => true },
      session: {
        get: () => ({ data: session, readOnly: false }),
        patch: (changes: { recentBooks: RecentEntry[] }) => {
          session = changes
          return Promise.resolve({ data: session, readOnly: false })
        }
      } as never,
      log: { info: () => {}, warn: () => {} },
      bookNames: new Map(),
      exists: () => Promise.resolve(true),
      now: () => FIXED_NOW,
      realpath: failing
    })

    const before = await snapshot()
    const names = ['shelved', 'neither', 'read']
    const result = await states.positions(names.map(keyOf))
    expect(Object.fromEntries(result)).toStrictEqual({
      [keyOf('shelved')]: { shelfIds: [J, R] },
      [keyOf('read')]: { page: 7, pageCount: 100, shelfIds: [J] }
    })
    expect(peek.mock.calls.map((call) => call[0]).sort()).toEqual(names.map(keyOf).sort())
    expect(load).not.toHaveBeenCalled()
    expect(writeSpy).not.toHaveBeenCalled()
    expect(await snapshot()).toEqual(before)

    // Recent books carry them
    session = { recentBooks: [{ path: book('read').path, openedAt: FIXED_NOW.toISOString() }] }
    expect((await states.recent())[0]).toMatchObject({ page: 7, shelfIds: [J] })

    // another file at the same path: the saved shelves are not this book's
    await states.load({ ...book('moved'), fingerprint: 'another', fileSize: 999 })
    expect((await states.positions([keyOf('moved')])).get(keyOf('moved'))).not.toHaveProperty('shelfIds')
  })
})
