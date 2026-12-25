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
})
