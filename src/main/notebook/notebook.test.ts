import { describe, expect, it, vi } from 'vitest'
import { hex32 } from '../../../test-utils/notebook'
import { stored, uuid } from '../../../test-utils/highlights'
import type { BookIdentity } from '../../shared/ipc'
import { createNotebook, type NotebookDeps } from './notebook'

const DIR = 'C:\\Users\\reader\\AppData\\Roaming\\BookReader\\highlights'
const MB = 1024 * 1024

interface FakeFile {
  /** The file's text (a saved file), or a ready-made object. */
  text: string
  size?: number
  mtimeMs?: number
}

const book = (name: string, over: Partial<BookIdentity> = {}): BookIdentity => ({
  path: `D:\\Books\\${name}.pdf`,
  fingerprint: `fp-${name}`,
  pageCount: 100,
  fileSize: 1000,
  ...over
})
const hl = (n: number, page = 3, over: Record<string, unknown> = {}) => ({ ...stored(n, page, `Sentence ${n}.`), ...over })
const file = (identity: unknown, highlights: unknown[], schemaVersion = 1, mtimeMs = 1_000): FakeFile => ({
  text: JSON.stringify({ schemaVersion, book: identity, highlights }),
  mtimeMs
})

/** Mirrors `storage.peek`: the data without `schemaVersion`; null when damaged or older than `version`. */
function parseLikePeek(text: string, version: number): Record<string, unknown> | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { schemaVersion, ...data } = value as Record<string, unknown>
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) return null
  return schemaVersion >= version ? data : null
}

interface Setup {
  notebook: ReturnType<typeof createNotebook>
  deps: NotebookDeps
  peeked: string[]
  statted: string[]
  existsCalls: string[]
  logged: string[]
  readdir: ReturnType<typeof vi.fn>
}

function setup(
  files: Record<string, FakeFile>,
  options: {
    books?: Record<string, FakeFile>
    titles?: Record<string, { stamp: string; title: string | null }>
    snapshot?: Record<string, unknown>
    offsets?: Record<string, number>
    exists?: (path: string) => boolean
    known?: (path: string) => boolean
  } = {}
): Setup {
  const peeked: string[] = []
  const statted: string[] = []
  const existsCalls: string[] = []
  const logged: string[] = []
  const readdir = vi.fn(() => Promise.resolve(Object.keys(files)))
  const deps: NotebookDeps = {
    fs: {
      readdir,
      stat: (path: string) => {
        const name = path.split(/[\\/]/).pop() as string
        statted.push(name)
        const entry = files[name]
        if (entry === undefined) return Promise.reject(new Error('ENOENT'))
        return Promise.resolve({ size: entry.size ?? entry.text.length, mtimeMs: entry.mtimeMs ?? 1_000 })
      }
    },
    dir: DIR,
    peek: (name, version) => {
      peeked.push(name)
      const entry = files[`${name}.json`]
      return Promise.resolve(entry === undefined ? null : parseLikePeek(entry.text, version))
    },
    peekBook: (name, version) => {
      const entry = options.books?.[name]
      return Promise.resolve(entry === undefined ? null : parseLikePeek(entry.text, version))
    },
    peekTitles: () => Promise.resolve(options.titles === undefined ? null : { titles: options.titles }),
    loaded: {
      snapshot: (key) => Promise.resolve((options.snapshot?.[key] as never) ?? null),
      offsetOf: (key) => Promise.resolve(options.offsets?.[key] ?? null)
    },
    exists: (path) => {
      existsCalls.push(path)
      return Promise.resolve(options.exists === undefined ? true : options.exists(path))
    },
    isKnownPath: options.known ?? (() => false),
    log: { info: (line: string) => logged.push(line), warn: (line: string) => logged.push(line) }
  }
  return { notebook: createNotebook(deps), deps, peeked, statted, existsCalls, logged, readdir }
}

const A = book('alpha')
const B = book('beta')

