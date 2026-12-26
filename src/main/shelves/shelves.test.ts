// F-057: the shelves service on the real saved files and book states, in a temp folder.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deferred, fsError, makeFs, makeHarness, makeTempFolder, type TempFolder } from '../../../test-utils/storage-harness'
import { createBookStates } from '../book-state/book-state'
import { bookKey } from '../highlights/book-key'
import { createAppSavedFiles } from '../saved/app-files'
import { nodeStorageFs, type StorageFs } from '../storage/storage-fs'
import { createShelves } from './shelves'

const failing = (): string => {
  throw new Error('ENOENT')
}
const P = 'D:\\Books\\Secret One.pdf'
const Q = 'D:\\Books\\Secret Two.pdf'
const MISSING = 'D:\\Books\\gone.pdf'
const keyOf = (path: string): string => bookKey(path, failing)
const UNKNOWN = '00000000-0000-4000-8000-00000000abcd'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

let tmp: TempFolder
let books: string
const lines: string[] = []

beforeEach(async () => {
  tmp = await makeTempFolder()
  books = join(tmp.dir, 'books')
  await mkdir(books, { recursive: true })
  lines.length = 0
})
afterEach(async () => {
  await tmp.cleanup()
})

/** The app as started: its saved files loaded from the temp folder. */
async function start(options: { settingsFs?: StorageFs; booksFs?: StorageFs } = {}) {
  const log = {
    info: (line: string) => void lines.push(line),
    warn: (line: string) => void lines.push(line),
    error: (line: string) => void lines.push(line)
  }
  const settingsStorage = makeHarness(tmp.dir).create(options.settingsFs === undefined ? {} : { fs: options.settingsFs })
  const bookStorage = makeHarness(books).create(options.booksFs === undefined ? {} : { fs: options.booksFs })
  /** Every save, in the order it was asked for. */
  const saves: Array<{ name: string; data: Record<string, unknown> }> = []
  const recording = (storage: typeof bookStorage) => ({
    load: storage.load.bind(storage),
    keepAside: storage.keepAside.bind(storage),
    peek: storage.peek.bind(storage),
    save: (name: string, data: object) => {
      saves.push({ name, data: structuredClone(data) as Record<string, unknown> })
      return storage.save(name, data)
    }
  })
  const files = createAppSavedFiles({ storage: recording(settingsStorage) as never, log: log as never, testMode: false })
  await files.settings.load()
  const states = createBookStates({
    storage: recording(bookStorage) as never,
    access: { isAllowed: () => true },
    session: {
      get: () => ({ data: { recentBooks: [] }, readOnly: false }),
      patch: () => Promise.resolve({ data: { recentBooks: [] }, readOnly: false })
    } as never,
    log,
    bookNames: new Map(),
    exists: () => Promise.resolve(true),
    realpath: failing,
    hasFile: (key: string) => Promise.resolve(existsSync(join(books, `${key}.json`)))
  } as never)
  const shelfBook = vi.fn((path: unknown) => {
    if (typeof path !== 'string') return Promise.resolve({ ok: false as const, reason: 'invalid' as const })
    if (path === MISSING) return Promise.resolve({ ok: false as const, reason: 'missing' as const })
    if (path !== P && path !== Q) return Promise.resolve({ ok: false as const, reason: 'not-listed' as const })
    return Promise.resolve({ ok: true as const, path, key: keyOf(path) })
  })
  const shelves = createShelves({ settings: files.settings, library: { shelfBook }, books: states, log })
  return { shelves, files, states, saves, shelfBook }
}

type App = Awaited<ReturnType<typeof start>>
type Reply = { ok: boolean; reason?: string; id?: string; shelves?: Array<{ id: string; name: string }>; shelfIds?: string[] }

async function made(app: App, name: string, path?: string): Promise<string> {
  const reply = (await app.shelves.create(name, path)) as Reply
  expect(reply.ok, `create ${name}`).toBe(true)
  return reply.id as string
}

