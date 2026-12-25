// F-062 AC-5: main's read of one book's highlights for the book record. Read-only, only for a path
// the Library knows. The same reader as F-050's Notebook (`createNotebook`), with one new
// dependency, `keyOf`, and one new method, `bookNotes`.
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { hex32 } from '../../../test-utils/notebook'
import { stored, uuid } from '../../../test-utils/highlights'
import { makeHarness, makeTempFolder } from '../../../test-utils/storage-harness'
import { createNotebook, type NotebookDeps } from './notebook'

const DIR = 'C:\\Users\\reader\\AppData\\Roaming\\BookReader\\highlights'
const PATH = 'D:\\Books\\secret-title.pdf'
const KEY = hex32(7)
const MB = 1024 * 1024

type BookNotes = { bookNotes(path: unknown): Promise<unknown> }

const identity = { path: PATH, fingerprint: 'fp', pageCount: 100, fileSize: 1000 }
const at = (hour: number): string => `2026-11-20T${String(hour).padStart(2, '0')}:00:00.000Z`
const hl = (n: number, page: number, over: Record<string, unknown> = {}) => ({
  ...stored(n, page, `Sentence ${n}.`),
  ...over
})

function setup(
  options: {
    /** The saved file (without `schemaVersion`); null: peek answers null. */
    data?: Record<string, unknown> | null
    snapshot?: unknown
    size?: number
    offset?: number
    statError?: string
  } = {}
) {
  const logged: string[] = []
  const stat = vi.fn((path: string) => {
    if (options.statError !== undefined) {
      return Promise.reject(Object.assign(new Error(options.statError), { code: options.statError }))
    }
    void path
    return Promise.resolve({ size: options.size ?? 500, mtimeMs: 1 })
  })
  const peek = vi.fn(() => Promise.resolve(options.data ?? null))
  const snapshot = vi.fn(() => Promise.resolve((options.snapshot ?? null) as never))
  const exists = vi.fn(() => Promise.resolve(true))
  const keyOf = vi.fn((path: string) => (path === PATH ? KEY : hex32(99)))
  const deps = {
    fs: { readdir: vi.fn(() => Promise.resolve([`${KEY}.json`])), stat },
    dir: DIR,
    peek,
    peekBook: () => Promise.resolve(options.offset === undefined ? null : { pageOffset: options.offset }),
    peekTitles: () => Promise.resolve(null),
    loaded: { snapshot, offsetOf: () => Promise.resolve(null) },
    exists,
    isKnownPath: (path: string) => path === PATH,
    keyOf,
    log: { info: (line: string) => logged.push(line), warn: (line: string) => logged.push(line) }
  }
  const notebook = createNotebook(deps as NotebookDeps) as unknown as BookNotes
  return { notebook, stat, peek, snapshot, exists, keyOf, logged }
}

