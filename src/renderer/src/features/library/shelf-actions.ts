// F-057: what the Library asks main to change about the reader's own shelves, the messages when main
// says no, and the name box that makes or renames a shelf.
//
//   drop / tick / name box / Delete / Undo ─► shelves:* ─► ok: the store ─► rows, ring and chips
//                                                       └► no: a message, nothing on screen changes
import { createStore } from 'zustand/vanilla'
import type { Shelf, ShelfRefusal, ShelvesReply } from '../../../../shared/ipc'
import { warn } from '../../app-log'
import {
  BOOK_NOT_SHELVED,
  deletedShelfMessage,
  notRestoredMessage,
  SHELF_LIMIT_HINT,
  shelfNotChangedMessage
} from '../../lib/shelf-messages'
import { type BookPlace, placesOf } from '../../lib/shelf-rows'
import { noticesStore } from '../../stores/notices-store'
import { FOLDER_UNDO_TIMEOUT_MS, libraryStore, refreshLibrary } from './index'
import { LIBRARY_HEADING_ID } from './recent-section'
import { bookKey } from './spine'

/** What the open name box is for; null: closed. */
export type NameBox =
  /** `focusBook`: the shelf comes from a drop, so its book gets the focus afterwards. */
  { kind: 'new'; path?: string; focusBook?: boolean } | { kind: 'rename'; shelf: Shelf }

export const nameBoxStore = createStore<{ box: NameBox | null }>()(() => ({ box: null }))
export const openNameBox = (box: NameBox): void => nameBoxStore.setState({ box })
export const closeNameBox = (): void => nameBoxStore.setState({ box: null })

/** The key of the book dropped last: its shelf shows enough boards to reach it. */
export const landedStore = createStore<{ key: string | null }>()(() => ({ key: null }))

const say = (message: string): void => void noticesStore.getState().push('info', message)

/** A lost answer counts as one that couldn't be saved. */
async function ask<T>(call: Promise<T>): Promise<T | { ok: false; reason: ShelfRefusal }> {
  try {
    return await call
  } catch (error) {
    warn(`[shelves] no answer from main: ${error instanceof Error ? error.name : 'unknown'}`)
    return { ok: false, reason: 'save-failed' }
  }
}

/** Focuses the book at `place` (or the first place it still stands at) and scrolls it into view. */
function landBook(path: string, place: BookPlace): void {
  const { scan, recent, shelves, bookShelves } = libraryStore.getState()
  const places = placesOf(path, scan, recent, shelves, bookShelves)
  const at = places.includes(place) ? place : places[0]
  if (at === undefined) return
  const key = bookKey(path, at)
  landedStore.setState({ key })
  // After the render: the book is drawn at its new place.
  window.setTimeout(() => {
    const book = document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)
    if (book === null) return
    book.focus({ preventScroll: true })
    // Room for the sticky header above and the shelf's name below.
    book.style.scrollMargin = '96px 0 64px'
    book.scrollIntoView({ block: 'nearest' })
    book.style.scrollMargin = ''
  }, 0)
}

/** Puts a book on a shelf, takes it off one, or both. With `land`, a drop: the book gets the focus there. */
export async function changeBook(path: string, change: { on?: string; off?: string }, land?: BookPlace): Promise<void> {
  const reply = await ask(window.bookReader.shelvesSetBook(path, change))
  if (!reply.ok) return say(BOOK_NOT_SHELVED)
  libraryStore.getState().setBookShelves(path, reply.shelfIds)
  if (land !== undefined) landBook(path, land)
}

/** The name box's Save. 'name-taken' stays in the box; every other answer closes it. */
export async function saveNameBox(box: NameBox, name: string): Promise<'done' | 'name-taken'> {
  const library = libraryStore.getState()
  if (box.kind === 'rename') {
    const reply = await ask(window.bookReader.shelvesRename(box.shelf.id, name))
    if (!reply.ok && reply.reason === 'name-taken') return 'name-taken'
    if (reply.ok) library.setShelves(reply.shelves)
    else say(shelfNotChangedMessage(box.shelf.name))
    closeNameBox()
    return 'done'
  }
  const { path } = box
  const reply = await ask(
    path === undefined ? window.bookReader.shelvesCreate(name) : window.bookReader.shelvesCreate(name, path)
  )
  if (!reply.ok && reply.reason === 'name-taken') return 'name-taken'
  if (reply.ok) {
    library.setShelves(reply.shelves)
    if (path !== undefined && reply.shelfIds !== undefined) library.setBookShelves(path, reply.shelfIds)
  }
  closeNameBox()
  if (!reply.ok) {
    say(reply.reason === 'limit' ? SHELF_LIMIT_HINT : path === undefined ? shelfNotChangedMessage(name) : BOOK_NOT_SHELVED)
  } else if (path !== undefined) {
    // The shelf is there, but the book's own file couldn't be saved.
    if (reply.shelfIds === undefined) say(BOOK_NOT_SHELVED)
    else if (box.focusBook === true) landBook(path, `shelf ${reply.id}`)
  }
  return 'done'
}

/** Deletes at once; the toast offers Undo as long as a removed folder's does. */
export async function deleteShelf(shelf: Shelf): Promise<void> {
  const reply = await ask<ShelvesReply>(window.bookReader.shelvesDelete(shelf.id))
  if (!reply.ok) return say(shelfNotChangedMessage(shelf.name))
  libraryStore.getState().setShelves(reply.shelves)
  // The pressed button went with its shelf: the keyboard goes on from the heading.
  window.setTimeout(() => {
    if (document.activeElement === document.body) {
      document.getElementById(LIBRARY_HEADING_ID)?.focus({ preventScroll: true })
    }
  }, 0)
  const notices = noticesStore.getState()
  let id = 0
  id = notices.push('info', deletedShelfMessage(shelf.name), {
    timeoutMs: FOLDER_UNDO_TIMEOUT_MS,
    action: {
      label: 'Undo',
      run: () => {
        if (!noticesStore.getState().notices.some((notice) => notice.id === id)) return
        noticesStore.getState().dismiss(id)
        void restoreShelf(shelf)
      }
    }
  })
}

async function restoreShelf(shelf: Shelf): Promise<void> {
  const reply = await ask<ShelvesReply>(window.bookReader.shelvesRestore(shelf.id))
  if (!reply.ok) return say(notRestoredMessage(shelf.name, reply.reason))
  libraryStore.getState().setShelves(reply.shelves)
  // A scan made since the delete left the shelf's id out of its books: read them again.
  await refreshLibrary()
}