const settingsFile = (): string => join(tmp.dir, 'settings.json')
const bookFile = (path: string): string => join(books, `${keyOf(path)}.json`)
const json = async (file: string): Promise<Record<string, unknown>> => JSON.parse(await readFile(file, 'utf8'))
const storedShelves = async (): Promise<Array<Record<string, unknown>>> =>
  (await json(settingsFile()))['shelves'] as Array<Record<string, unknown>>
const storedIds = async (path: string): Promise<unknown> => (await json(bookFile(path)))['shelfIds']

/** Every file under the temp folder, as text. */
async function snapshot(): Promise<Record<string, string>> {
  const result: Record<string, string> = {}
  for (const file of (await readdir(tmp.dir)).sort()) {
    if (file !== 'books') result[file] = await readFile(join(tmp.dir, file), 'utf8')
  }
  for (const file of (await readdir(books)).sort()) result[`books/${file}`] = await readFile(join(books, file), 'utf8')
  return result
}

async function refused(app: App, channel: string, call: () => Promise<unknown>, reason: string, label: string): Promise<void> {
  const disk = await snapshot()
  const memory = app.files.settings.get()
  const before = lines.length
  await expect(call(), label).resolves.toEqual({ ok: false, reason })
  expect(await snapshot(), label).toEqual(disk)
  expect(app.files.settings.get(), label).toEqual(memory)
  const added = lines.slice(before).filter((line) => line.includes('[shelves]'))
  expect(added, label).toHaveLength(1)
  expect(added[0], label).toContain(`${channel} refused: ${reason}`)
  expect(added[0], label).not.toMatch(/Secret|Java|Reference|gone|\.pdf|D:\\/i)
}

/** Bad shelf names, with the reason each is refused for. */
const BAD_NAMES: Array<[string, unknown, string]> = [
  ['a number', 5, 'invalid'],
  ['null', null, 'invalid'],
  ['an object', { toString: () => 'X' }, 'invalid'],
  ['empty', '', 'invalid'],
  ['only spaces', '    ', 'invalid'],
  ['41 characters', 'a'.repeat(41), 'invalid'],
  ['a huge string', 'a'.repeat(1001), 'invalid'],
  ['a taken name', 'JAVA', 'name-taken'],
  ['a taken name after cleaning', ' Ja\u202Eva ', 'name-taken']
]

/** Two shelves, `Java` and `Reference`, and one book on `Java`. */
async function startWithTwoShelves(): Promise<{ app: App; j: string }> {
  const app = await start()
  const j = await made(app, 'Java')
  await made(app, 'Reference')
  expect(await app.shelves.setBook(P, { on: j })).toMatchObject({ ok: true, shelfIds: [j] })
  return { app, j }
}

