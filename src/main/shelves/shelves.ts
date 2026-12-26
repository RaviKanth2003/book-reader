// The shelves service (F-057): the reader's own shelves, and which books are on them.
//
//   page ──name / id / path──► one queue ──► types ► ids, name ► limit ► path ► can be written?
//                                              │ any "no": one log line, { ok: false, reason }
//                                              ▼
//        settings.json `shelves` (one strict patch)   books\<key>.json `shelfIds` (one strict patch)
//
// Everything the page sends is checked here. Every change starts from the stored list, not from the
// shown one, so an item this app can't read stays in the file. A log line never holds a name, a
// path or a title.
import { randomUUID } from 'node:crypto'
import type { CreateShelfReply, SetBookShelfReply, Shelf, ShelfRefusal, ShelvesReply } from '../../shared/ipc'
import type { BookStates } from '../book-state/book-state'
import type { Library } from '../library/library'
import type { Log } from '../log'
import type { SettingsFile } from '../saved/app-files'
import { isPlainObject } from '../saved/saved-fields'
import type { SavedFile } from '../saved/saved-file'
import { StorageReadOnlyError } from '../storage/errors'
import {
  checkShelfName,
  cleanShelfName,
  idOfItem,
  isShelf,
  liveShelves,
  MAX_SHELVES,
  shelvesOf,
  type ShelfChange
} from './shelf-rules'

export interface Shelves {
  /** A new shelf; with a `path`, that book is put on it (both files are checked first, settings saved first). */
  create(name: unknown, path?: unknown): Promise<CreateShelfReply>
  rename(id: unknown, name: unknown): Promise<ShelvesReply>
  /** Takes the shelf out of settings.json only: its books keep the id, so `restore` is exact. */
  remove(id: unknown): Promise<ShelvesReply>
  /** Undo of a `remove` of this session. */
  restore(id: unknown): Promise<ShelvesReply>
  /** `{ on, off }`: one write, so a move never leaves the book on neither shelf. */
  setBook(path: unknown, change: unknown): Promise<SetBookShelfReply>
  /** Runs `task` in the shelves' queue, so no shelf change overlaps it (F-030's relocate). */
  exclusive<T>(task: () => Promise<T>): Promise<T>
}

export interface ShelvesDeps {
  settings: Pick<SavedFile<SettingsFile>, 'get' | 'patch'>
  library: Pick<Library, 'shelfBook'>
  books: Pick<BookStates, 'canSetShelves' | 'setShelves'>
  log: Pick<Log, 'info' | 'warn'>
  newId?(): string
}

/** Longer is refused before any cleaning. */
const MAX_RAW_NAME = 1000

type Refused = { ok: false; reason: ShelfRefusal }

