import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BookIdentity } from '../../shared/ipc'
import { makeHarness, makeTempFolder, type TempFolder } from '../../../test-utils/storage-harness'
import { StorageSaveError } from '../storage/errors'
import type { Storage } from '../storage/storage'
import { bookKey } from '../highlights/book-key'
import { createRelocate, type RelocateDeps } from './relocate'

const OLD_PATH = 'C:\\Books\\a\\book.pdf'
const NEW_PATH = 'C:\\Books\\b\\renamed book.pdf'
const PRESENT_PATH = 'C:\\Books\\present.pdf'
const OLD_KEY = bookKey(OLD_PATH)
const NEW_KEY = bookKey(NEW_PATH)
const STAMP = '20261120-143005'
const OLD_OPENED_AT = '2026-11-20T10:00:00.000Z'

const identityAt = (path: string): BookIdentity => ({ path, fingerprint: 'fp-book', pageCount: 4, fileSize: 5000 })
const highlight = (n: number, note?: string): Record<string, unknown> => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  createdAt: '2026-11-20T10:00:00.000Z',
  kind: 'text',
  page: 2,
  rects: [[72, 500, 300, 514]],
  text: `Sentence ${n}.`,
  color: 'mint',
  ...(note === undefined ? {} : { note })
})
const json = (value: unknown): string => JSON.stringify(value, null, 2)

interface Ctx {
  hlDir: string
  bkDir: string
  relocate: ReturnType<typeof createRelocate>
  deps: RelocateDeps
  logs: string[]
  session: { recentBooks: Array<{ path: string; openedAt: string }>; lastBook: Record<string, unknown> | null }
  sessionPatches: unknown[]
  forgotten: string[]
  allowed: string[]
  failures: { 'new-books': boolean; session: boolean }
  hlStorage: Storage
  bkStorage: Storage
  existing: Set<string>
  /** Makes `save` of that name reject once it is called in that storage. */
  failSave(which: 'highlights' | 'books', name: string): void
  failKeepAside(which: 'highlights' | 'books', name: string, label: string): void
  /** The dialog, then the move, like the page does. */
  run(identity?: BookIdentity): Promise<unknown>
}

let tmp: TempFolder
let ctx: Ctx

const read = (dir: string, name: string): Promise<string> => readFile(join(dir, name), 'utf8')
const names = async (dir: string): Promise<string[]> => (await readdir(dir)).sort()