describe('shelves service (F-057)', () => {
  // The four F057_AC9_*Refused tests catch: main trusting the page (types, names, ids, the 31st,
  // paths), a partial write on a refusal, a name or path in the log.
  it('F057_AC9_createArgumentsRefused', async () => {
    const { app } = await startWithTwoShelves()
    const s = app.shelves
    const create = 'shelves:create'
    for (const [label, name, reason] of BAD_NAMES) {
      await refused(app, create, () => s.create(name), reason, `create: ${label}`)
      await refused(app, create, () => s.create(name, Q), reason, `create with a book: ${label}`)
    }
    await refused(app, create, () => s.create('New', 5), 'invalid', 'create: path a number')
    await refused(app, create, () => s.create('New', 'D:\\Other\\x.pdf'), 'not-listed', 'create: unlisted path')
    await refused(app, create, () => s.create('New', MISSING), 'missing', 'create: file gone')
  })

  it('F057_AC9_renameDeleteRestoreArgumentsRefused', async () => {
    const { app, j } = await startWithTwoShelves()
    const s = app.shelves
    for (const [label, name, reason] of BAD_NAMES) {
      await refused(app, 'shelves:rename', () => s.rename(j, reason === 'name-taken' ? 'reference' : name), reason, `rename: ${label}`)
    }
    for (const [label, id] of [
      ['a number', 5],
      ['text', 'not-an-id'],
      ['an unknown id', UNKNOWN]
    ] as const) {
      await refused(app, 'shelves:rename', () => s.rename(id, 'Free'), 'invalid', `rename: ${label}`)
      await refused(app, 'shelves:delete', () => s.remove(id), 'invalid', `delete: ${label}`)
      await refused(app, 'shelves:restore', () => s.restore(id), 'invalid', `restore: ${label}`)
    }
    await refused(app, 'shelves:restore', () => s.restore(j), 'invalid', 'restore: a shelf that was never deleted')

    // the good calls still work: renaming a shelf to its own name in another case
    await expect(s.rename(j, 'JAVA')).resolves.toMatchObject({ ok: true })
    expect((await storedShelves()).map((x) => x['name'])).toEqual(['JAVA', 'Reference'])
  })

  it('F057_AC9_setBookArgumentsRefused', async () => {
    const { app, j } = await startWithTwoShelves()
    const s = app.shelves
    const set = 'shelves:set-book'
    const changes: Array<[string, unknown]> = [
      ['null', null],
      ['a string', j],
      ['an array', [j]],
      ['no key', {}],
      ['an extra key', { on: j, extra: 1 }],
      ['a number', { on: 5 }],
      ['an unknown on', { on: UNKNOWN }],
      ['an unknown off', { off: UNKNOWN }],
      ['on equals off', { on: j, off: j }]
    ]
    for (const [label, change] of changes) {
      await refused(app, set, () => s.setBook(P, change), 'invalid', `set-book: ${label}`)
    }
    await refused(app, set, () => s.setBook(5, { on: j }), 'invalid', 'set-book: path a number')
    await refused(app, set, () => s.setBook('D:\\Other\\x.pdf', { off: j }), 'not-listed', 'set-book: unlisted')
    await refused(app, set, () => s.setBook(MISSING, { on: j }), 'missing', 'set-book: file gone')
  })

  it('F057_AC9_thirtyFirstShelfRefused', async () => {
    const shelves = Array.from({ length: 30 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      name: `Shelf ${i + 1}`
    }))
    await writeFile(settingsFile(), JSON.stringify({ schemaVersion: 1, shelves }), 'utf8')
    const app = await start()
    const s = app.shelves
    await expect(s.setBook(P, { on: shelves[0]?.id })).resolves.toMatchObject({ ok: true })
    const create = 'shelves:create'
    await refused(app, create, () => s.create('One too many'), 'limit', 'create: the 31st')
    await refused(app, create, () => s.create('One too many', Q), 'limit', 'create: the 31st, with a book')
  })

  // Catches: both creates reading the same list, so one shelf is lost or both get one id.
  it('F057_AC9_twoCreatesTwoIds', async () => {
    const app = await start()
    const [a, b] = (await Promise.all([app.shelves.create('Alpha'), app.shelves.create('Beta')])) as Reply[]
    expect([a?.ok, b?.ok]).toEqual([true, true])
    expect(a?.id).toMatch(UUID)
    expect(b?.id).toMatch(UUID)
    expect(a?.id).not.toBe(b?.id)
    expect((await storedShelves()).map((x) => [x['id'], x['name']])).toEqual([
      [a?.id, 'Alpha'],
      [b?.id, 'Beta']
    ])
  })

  // Catches: a move done as off then on (a moment on neither shelf, and lost if the second fails).
  it('F057_AC9_moveIsOnePatch', async () => {
    const app = await start()
    const j = await made(app, 'Java')
    const r = await made(app, 'Reference')
    await app.shelves.setBook(P, { on: j })
    app.saves.length = 0
    await expect(app.shelves.setBook(P, { on: r, off: j })).resolves.toEqual({ ok: true, shelfIds: [r] })
    expect(app.saves).toHaveLength(1)
    expect(app.saves[0]).toMatchObject({ name: keyOf(P), data: { shelfIds: [r] } })
    expect(await storedIds(P)).toEqual([r])
  })

  // Catches: the shelf made before the book is known to be writable, the book written first (an id
  // with no shelf), a failed book write reported as a refusal or as the book being on the shelf.
  it('F057_AC9_createWithBookChecksBothFirst', async () => {
    // a read-only book: no shelf is made
    const newer = JSON.stringify({ schemaVersion: 999, book: null, page: 1 })
    await writeFile(bookFile(P), newer, 'utf8')
    let app = await start()
    await refused(app, 'shelves:create', () => app.shelves.create('Java', P), 'read-only', 'read-only book')
    expect(existsSync(settingsFile())).toBe(false)

    // the settings are saved before the book
    app.saves.length = 0
    const reply = (await app.shelves.create('Java', Q)) as Reply
    expect(reply).toMatchObject({ ok: true, shelves: [{ name: 'Java' }] })
    expect(reply.shelfIds).toEqual([reply.id])
    expect(app.saves.map((s) => s.name)).toEqual(['settings', keyOf(Q)])
    expect(await storedIds(Q)).toEqual([reply.id])

    // a failed book write: the shelf stays, the reply has no shelfIds
    const R = P
    await rm(bookFile(R), { force: true })
    app = await start({
      booksFs: makeFs({
        rename: (from, to) => (to.endsWith(`${keyOf(R)}.json`) ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to))
      })
    })
    const half = (await app.shelves.create('Reference', R)) as Reply
    expect(half.ok).toBe(true)
    expect(half).not.toHaveProperty('shelfIds')
    expect(half.shelves?.map((s) => s.name)).toEqual(['Java', 'Reference'])
    expect((await storedShelves()).map((s) => s['name'])).toEqual(['Java', 'Reference'])
    expect(existsSync(bookFile(R))).toBe(false)

    // a failed settings write: nothing at all
    app = await start({
      settingsFs: makeFs({
        rename: (from, to) => (to.endsWith('settings.json') ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to))
      })
    })
    const disk = await snapshot()
    await expect(app.shelves.create('Third', R)).resolves.toEqual({ ok: false, reason: 'save-failed' })
    expect((await storedShelves()).map((s) => s['name'])).toEqual(['Java', 'Reference'])
    expect(existsSync(bookFile(R))).toBe(false)
    expect((await snapshot())[`books/${keyOf(Q)}.json`]).toBe(disk[`books/${keyOf(Q)}.json`])

    // read-only settings: no shelf change, no book file
    const settings = JSON.stringify({ schemaVersion: 999, shelves: [{ id: UNKNOWN, name: 'Old' }] })
    await writeFile(settingsFile(), settings, 'utf8')
    app = await start()
    await refused(app, 'shelves:create', () => app.shelves.create('New', R), 'read-only', 'read-only settings')
    await refused(app, 'shelves:rename', () => app.shelves.rename(UNKNOWN, 'New'), 'read-only', 'read-only rename')
    await refused(app, 'shelves:delete', () => app.shelves.remove(UNKNOWN), 'read-only', 'read-only delete')
    expect(existsSync(bookFile(R))).toBe(false)
  })

  // Catches: delete rewriting the books (Undo not exact), a later change dropping the deleted id,
  // restore breaking the limit or the name rule, undo after a restart, a failed delete half done.
  it('F057_AC6_deleteAndRestoreExact', async () => {
    let app = await start()
    const j = await made(app, 'Java')
    const r = await made(app, 'Reference')
    await app.shelves.setBook(P, { on: j })
    await app.shelves.setBook(Q, { on: j })
    const before = await snapshot()

    app.saves.length = 0
    await expect(app.shelves.remove(j)).resolves.toMatchObject({ ok: true, shelves: [{ id: r }] })
    expect(app.saves.map((s) => s.name)).toEqual(['settings'])
    const after = await snapshot()
    expect(after[`books/${keyOf(P)}.json`]).toBe(before[`books/${keyOf(P)}.json`])
    expect(after[`books/${keyOf(Q)}.json`]).toBe(before[`books/${keyOf(Q)}.json`])

    // the book goes on another shelf in between: the deleted id is kept
    await expect(app.shelves.setBook(P, { on: r })).resolves.toMatchObject({ ok: true })
    expect(await storedIds(P)).toEqual(expect.arrayContaining([j, r]))

    await expect(app.shelves.restore(j)).resolves.toMatchObject({ ok: true })
    expect((await storedShelves()).map((s) => [s['id'], s['name']]).sort()).toEqual(
      [
        [j, 'Java'],
        [r, 'Reference']
      ].sort()
    )
    expect(await storedIds(P)).toEqual(expect.arrayContaining([j, r]))
    expect(await storedIds(Q)).toEqual([j])

    // another shelf has the name now
    await app.shelves.remove(j)
    const other = await made(app, 'java')
    await refused(app, 'shelves:restore', () => app.shelves.restore(j), 'name-taken', 'restore: name taken')
    await app.shelves.remove(other)

    // 30 shelves already
    for (let i = 2; i <= 30; i++) await made(app, `Shelf ${i}`)
    await refused(app, 'shelves:restore', () => app.shelves.restore(j), 'limit', 'restore: the 31st')

    // after a restart there is nothing to bring back
    app = await start()
    await refused(app, 'shelves:restore', () => app.shelves.restore(j), 'invalid', 'restore after restart')

    // a failed delete save changes nothing
    app = await start({
      settingsFs: makeFs({
        rename: (from, to) => (to.endsWith('settings.json') ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to))
      })
    })
    const disk = await snapshot()
    const memory = app.files.settings.get()
    await expect(app.shelves.remove(r)).resolves.toEqual({ ok: false, reason: 'save-failed' })
    expect(app.files.settings.get()).toEqual(memory)
    expect((await snapshot())['settings.json']).toBe(disk['settings.json'])
  }, 30_000) // 30 shelves saved on a real disk: over 5 s when the PC is busy

  // Catches: the stored list rebuilt from the shown one, so bad items and unknown keys are lost.
  it('F057_AC8_badItemSurvivesEveryChange', async () => {
    const java = { id: '00000000-0000-4000-8000-000000000001', name: 'Java' }
    const bad = { id: '00000000-0000-4000-8000-000000000002', name: 7, colour: 'x' }
    const kept = { id: '00000000-0000-4000-8000-000000000003', name: 'Ref', colour: 'red' }
    await writeFile(settingsFile(), JSON.stringify({ schemaVersion: 1, shelves: [java, bad, kept] }), 'utf8')
    const app = await start()
    const has = async (label: string): Promise<void> => {
      expect(await storedShelves(), label).toContainEqual(bad)
    }

    const added = await made(app, 'New')
    await has('create')
    expect(await storedShelves()).toContainEqual(kept)
    await expect(app.shelves.rename(java.id, 'Coffee')).resolves.toMatchObject({ ok: true })
    await has('rename')
    expect(await storedShelves()).toContainEqual({ id: java.id, name: 'Coffee' })
    await expect(app.shelves.remove(kept.id)).resolves.toMatchObject({ ok: true })
    await has('delete')
    await expect(app.shelves.restore(kept.id)).resolves.toMatchObject({ ok: true })
    await has('restore')
    expect(await storedShelves()).toContainEqual(kept)
    expect((await storedShelves()).map((s) => s['id'])).toContain(added)
  })

  // Catches: a shelf change overlapping a relocate (it could overwrite the file being written), a
  // failed relocate blocking every later shelf change.
  it('F057_AC8_exclusiveHoldsShelfChanges', async () => {
    const app = await start()
    const j = await made(app, 'Java')
    for (const fails of [false, true]) {
      const hold = deferred()
      const order: string[] = []
      const task = app.shelves.exclusive(async () => {
        await hold.promise
        order.push('task')
        if (fails) throw new Error('relocate failed')
      })
      const taskDone = task.then(
        () => 'ok',
        () => 'failed'
      )
      app.shelfBook.mockClear()
      app.saves.length = 0
      const change = app.shelves.setBook(P, fails ? { off: j } : { on: j }).then((reply) => {
        order.push('set-book')
        return reply
      })
      await new Promise((resolve) => setTimeout(resolve, 30))
      expect(app.saves).toEqual([])
      expect(order).toEqual([])
      hold.resolve()
      await expect(change).resolves.toMatchObject({ ok: true })
      expect(await taskDone).toBe(fails ? 'failed' : 'ok')
      expect(order).toEqual(['task', 'set-book'])
    }
  })
})