export function createShelves(deps: ShelvesDeps): Shelves {
  const { settings, library, books, log } = deps
  const newId = deps.newId ?? randomUUID
  /** The items of each shelf deleted in this session, as they were stored. */
  const deleted = new Map<string, unknown[]>()
  let queue: Promise<unknown> = Promise.resolve()

  function exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task)
    // A failed task must not block the next one.
    queue = run.catch(() => undefined)
    return run
  }

  const refuse = (channel: string, reason: ShelfRefusal): Refused => {
    log.warn(`[shelves] ${channel} refused: ${reason}`)
    return { ok: false, reason }
  }
  const stored = (): unknown[] => settings.get().data.shelves
  const live = (): Shelf[] => liveShelves(stored())

  /** The cleaned name, or why it can't be used beside `others`. */
  function nameOf(name: unknown, others: readonly Shelf[]): { name: string } | ShelfRefusal {
    if (typeof name !== 'string' || name.length > MAX_RAW_NAME) return 'invalid'
    const cleaned = cleanShelfName(name)
    const problem = checkShelfName(
      cleaned,
      others.map((shelf) => shelf.name)
    )
    if (problem === null) return { name: cleaned }
    return problem === 'taken' ? 'name-taken' : 'invalid'
  }

  const liveShelf = (id: unknown): Shelf | undefined =>
    typeof id === 'string' ? live().find((shelf) => shelf.id === id) : undefined

  /** Saves the list; null, or why it wasn't saved (then memory is as before). */
  async function save(items: unknown[]): Promise<ShelfRefusal | null> {
    try {
      await settings.patch({ shelves: items }, { rejectOnSaveFailure: true })
      return null
    } catch (error) {
      return error instanceof StorageReadOnlyError ? 'read-only' : 'save-failed'
    }
  }

  /** Saves the list, logs what was done and answers with the shelves. */
  async function change(channel: string, done: string, items: unknown[]): Promise<ShelvesReply> {
    const failed = await save(items)
    if (failed !== null) return refuse(channel, failed)
    const shelves = live()
    log.info(`[shelves] ${done} (${shelves.length} shelves)`)
    return { ok: true, shelves }
  }

  /** The ids a book keeps: every stored item's (also one this app can't show) and this session's deleted ones. */
  const knownIds = (): Set<string> => {
    const ids = stored().map(idOfItem)
    return new Set([...ids.filter((id) => id !== null), ...deleted.keys()])
  }

  async function putBook(
    book: { path: string; key: string },
    shelfChange: ShelfChange
  ): Promise<{ ok: true; shelfIds: string[] } | Refused> {
    const result = await books.setShelves(book.path, book.key, shelfChange, knownIds())
    if (!result.ok) return result
    if (result.changed) {
      const what = shelfChange.on === undefined ? 'off' : shelfChange.off === undefined ? 'on' : 'moved'
      log.info(`[shelves] book ${book.key.slice(0, 8)}: ${what}`)
    }
    return { ok: true, shelfIds: shelvesOf(result.stored, live()) }
  }

  async function create(name: unknown, path?: unknown): Promise<CreateShelfReply> {
    const channel = 'shelves:create'
    const shelves = live()
    const checked = nameOf(name, shelves)
    if (typeof checked === 'string') return refuse(channel, checked)
    if (shelves.length >= MAX_SHELVES) return refuse(channel, 'limit')
    let book: { path: string; key: string } | null = null
    if (path !== undefined) {
      const found = await library.shelfBook(path)
      if (!found.ok) return refuse(channel, found.reason)
      book = found
    }
    if (settings.get().readOnly) return refuse(channel, 'read-only')
    if (book !== null && !(await books.canSetShelves(book.path, book.key))) return refuse(channel, 'read-only')

    const id = newId()
    const reply = await change(channel, 'created', [...stored(), { id, name: checked.name }])
    if (!reply.ok) return reply
    if (book === null) return { ...reply, id }
    const put = await putBook(book, { on: id })
    if (put.ok) return { ...reply, id, shelfIds: put.shelfIds }
    // The shelf exists; the page is told the book isn't on it (no `shelfIds`).
    log.warn(`[shelves] book ${book.key.slice(0, 8)}: not put on the new shelf: ${put.reason}`)
    return { ...reply, id }
  }

  function rename(id: unknown, name: unknown): Promise<ShelvesReply> {
    const channel = 'shelves:rename'
    const shelf = liveShelf(id)
    if (shelf === undefined) return Promise.resolve(refuse(channel, 'invalid'))
    const checked = nameOf(
      name,
      live().filter((other) => other.id !== shelf.id)
    )
    if (typeof checked === 'string') return Promise.resolve(refuse(channel, checked))
    const items = stored()
    const at = items.findIndex((item) => isShelf(item) && item.id === shelf.id)
    const next = items.map((item, index) => (index === at ? { ...(item as Shelf), name: checked.name } : item))
    return change(channel, 'renamed', next)
  }

  async function remove(id: unknown): Promise<ShelvesReply> {
    const channel = 'shelves:delete'
    const shelf = liveShelf(id)
    if (shelf === undefined) return refuse(channel, 'invalid')
    const items = stored()
    // Every item of that id: a duplicate would else appear in its place.
    const taken = items.filter((item) => idOfItem(item) === shelf.id)
    const reply = await change(
      channel,
      'deleted',
      items.filter((item) => idOfItem(item) !== shelf.id)
    )
    if (reply.ok) deleted.set(shelf.id, taken)
    return reply
  }

  async function restore(id: unknown): Promise<ShelvesReply> {
    const channel = 'shelves:restore'
    const taken = typeof id === 'string' ? deleted.get(id) : undefined
    const shelf = taken?.find(isShelf)
    if (typeof id !== 'string' || taken === undefined || shelf === undefined) return refuse(channel, 'invalid')
    const shelves = live()
    if (shelves.length >= MAX_SHELVES) return refuse(channel, 'limit')
    const checked = nameOf(shelf.name, shelves)
    if (typeof checked === 'string') return refuse(channel, checked)
    const reply = await change(channel, 'restored', [...stored(), ...taken])
    if (reply.ok) deleted.delete(id)
    return reply
  }

  /** A plain object with `on`, `off` or both, each a saved shelf's id, not the same; else null. */
  function changeOf(value: unknown): ShelfChange | null {
    if (!isPlainObject(value)) return null
    const keys = Object.keys(value)
    if (keys.length === 0 || keys.some((key) => key !== 'on' && key !== 'off')) return null
    if (keys.some((key) => liveShelf(value[key]) === undefined)) return null
    const shelfChange = value as ShelfChange
    return shelfChange.on === shelfChange.off ? null : shelfChange
  }

  async function setBook(path: unknown, value: unknown): Promise<SetBookShelfReply> {
    const channel = 'shelves:set-book'
    const shelfChange = changeOf(value)
    if (shelfChange === null) return refuse(channel, 'invalid')
    const found = await library.shelfBook(path)
    if (!found.ok) return refuse(channel, found.reason)
    const put = await putBook(found, shelfChange)
    return put.ok ? put : refuse(channel, put.reason)
  }

  return {
    create: (name, path) => exclusive(() => create(name, path)),
    rename: (id, name) => exclusive(() => rename(id, name)),
    remove: (id) => exclusive(() => remove(id)),
    restore: (id) => exclusive(() => restore(id)),
    setBook: (path, change_) => exclusive(() => setBook(path, change_)),
    exclusive
  }
}