async function setUp(): Promise<Ctx> {
  const hlDir = join(tmp.dir, 'highlights')
  const bkDir = join(tmp.dir, 'books')
  await mkdir(hlDir)
  await mkdir(bkDir)
  const hlBase = makeHarness(hlDir).create()
  const bkBase = makeHarness(bkDir).create()
  const saveFails = { highlights: new Set<string>(), books: new Set<string>() }
  const asideFails = { highlights: new Set<string>(), books: new Set<string>() }
  const wrap = (base: Storage, which: 'highlights' | 'books'): Storage => ({
    ...base,
    save: (async (name: string, data: object) => {
      if (saveFails[which].has(name)) throw new StorageSaveError(`${name}.json`, new Error('simulated'))
      return base.save(name, data)
    }) as Storage['save'],
    keepAside: async (name: string, label: string) => {
      if (asideFails[which].has(`${name}:${label}`)) throw new Error('simulated rename failure')
      return base.keepAside(name, label)
    }
  })
  const hlStorage = wrap(hlBase, 'highlights')
  const bkStorage = wrap(bkBase, 'books')
  const logs: string[] = []
  const session: Ctx['session'] = {
    recentBooks: [
      { path: PRESENT_PATH, openedAt: '2026-11-22T10:00:00.000Z' },
      { path: NEW_PATH.toUpperCase().replace('.PDF', '.pdf'), openedAt: '2026-11-21T10:00:00.000Z' },
      { path: OLD_PATH, openedAt: OLD_OPENED_AT }
    ],
    lastBook: { path: OLD_PATH, page: 3, pageCount: 4, fingerprint: 'fp-book', fileSize: 5000 }
  }
  const sessionPatches: unknown[] = []
  const forgotten: string[] = []
  const allowed: string[] = []
  const failures = { 'new-books': false, session: false }
  const existing = new Set<string>([PRESENT_PATH, NEW_PATH])
  const sizes = new Map<string, number>([[NEW_PATH, 5000]])
  const deps: RelocateDeps = {
    highlightsStorage: hlStorage,
    booksStorage: bkStorage,
    highlights: { forget: async (key) => void forgotten.push(`highlights:${key}`) },
    bookStates: { forget: async (key) => void forgotten.push(`books:${key}`) },
    session: {
      get: () => ({ data: structuredClone({ window: null, ...session }), readOnly: false }) as never,
      patch: (async (changes: Partial<Ctx['session']>) => {
        sessionPatches.push(structuredClone(changes))
        if (failures.session) throw new StorageSaveError('session.json', new Error('simulated'))
        Object.assign(session, structuredClone(changes))
        return { data: structuredClone({ window: null, ...session }), readOnly: false }
      }) as never
    },
    access: { allow: (path) => void allowed.push(path) },
    showOpenDialog: async () => ({ canceled: false, filePaths: [NEW_PATH] }),
    exists: async (path) => existing.has(path),
    fileSize: async (path) => sizes.get(path) ?? null,
    log: { info: (line) => void logs.push(line), warn: (line) => void logs.push(line) },
    failure: {
      take: (step) => {
        const hit = failures[step]
        failures[step] = false
        return hit
      }
    }
  }
  const relocate = createRelocate(deps)
  return {
    hlDir,
    bkDir,
    relocate,
    deps,
    logs,
    session,
    sessionPatches,
    forgotten,
    allowed,
    failures,
    hlStorage,
    bkStorage,
    existing,
    failSave: (which, name) => void saveFails[which].add(name),
    failKeepAside: (which, name, label) => void asideFails[which].add(`${name}:${label}`),
    run: async (identity = identityAt(NEW_PATH)) => {
      await relocate.dialog(OLD_PATH)
      return relocate.relocate(OLD_PATH, identity)
    }
  }
}

const oldHighlights = (): string =>
  json({ schemaVersion: 1, book: identityAt(OLD_PATH), highlights: [highlight(1, 'a note'), highlight(2)] })
const oldBooks = (): string => json({ schemaVersion: 1, book: identityAt(OLD_PATH), page: 3 })

async function seedOld(c: Ctx, only?: 'highlights' | 'books'): Promise<{ hl: string; bk: string }> {
  const hl = oldHighlights()
  const bk = oldBooks()
  if (only !== 'books') await writeFile(join(c.hlDir, `${OLD_KEY}.json`), hl, 'utf8')
  if (only !== 'highlights') await writeFile(join(c.bkDir, `${OLD_KEY}.json`), bk, 'utf8')
  return { hl, bk }
}

beforeEach(async () => {
  tmp = await makeTempFolder()
  ctx = await setUp()
})
afterEach(async () => {
  await tmp.cleanup()
})

/** AC-1's end state: new key files = old content + new path; old files kept aside, bytes equal. */
async function expectMoved(c: Ctx, old: { hl: string; bk: string }, only?: 'highlights' | 'books'): Promise<void> {
  const oldHl = JSON.parse(old.hl) as { book: object; highlights: unknown[] }
  if (only !== 'books') {
    expect(JSON.parse(await read(c.hlDir, `${NEW_KEY}.json`))).toMatchObject({
      schemaVersion: 1,
      book: { ...oldHl.book, path: NEW_PATH },
      highlights: oldHl.highlights
    })
    expect(await read(c.hlDir, `${OLD_KEY}.relocated-${STAMP}.json`)).toBe(old.hl)
  }
  if (only !== 'highlights') {
    expect(JSON.parse(await read(c.bkDir, `${NEW_KEY}.json`))).toMatchObject({
      schemaVersion: 1,
      book: { ...identityAt(OLD_PATH), path: NEW_PATH },
      page: 3
    })
    expect(await read(c.bkDir, `${OLD_KEY}.relocated-${STAMP}.json`)).toBe(old.bk)
  }
  expect(await names(c.hlDir)).not.toContain(`${OLD_KEY}.json`)
  expect(await names(c.bkDir)).not.toContain(`${OLD_KEY}.json`)
}