describe('notebook: one book (F-062)', () => {
  // Catches: page order or file order instead of newest first; more than three; a cross-page pair
  // counted or listed twice; ids or notes sent along; the text not cut; the offset left out.
  it('F062_AC5_answersLatestThreeAndOffset', async () => {
    const long = 'x'.repeat(700)
    const groupId = '22222222-2222-4222-8222-000000000001'
    const s = setup({
      offset: 2,
      data: {
        book: identity,
        highlights: [
          hl(1, 3, { createdAt: at(9), note: 'private note' }),
          hl(2, 50, { createdAt: at(12), color: 'mint', text: long }),
          hl(3, 2, { createdAt: at(8) }),
          hl(4, 10, { createdAt: at(13), color: 'sky', groupId, text: 'First half' }),
          hl(5, 11, { createdAt: at(13), color: 'sky', groupId, text: 'second half' }),
          { id: uuid(6), createdAt: at(11), kind: 'area', page: 4, rects: [[10, 20, 110, 220]], color: 'pink' }
        ]
      }
    })
    await expect(s.notebook.bookNotes(PATH)).resolves.toEqual({
      status: 'ok',
      count: 5,
      pageOffset: 2,
      latest: [
        { color: 'sky', text: 'First half second half', page: 10, kind: 'text' },
        { color: 'mint', text: `${'x'.repeat(600)}…`, page: 50, kind: 'text' },
        { color: 'pink', text: null, page: 4, kind: 'area' }
      ]
    })
    expect(s.peek).toHaveBeenCalledTimes(1)
    // only counts in the one log line (D10)
    expect(s.logged).toEqual(['[notebook] one book: 5 highlights'])
    // the book's own file is never touched
    expect(s.exists).not.toHaveBeenCalled()
    expect(s.stat.mock.calls.map(([path]) => path)).toEqual([`${DIR}\\${KEY}.json`])
  })

  // Catches: the saved file read while the book is open (highlights made a moment ago missing).
  it('F062_AC5_answersLatestThreeFromTheOpenBook', async () => {
    const s = setup({
      data: { book: identity, highlights: [hl(1, 1)] },
      snapshot: { book: identity, highlights: [hl(1, 1), hl(2, 2, { createdAt: '2026-11-21T10:00:00.000Z' })] }
    })
    await expect(s.notebook.bookNotes(PATH)).resolves.toMatchObject({
      status: 'ok',
      count: 2,
      latest: [{ page: 2 }, { page: 1 }]
    })
    expect(s.peek).not.toHaveBeenCalled()
  })

  // Catches: any path read on request (the allow-list skipped), a non-string reaching the key.
  it('F062_AC5_refusesBadPathWithoutReading', async () => {
    const s = setup({ data: { book: identity, highlights: [hl(1, 1)] } })
    const bad = [undefined, null, 7, {}, [PATH], 'D:\\Books\\other.pdf', '\\\\nas\\share\\x.pdf', '']
    for (const path of bad) await expect(s.notebook.bookNotes(path)).rejects.toThrow()
    expect(s.keyOf).not.toHaveBeenCalled()
    expect(s.stat).not.toHaveBeenCalled()
    expect(s.peek).not.toHaveBeenCalled()
    expect(s.snapshot).not.toHaveBeenCalled()
    expect(s.exists).not.toHaveBeenCalled()
    expect(s.logged).toHaveLength(bad.length)
    for (const line of s.logged) {
      expect(line).toMatch(/^\[notebook\] notebook:book refused: /)
      expect(line).not.toMatch(/other|share/)
    }
  })

  // Catches: a file over the size limit parsed; an unreadable one reported as "no highlights".
  it('F062_AC5_damagedFileUntouched_tooBigUnstatableOrBadBook', async () => {
    const good = { book: identity, highlights: [hl(1, 1)] }
    const big = setup({ data: good, size: 16 * MB + 1 })
    await expect(big.notebook.bookNotes(PATH)).resolves.toEqual({ status: 'unavailable' })
    expect(big.peek).not.toHaveBeenCalled()
    for (const s of [
      setup({ data: good, statError: 'EPERM' }),
      setup({ data: null }),
      setup({ data: { book: 'nonsense', highlights: [hl(1, 1)] } }),
      setup({ data: { book: identity, highlights: 'nonsense' } })
    ]) {
      await expect(s.notebook.bookNotes(PATH)).resolves.toEqual({ status: 'unavailable' })
    }
  })

  // Catches: a damaged file loaded (renamed aside, written over or given a .bak) by looking at it.
  it('F062_AC5_damagedFileUntouched', async () => {
    const temp = await makeTempFolder()
    try {
      const dir = join(temp.dir, 'highlights')
      await mkdir(dir, { recursive: true })
      const damaged = '{ "schemaVersion": 1, "highlights": ['
      await writeFile(join(dir, `${KEY}.json`), damaged, 'utf8')
      const harness = makeHarness(dir)
      const storage = harness.create()
      const deps = {
        fs: { readdir: (d: string) => readdir(d), stat: (p: string) => stat(p) },
        dir,
        peek: (name: string, version: number) => storage.peek(name, version),
        peekBook: () => Promise.resolve(null),
        peekTitles: () => Promise.resolve(null),
        loaded: { snapshot: () => Promise.resolve(null), offsetOf: () => Promise.resolve(null) },
        exists: () => Promise.resolve(true),
        isKnownPath: () => true,
        keyOf: (path: string) => (path === PATH ? KEY : hex32(99)),
        log: { info: () => {}, warn: () => {} }
      }
      const notebook = createNotebook(deps as NotebookDeps) as unknown as BookNotes

      await expect(notebook.bookNotes(PATH)).resolves.toEqual({ status: 'unavailable' })
      expect(await readFile(join(dir, `${KEY}.json`), 'utf8')).toBe(damaged)
      expect(await readdir(dir)).toEqual([`${KEY}.json`])
      // a book with no file has no highlights, and none is made
      await expect(notebook.bookNotes('D:\\Books\\never.pdf')).resolves.toMatchObject({
        status: 'ok',
        count: 0,
        latest: []
      })
      expect(await readdir(dir)).toEqual([`${KEY}.json`])
      expect(harness.notices).toEqual([])
    } finally {
      await temp.cleanup()
    }
  })
})