describe('notebook reader', () => {
  it('F050_AC1_booksNewestFirstRowsInPageOrderAndNames', async () => {
    const s = setup({
      [`${hex32(1)}.json`]: file(A, [hl(1, 3, { createdAt: '2026-11-20T10:00:00.000Z' }), hl(2, 2, { createdAt: '2026-11-20T09:00:00.000Z' })]),
      [`${hex32(2)}.json`]: file(B, [hl(3, 5, { createdAt: '2026-11-20T11:00:00.000Z' })])
    })
    const result = await s.notebook.load()
    // catches: oldest book first; rows in stored order; fileName not taken from the path
    expect(result.books.map((b) => b.key)).toEqual([hex32(2), hex32(1)])
    expect(result.books[0]).toMatchObject({ path: B.path, fileName: 'beta.pdf', title: null, pageOffset: 0, pageCount: 100 })
    expect(result.books[1]?.rows.map((r) => r.page)).toEqual([2, 3])
    expect(result).toMatchObject({ unreadable: 0, filesLeftOut: 0, truncated: null })
  })

  it('F050_AC1_titleIsTheCachedSensibleTitleElseNull', async () => {
    const s = setup(
      {
        [`${hex32(1)}.json`]: file(A, [hl(1)]),
        [`${hex32(2)}.json`]: file(B, [hl(2)]),
        [`${hex32(3)}.json`]: file(book('gamma'), [hl(3)])
      },
      {
        titles: {
          [hex32(1)]: { stamp: '1-2', title: 'A Real Title' },
          [hex32(2)]: { stamp: '1-2', title: '---' }
        }
      }
    )
    const result = await s.notebook.load()
    // catches: a raw title shown unchecked; titles never read; a title looked up by path
    const title = (key: string) => result.books.find((b) => b.key === key)?.title
    expect(title(hex32(1))).toBe('A Real Title')
    expect(title(hex32(2))).toBeNull()
    expect(title(hex32(3))).toBeNull()
  })

  it('F050_AC2_pageOffsetFromTheBooksFileAndPageCountFromTheIdentity', async () => {
    const s = setup(
      { [`${hex32(1)}.json`]: file(A, [hl(1)]), [`${hex32(2)}.json`]: file(B, [hl(2)]), [`${hex32(3)}.json`]: file(book('c'), [hl(3)]) },
      {
        books: {
          [hex32(1)]: { text: JSON.stringify({ schemaVersion: 1, book: A, page: 1, pageOffset: 2 }) },
          [hex32(2)]: { text: '{ damaged' }
        }
      }
    )
    const result = await s.notebook.load()
    // catches: the offset ignored; a damaged or missing books file failing the load or giving a wrong offset
    const offset = (key: string) => result.books.find((b) => b.key === key)?.pageOffset
    expect(offset(hex32(1))).toBe(2)
    expect(offset(hex32(2))).toBe(0)
    expect(offset(hex32(3))).toBe(0)
    expect(result.books.find((b) => b.key === hex32(1))?.pageCount).toBe(100)
  })

  it('F050_AC3_placeOkMissingAndNetworkNeverChecked', async () => {
    const far = book('far', { path: '\\\\nas\\books\\far.pdf' })
    const gone = book('old-book', { path: 'C:\\tmp\\gone\\old-book.pdf' })
    const s = setup(
      { [`${hex32(1)}.json`]: file(A, [hl(1)]), [`${hex32(2)}.json`]: file(far, [hl(2)]), [`${hex32(3)}.json`]: file(gone, [hl(3), hl(4)]) },
      { exists: (path) => path !== gone.path }
    )
    const result = await s.notebook.load()
    // catches: a share checked (network contact from looking); a gone book dropped instead of marked Missing
    const place = (key: string) => result.books.find((b) => b.key === key)?.place
    expect(place(hex32(1))).toBe('ok')
    expect(place(hex32(2))).toBe('network')
    expect(place(hex32(3))).toBe('missing')
    expect(result.books.find((b) => b.key === hex32(3))?.rows).toHaveLength(2)
    expect(s.existsCalls).not.toContain(far.path)
  })

  it('F050_AC3_aShareTheLibraryOrRecentHoldsIsChecked', async () => {
    const far = book('far', { path: '\\\\nas\\books\\far.pdf' })
    const s = setup({ [`${hex32(2)}.json`]: file(far, [hl(2)]) }, { known: (path) => path === far.path, exists: () => false })
    const result = await s.notebook.load()
    // catches: the "never touched" rule applied even to a path the reader chose
    expect(result.books[0]?.place).toBe('missing')
    expect(s.existsCalls).toEqual([far.path])
  })

  it('F050_AC3_keptAsideAndTemporaryNamesAddNothing', async () => {
    const key = hex32(1)
    const s = setup({
      [`${key}.json`]: file(A, [hl(1)]),
      [`${hex32(5)}.corrupt-20261201-101500.json`]: file(B, [hl(2)]),
      [`${hex32(5)}.changed-20261201-101500.json`]: file(B, [hl(3)]),
      [`${hex32(6)}.json.tmp`]: file(B, [hl(4)]),
      [`${hex32(6)}.bak`]: file(B, [hl(5)])
    })
    const result = await s.notebook.load()
    // catches: a prefix match on the file name (kept-aside copies listed as books or counted unreadable)
    expect(result.books.map((b) => b.key)).toEqual([key])
    expect(result.unreadable).toBe(0)
    expect(s.peeked).toEqual([key])
    expect(s.statted.every((name) => name === `${key}.json`)).toBe(true)
  })

  it('F050_AC3_relocatedBookListedOnceUnderNewPath', async () => {
    const oldKey = hex32(1)
    const newKey = hex32(2)
    const moved = book('renamed', { path: 'D:\\Books\\b\\renamed.pdf' })
    const s = setup({
      [`${oldKey}.changed-20261201-101500.json`]: file(book('alpha'), [hl(1), hl(2)]),
      [`${newKey}.json`]: file(moved, [hl(1), hl(2)])
    })
    const result = await s.notebook.load()
    expect(result.books).toHaveLength(1)
    expect(result.books[0]).toMatchObject({ key: newKey, path: moved.path, fileName: 'renamed.pdf' })
    expect(result.books[0]?.rows).toHaveLength(2)
  })

  it('F050_AC4_unreadableCountedGoodAndNewerVersionListed', async () => {
    const s = setup({
      [`${hex32(1)}.json`]: { text: '{ this is not json' },
      [`${hex32(2)}.json`]: file(A, [hl(1)], 0),
      [`${hex32(3)}.json`]: file(B, [hl(2)], 999),
      [`${hex32(4)}.json`]: file(book('good1'), [hl(3)]),
      [`${hex32(5)}.json`]: file(book('good2'), [hl(4)]),
      [`${hex32(6)}.json`]: { text: '[1, 2, 3]' },
      [`${hex32(7)}.json`]: file(null, [hl(5)]),
      [`${hex32(8)}.json`]: file(book('empty'), []),
      [`${hex32(9)}.json`]: file(book('invalid'), [{ id: 'nope' }, hl(6, 500)])
    })
    const result = await s.notebook.load()
    // catches: bad JSON, an older version or a missing identity listed or ignored; the v999 file dropped;
    // an empty or all-invalid file called unreadable; a page beyond the book's page count shown
    expect(result.books.map((b) => b.key).sort()).toEqual([hex32(3), hex32(4), hex32(5)])
    expect(result.unreadable).toBe(4)
  })

  it('F050_AC4_oneUnreadableIsOne', async () => {
    const s = setup({ [`${hex32(1)}.json`]: { text: 'damaged' }, [`${hex32(2)}.json`]: file(A, [hl(1)]) })
    expect((await s.notebook.load()).unreadable).toBe(1)
  })

  it('F050_AC4_itemsFailingF007sChecksAreSkipped', async () => {
    const s = setup({
      [`${hex32(1)}.json`]: file(A, [hl(1, 2), { ...hl(2, 3), rects: [] }, { ...hl(3, 4), page: 0 }, 'junk', null, hl(4, 101)])
    })
    const result = await s.notebook.load()
    expect(result.books[0]?.rows.map((r) => r.id)).toEqual([uuid(1)])
  })

  it('F050_AC4_bigFileNotParsedAndExactlySixteenMegabytesIs', async () => {
    const s = setup({
      [`${hex32(1)}.json`]: { ...file(A, [hl(1)]), size: 16 * MB + 1 },
      [`${hex32(2)}.json`]: { ...file(B, [hl(2)]), size: 16 * MB }
    })
    const result = await s.notebook.load()
    // catches: a huge file read into memory; the cap off by one
    expect(s.peeked).toEqual([hex32(2)])
    expect(result.unreadable).toBe(1)
    expect(result.books.map((b) => b.key)).toEqual([hex32(2)])
  })

  it('F050_AC4_moreThan2000FilesReadTheNewest2000', async () => {
    const files: Record<string, FakeFile> = {}
    for (let i = 0; i < 2_001; i += 1) {
      // file 0 is the oldest; names that are not highlights files don't count towards the cap
      files[`${hex32(i + 1)}.json`] = { text: JSON.stringify({ schemaVersion: 1, book: book(`b${i}`), highlights: [hl(i + 1)] }), mtimeMs: 1_000 + i }
    }
    files[`${hex32(1)}.bak`] = { text: '{}' }
    files['notes.txt'] = { text: '' }
    const s = setup(files)
    const result = await s.notebook.load()
    // catches: no file cap; the oldest kept instead of the newest; a count that includes other names
    expect(result.filesLeftOut).toBe(1)
    expect(s.peeked).toHaveLength(2_000)
    expect(s.peeked).not.toContain(hex32(1))
    expect(result.books).toHaveLength(2_000)
  })

  it('F050_AC5_theLoadedEntryBeatsTheFileAndItsOffset', async () => {
    const fileSays = [hl(1, 2)]
    const loadedSays = { book: A, highlights: [hl(1, 2), hl(9, 7, { text: 'added a second ago' })] }
    const s = setup(
      { [`${hex32(1)}.json`]: file(A, fileSays) },
      {
        snapshot: { [hex32(1)]: loadedSays },
        offsets: { [hex32(1)]: 4 },
        books: { [hex32(1)]: { text: JSON.stringify({ schemaVersion: 1, book: A, page: 1, pageOffset: 2 }) } }
      }
    )
    const result = await s.notebook.load()
    // catches: a stale read of the file for the open book; the offset read from disk when the book is loaded
    expect(result.books[0]?.rows.map((r) => r.id)).toEqual([uuid(1), uuid(9)])
    expect(result.books[0]?.pageOffset).toBe(4)
  })

  it('F050_AC4_oneLoadAtATimeAndTheNextVisitReadsAgain', async () => {
    const s = setup({ [`${hex32(1)}.json`]: file(A, [hl(1)]) })
    const [first, second] = await Promise.all([s.notebook.load(), s.notebook.load()])
    // catches: two loads reading every file twice
    expect(second).toEqual(first)
    expect(s.readdir).toHaveBeenCalledTimes(1)
    await s.notebook.load()
    // catches: a cached answer (D5: no index, read each time)
    expect(s.readdir).toHaveBeenCalledTimes(2)
  })

  it('F050_AC6_logHoldsCountsOnly', async () => {
    const s = setup(
      {
        [`${hex32(1)}.json`]: file(A, [hl(1), hl(2)]),
        [`${hex32(2)}.json`]: file(B, [hl(3, 3, { note: 'a private note' }), hl(4), hl(5)]),
        [`${hex32(3)}.json`]: { text: 'damaged' }
      },
      { titles: { [hex32(1)]: { stamp: '1-2', title: 'Secret Title' } } }
    )
    await s.notebook.load()
    // catches: a title, path, text or note in the log (D10)
    expect(s.logged).toEqual(['[notebook] 2 books, 5 highlights, 1 unreadable'])
    const all = s.logged.join('\n')
    for (const secret of ['Secret Title', 'D:\\Books', 'alpha', 'Sentence', 'private note']) expect(all).not.toContain(secret)
  })

  it('F050_AC7_capsApplied', async () => {
    const many = Array.from({ length: 5_000 }, (_, i) => hl(i + 1, 1 + (i % 100)))
    const files: Record<string, FakeFile> = {}
    for (let i = 1; i <= 5; i += 1) files[`${hex32(i)}.json`] = file(book(`b${i}`), many, 1, 1_000 * i)
    const result = await setup(files).notebook.load()
    // catches: caps left to the renderer (a 25,000-row answer through IPC)
    expect(result.truncated).toEqual({ shown: 20_000, total: 25_000 })
    expect(result.books.reduce((sum, b) => sum + b.rows.length, 0)).toBe(20_000)
  })
})