describe('F-030 relocate', () => {
  // wrong implementation caught: copies without keeping the old files aside / forgets openedAt or
  // lastBook / leaves a second Recent entry / logs a path
  it('F030_AC1_movesBothFilesAndFollowsSession', async () => {
    const old = await seedOld(ctx)
    const result = await ctx.run()
    expect(result).toEqual({ status: 'done', page: 3, highlightCount: 2 })
    await expectMoved(ctx, old)

    expect(ctx.allowed).toEqual([NEW_PATH])
    expect(ctx.session.recentBooks).toEqual([
      { path: PRESENT_PATH, openedAt: '2026-11-22T10:00:00.000Z' },
      { path: NEW_PATH, openedAt: OLD_OPENED_AT }
    ])
    expect(ctx.session.lastBook).toMatchObject({ path: NEW_PATH, page: 3 })

    expect(ctx.logs).toHaveLength(1)
    expect(ctx.logs[0]).toBe(`[relocate] ${OLD_KEY.slice(0, 8)} -> ${NEW_KEY.slice(0, 8)}: done (2 highlights)`)
    expect(ctx.logs[0]).not.toMatch(/Books|book\.pdf/i)
  })

  describe('AC-4', () => {
    // wrong implementation caught: no undo (a half-written new key stays), the earlier new-key file
    // lost under its `replaced` name, or old files touched before every write succeeded
    it.each([
      ['highlights write fails', 'highlights' as const],
      ['books write fails (new-books)', 'books' as const]
    ])('F030_AC4_failedWriteIsUndone: %s', async (_label, step) => {
      const old = await seedOld(ctx)
      const earlierBooks = json({ schemaVersion: 1, book: identityAt(NEW_PATH), page: 1 })
      const earlierHighlights = json({ schemaVersion: 1, book: identityAt(NEW_PATH), highlights: [] })
      await writeFile(join(ctx.bkDir, `${NEW_KEY}.json`), earlierBooks, 'utf8')
      await writeFile(join(ctx.hlDir, `${NEW_KEY}.json`), earlierHighlights, 'utf8')
      const hlBefore = await names(ctx.hlDir)
      const bkBefore = await names(ctx.bkDir)
      if (step === 'highlights') ctx.failSave('highlights', NEW_KEY)
      else ctx.failures['new-books'] = true

      await expect(ctx.run()).rejects.toBeDefined()

      expect(await names(ctx.hlDir)).toEqual(hlBefore)
      expect(await names(ctx.bkDir)).toEqual(bkBefore)
      expect(await read(ctx.bkDir, `${NEW_KEY}.json`)).toBe(earlierBooks)
      expect(await read(ctx.hlDir, `${NEW_KEY}.json`)).toBe(earlierHighlights)
      expect(await read(ctx.hlDir, `${OLD_KEY}.json`)).toBe(old.hl)
      expect(await read(ctx.bkDir, `${OLD_KEY}.json`)).toBe(old.bk)
      expect(ctx.sessionPatches).toEqual([])
    })

    // wrong implementation caught: an interrupted move that can't be finished (no equal-copy check,
    // a deleted old file) or a step 7 failure that turns the answer into an error
    describe('F030_AC4_stopAfterEachStepThenRetryEndsDone', () => {
      it('stop after step 4: the earlier new-key file is aside, nothing written', async () => {
        const old = await seedOld(ctx)
        const earlier = json({ schemaVersion: 1, book: identityAt(NEW_PATH), page: 1 })
        await writeFile(join(ctx.bkDir, `${NEW_KEY}.replaced-20261120-143000.json`), earlier, 'utf8')
        expect(await names(ctx.bkDir)).toContain(`${OLD_KEY}.json`)
        expect(await ctx.run()).toEqual({ status: 'done', page: 3, highlightCount: 2 })
        await expectMoved(ctx, old)
        expect(await read(ctx.bkDir, `${NEW_KEY}.replaced-20261120-143000.json`)).toBe(earlier)
      })

      it('stop after step 5 (highlights written only): the equal copy is kept, not rewritten', async () => {
        const old = await seedOld(ctx)
        const copy = json({
          schemaVersion: 1,
          book: identityAt(NEW_PATH),
          highlights: [highlight(1, 'a note'), highlight(2)]
        })
        await writeFile(join(ctx.hlDir, `${NEW_KEY}.json`), copy, 'utf8')
        expect(await ctx.run()).toEqual({ status: 'done', page: 3, highlightCount: 2 })
        await expectMoved(ctx, old)
        // an equal copy is no "other existing file": nothing is kept aside as `replaced`
        expect((await names(ctx.hlDir)).filter((n) => n.includes('.replaced-'))).toEqual([])
      })

      it('stop after step 6 (session patch fails): copies stay, a second try ends done', async () => {
        const old = await seedOld(ctx)
        ctx.failures.session = true
        await expect(ctx.run()).rejects.toBeDefined()
        expect(await read(ctx.hlDir, `${OLD_KEY}.json`)).toBe(old.hl)
        expect(await read(ctx.bkDir, `${OLD_KEY}.json`)).toBe(old.bk)
        expect(await names(ctx.hlDir)).toContain(`${NEW_KEY}.json`)
        expect(await names(ctx.bkDir)).toContain(`${NEW_KEY}.json`)
        expect(ctx.session.recentBooks.map((e) => e.path)).toContain(OLD_PATH)

        expect(await ctx.run()).toEqual({ status: 'done', page: 3, highlightCount: 2 })
        await expectMoved(ctx, old)
        expect((await names(ctx.hlDir)).filter((n) => n.includes('.replaced-'))).toEqual([])
        expect(ctx.session.recentBooks.map((e) => e.path)).toEqual([PRESENT_PATH, NEW_PATH])
      })

      it('step 7 fails for one file: still done, logged, that old file stays under the old key', async () => {
        const old = await seedOld(ctx)
        ctx.failKeepAside('books', OLD_KEY, 'relocated')
        expect(await ctx.run()).toEqual({ status: 'done', page: 3, highlightCount: 2 })
        expect(await read(ctx.bkDir, `${OLD_KEY}.json`)).toBe(old.bk)
        expect(await read(ctx.hlDir, `${OLD_KEY}.relocated-${STAMP}.json`)).toBe(old.hl)
        expect(await names(ctx.bkDir)).toContain(`${NEW_KEY}.json`)
        expect(ctx.session.recentBooks.map((e) => e.path)).toContain(NEW_PATH)
        expect(ctx.logs.length).toBeGreaterThanOrEqual(2)
        expect(ctx.logs.join('\n')).not.toMatch(/Books|book\.pdf/i)
      })

      it('an absent old file is skipped: only the highlights file moves', async () => {
        const old = await seedOld(ctx, 'highlights')
        expect(await ctx.run()).toEqual({ status: 'done', page: 1, highlightCount: 2 })
        await expectMoved(ctx, old, 'highlights')
        expect(await names(ctx.bkDir)).toEqual([])
      })
    })
  })

  // wrong implementation caught: the new key's highlights are checked only when the old book has a
  // highlights file (a never-highlighted book then replaces the chosen file's own highlights)
  describe('F030_AC3_refusesTargetWithHighlights', () => {
    it('old book has only a books file, the new key has 1 highlight: has-highlights, files unchanged', async () => {
      const old = await seedOld(ctx, 'books')
      const target = json({ schemaVersion: 1, book: identityAt(NEW_PATH), highlights: [highlight(7, 'mine')] })
      const targetBooks = json({ schemaVersion: 1, book: identityAt(NEW_PATH), page: 2 })
      await writeFile(join(ctx.hlDir, `${NEW_KEY}.json`), target, 'utf8')
      await writeFile(join(ctx.bkDir, `${NEW_KEY}.json`), targetBooks, 'utf8')
      const hlBefore = await names(ctx.hlDir)
      const bkBefore = await names(ctx.bkDir)

      expect(await ctx.run()).toEqual({ status: 'has-highlights' })

      expect(await names(ctx.hlDir)).toEqual(hlBefore)
      expect(await names(ctx.bkDir)).toEqual(bkBefore)
      expect(await read(ctx.hlDir, `${NEW_KEY}.json`)).toBe(target)
      expect(await read(ctx.bkDir, `${NEW_KEY}.json`)).toBe(targetBooks)
      expect(await read(ctx.bkDir, `${OLD_KEY}.json`)).toBe(old.bk)
      expect(ctx.sessionPatches).toEqual([])
    })
  })

  // wrong implementation caught: a check that lets a bad argument through, writes before checking,
  // sends the page's string to the disk, or logs a path
  describe('F030_AC5_refusesBadArguments', () => {
    const LONG = `C:\\${'a'.repeat(32_770)}.pdf`
    const goodIdentity = identityAt(NEW_PATH)
    const refusedLine = (channel: string, field: string, reason: string): RegExp =>
      new RegExp(`^\\[relocate\\] refused ${channel}: "${field}" \\(${reason}\\)$`)

    const dialogRows: Array<[string, unknown, string]> = [
      ['not a string', 42, 'not-a-string'],
      ['over 32,767 characters', LONG, 'too-long'],
      ['not in Recent', 'C:\\Books\\other.pdf', 'not-recent'],
      ['in Recent but the file exists', PRESENT_PATH, 'not-missing']
    ]
    it.each(dialogRows)('book:relocate-dialog, oldPath %s', async (_label, oldPath, reason) => {
      const dialog = vi.fn(ctx.deps.showOpenDialog)
      const exists = vi.fn(ctx.deps.exists)
      const relocate = createRelocate({ ...ctx.deps, showOpenDialog: dialog, exists })
      await expect(relocate.dialog(oldPath)).rejects.toBeDefined()
      expect(dialog).not.toHaveBeenCalled()
      expect(ctx.allowed).toEqual([])
      expect(ctx.logs).toHaveLength(1)
      expect(ctx.logs[0]).toMatch(refusedLine('book:relocate-dialog', 'oldPath', reason))
      expect(ctx.logs[0]).not.toMatch(/Books|a{20}/)
      if (reason !== 'not-missing') expect(exists).not.toHaveBeenCalled()
    })

    it.each(dialogRows)('book:relocate, oldPath %s', async (_label, oldPath, reason) => {
      await seedOld(ctx)
      const exists = vi.fn(ctx.deps.exists)
      const relocate = createRelocate({ ...ctx.deps, exists })
      await relocate.dialog(OLD_PATH)
      ctx.logs.length = 0
      exists.mockClear()
      await expect(relocate.relocate(oldPath, goodIdentity)).rejects.toBeDefined()
      expect(ctx.logs).toHaveLength(1)
      expect(ctx.logs[0]).toMatch(refusedLine('book:relocate', 'oldPath', reason))
      expect(ctx.logs[0]).not.toMatch(/Books|a{20}/)
      if (reason !== 'not-missing') expect(exists).not.toHaveBeenCalled()
      expect(await names(ctx.hlDir)).toEqual([`${OLD_KEY}.json`])
      expect(ctx.sessionPatches).toEqual([])
    })

    const identityRows: Array<[string, unknown, string, string]> = [
      ['not an object', 42, 'identity', 'invalid-value'],
      ['a path that is not the dialog choice', identityAt('C:\\Books\\elsewhere.pdf'), 'identity.path', 'not-chosen'],
      ['a fileSize other than the real one', { ...goodIdentity, fileSize: 5001 }, 'identity.fileSize', 'size-differs']
    ]
    it('book:relocate, a chosen file that is gone (size unreadable) is refused not-found, not size-differs', async () => {
      await seedOld(ctx)
      const relocate = createRelocate({ ...ctx.deps, fileSize: async () => null })
      await relocate.dialog(OLD_PATH)
      ctx.logs.length = 0
      await expect(relocate.relocate(OLD_PATH, goodIdentity)).rejects.toBeDefined()
      expect(ctx.logs).toHaveLength(1)
      expect(ctx.logs[0]).toMatch(refusedLine('book:relocate', 'identity.path', 'not-found'))
    })

    it.each(identityRows)('book:relocate, identity %s', async (_label, identity, field, reason) => {
      const old = await seedOld(ctx)
      await ctx.relocate.dialog(OLD_PATH)
      ctx.logs.length = 0
      await expect(ctx.relocate.relocate(OLD_PATH, identity)).rejects.toBeDefined()
      expect(ctx.logs).toHaveLength(1)
      expect(ctx.logs[0]).toMatch(refusedLine('book:relocate', field, reason))
      expect(ctx.logs[0]).not.toMatch(/Books|book\.pdf/i)
      expect(await names(ctx.hlDir)).toEqual([`${OLD_KEY}.json`])
      expect(await names(ctx.bkDir)).toEqual([`${OLD_KEY}.json`])
      expect(await read(ctx.hlDir, `${OLD_KEY}.json`)).toBe(old.hl)
      expect(ctx.sessionPatches).toEqual([])
      expect(ctx.forgotten).toEqual([])
    })

    it('book:relocate, a UNC identity path is refused not-chosen and never reaches keyOf or fileSize', async () => {
      await seedOld(ctx)
      const UNC = String.raw`\\remote-host\share\book.pdf`
      const seen: string[] = []
      const fileSize = vi.fn(ctx.deps.fileSize)
      const relocate = createRelocate({
        ...ctx.deps,
        fileSize,
        keyOf: (path) => {
          seen.push(path)
          return bookKey(path)
        }
      })
      await relocate.dialog(OLD_PATH)
      ctx.logs.length = 0
      seen.length = 0
      await expect(relocate.relocate(OLD_PATH, identityAt(UNC))).rejects.toBeDefined()
      expect(ctx.logs).toHaveLength(1)
      expect(ctx.logs[0]).toMatch(refusedLine('book:relocate', 'identity.path', 'not-chosen'))
      expect(seen).not.toContain(UNC)
      expect(fileSize).not.toHaveBeenCalledWith(UNC)
      expect(ctx.forgotten).toEqual([])
      expect(ctx.sessionPatches).toEqual([])
    })

    it('book:relocate without a dialog first: no remembered target', async () => {
      await seedOld(ctx)
      await expect(ctx.relocate.relocate(OLD_PATH, goodIdentity)).rejects.toBeDefined()
      expect(ctx.logs).toHaveLength(1)
      expect(ctx.logs[0]).toMatch(refusedLine('book:relocate', 'identity.path', 'not-chosen'))
      expect(await names(ctx.bkDir)).toEqual([`${OLD_KEY}.json`])
    })

    it('book:relocate after a cancelled second dialog: the earlier choice is no longer the target', async () => {
      await seedOld(ctx)
      let cancel = false
      const relocate = createRelocate({
        ...ctx.deps,
        showOpenDialog: async () => (cancel ? { canceled: true, filePaths: [] } : { canceled: false, filePaths: [NEW_PATH] })
      })
      await relocate.dialog(OLD_PATH)
      cancel = true
      expect(await relocate.dialog(OLD_PATH)).toBeNull()
      ctx.logs.length = 0
      await expect(relocate.relocate(OLD_PATH, goodIdentity)).rejects.toBeDefined()
      expect(ctx.logs[0]).toMatch(refusedLine('book:relocate', 'identity.path', 'not-chosen'))
      expect(await names(ctx.bkDir)).toEqual([`${OLD_KEY}.json`])
    })
  })
})
