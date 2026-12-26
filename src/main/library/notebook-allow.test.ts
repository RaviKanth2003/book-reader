// F-051: the Notebook's part of the allow-list: the latest answer's paths, for library:open only.
import { describe, expect, it, vi } from 'vitest'
import { hex32 } from '../../../test-utils/notebook'
import { uuid } from '../../../test-utils/highlights'
import { createNotebook, type NotebookDeps } from '../notebook/notebook'
import { createLibrary, LibraryRefusal, type LibraryDeps } from './library'

const A = 'D:\\Books\\a.pdf'
const B = 'D:\\Books\\b.pdf'
const SHARE = '\\\\nas\\books\\far.pdf'

function makeLibrary() {
  const allow = vi.fn<(path: string) => void>()
  const stat = vi.fn(() => Promise.resolve({ isFile: () => true, size: 10, mtimeMs: 1 }))
  const deps = {
    settings: { get: () => ({ data: { libraryFolders: [], shelves: [] }, readOnly: false }), patch: vi.fn() },
    covers: {},
    titles: {},
    scanFs: {},
    bookFs: { stat, readFile: vi.fn() },
    access: { allow },
    bookKey: (path: string) => path,
    extraPaths: () => [],
    recent: () => Promise.resolve([]),
    chooseFolder: () => Promise.resolve(null),
    notify: vi.fn(),
    log: { info: vi.fn(), warn: vi.fn() },
    now: () => 0
  } as unknown as LibraryDeps
  return { library: createLibrary(deps), allow, stat }
}

describe('library: the Notebook part', () => {
  it('F051_AC6_latestAnswerForOpenOnly', async () => {
    const { library, allow, stat } = makeLibrary()
    const refused = (path: string): void => {
      expect(() => library.open(path), path).toThrow(LibraryRefusal)
    }
    refused(A) // empty at start

    library.setNotebookPaths([A])
    expect(library.open(A)).toBe(true)
    expect(allow).toHaveBeenLastCalledWith(A)
    for (const spelling of ['d:\\books\\a.pdf', 'D:\\Books\\x\\..\\a.pdf', 'C:\\Windows\\win.ini', B]) refused(spelling)

    // It reaches open only: no read, no cover, no shelf, no "known" path.
    await expect(library.read(A)).rejects.toBeInstanceOf(LibraryRefusal)
    await expect(library.getCover(A)).rejects.toBeInstanceOf(LibraryRefusal)
    expect(library.isKnownPath(A)).toBe(false)
    expect(await library.shelfBook(A)).toEqual({ ok: false, reason: 'not-listed' })
    expect(stat).not.toHaveBeenCalled()

    // The next answer replaces the whole part.
    library.setNotebookPaths([B])
    expect(library.open(B)).toBe(true)
    refused(A)

    // A real Notebook load offers the answer's openable paths and nothing else.
    const offered: string[][] = []
    const files = new Map(
      [A, SHARE].map((path, i) => [
        hex32(i + 1),
        {
          book: { path, fingerprint: 'fp', pageCount: 10, fileSize: 1 },
          highlights: [
            {
              id: uuid(i + 1),
              createdAt: '2026-11-20T10:00:00.000Z',
              kind: 'text',
              page: 1,
              rects: [[1, 1, 2, 2]],
              text: 'x'
            }
          ]
        }
      ])
    )
    const notebook = createNotebook({
      fs: {
        readdir: () => Promise.resolve([...files.keys()].map((key) => `${key}.json`)),
        stat: () => Promise.resolve({ size: 100, mtimeMs: 1 })
      },
      dir: 'D:\\data\\highlights',
      peek: () => Promise.resolve(null),
      peekBook: () => Promise.resolve(null),
      peekTitles: () => Promise.resolve(null),
      loaded: {
        snapshot: (key: string) => Promise.resolve((files.get(key) ?? null) as never),
        offsetOf: () => Promise.resolve(0)
      },
      exists: () => Promise.resolve(true),
      isKnownPath: () => false,
      offerPaths: (paths: string[]) => {
        offered.push(paths)
        library.setNotebookPaths(paths)
      },
      log: { info: vi.fn(), warn: vi.fn() }
    } as NotebookDeps)
    const answer = await notebook.load()
    expect(answer.books.map((book) => book.path).sort()).toEqual([SHARE, A].sort())
    expect(offered).toEqual([[A]])
    expect(library.open(A)).toBe(true)
    refused(SHARE)
    refused(B)
  })
})
