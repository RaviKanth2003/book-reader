// The app's library (F-011): its store, the wiring to the open book and the modal flag, the scan
// actions and the cover queue. Components read the store with useLibrary.
//
//   open book changes ─► shown = false        no book ─► shown = true
//   shown && book     ─► modalOpen('library') (keys and wheel leave the page alone)
//   new scan / hidden ─► the running cover is cancelled; the next queue waits for it to settle
//   × on a folder ─► removed ─► toast "Removed "<name>" from the library. …" [Undo], 8 s (ADV-04)
//        Undo ─► main puts the same folder back in its place ─► toast closed
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { LibraryCoverState } from '../../../../shared/e2e'
import type { LibraryScan } from '../../../../shared/ipc'
import { warn } from '../../app-log'
import { isSameBookPath, isSharePath } from '../../lib/book-file'
import { cardTitle } from '../../lib/book-title'
import { openPages, openPartner, type OpenPages } from '../../lib/open-pages'
import { chapterAt, chapterList } from '../../lib/scrubber'
import { missingOpenBookMessage, removedFolderMessage } from '../../lib/folder-messages'
import { readCoverTitle, renderBookPages, renderCover } from '../../pdf'
import { createLibraryStore, type CoverState, type LibraryState, type LibraryStore } from '../../stores/library-store'
import { openBookStore } from '../../stores/open-book-store'
import { noticesStore } from '../../stores/notices-store'
import { modalStore } from '../zoom'
import { bookOpener } from '../open-book'
import { createCoverQueue, type CoverQueue } from './cover-queue'
import { addMadeCover } from './made-covers'
import {
  failOpenPages,
  releaseOpenPages,
  openPagesKey,
  setOpenChapter,
  setOpenPictures,
  takeOpenPages,
  waitWhileHeld
} from './open-pages-store'

export const libraryStore: LibraryStore = createLibraryStore()

/** Reads the app's library store in a component. */
export function useLibrary<T>(selector: (state: LibraryState) => T): T {
  return useStore(libraryStore, selector)
}

/** The box covers are fitted into (CSS pixels): twice the card's 140 × 200 cover box, roughly. */
const COVER_BOX = { maxWidth: 320, maxHeight: 480 }
const MODAL_OWNER = 'library'

/** A card's `data-cover` value. */
export function coverAttribute(state: CoverState | undefined): LibraryCoverState {
  if (state === undefined || state === 'loading') return 'loading'
  if (state === 'shown' || state === 'plain') return state
  return state.error
}

/** The toolbar's Library button: focus returns here when the library closes over a book. */
export const libraryButtonRef: { current: HTMLButtonElement | null } = { current: null }

// ---- covers made this scan ----------------------------------------------------------------

/**
 * Covers the queue just made, by book path, until their card takes them: the card shows them
 * without asking main again (and still can when `covers\` can't be written).
 */
export const madeCoversStore = createStore<{ made: Record<string, Uint8Array> }>()(() => ({ made: {} }))

/** A fresh cover's bytes, if the queue made one for `path` this scan. */
export function madeCover(path: string): Uint8Array | null {
  return madeCoversStore.getState().made[path] ?? null
}

/** The card shows its fresh cover: the bytes are dropped from the store. */
export function dropMadeCover(path: string): void {
  if (madeCoversStore.getState().made[path] === undefined) return
  const rest = { ...madeCoversStore.getState().made }
  delete rest[path]
  madeCoversStore.setState({ made: rest })
}

// ---- the cover queue ----------------------------------------------------------------------

/** F-027: paths asked for as title-only items (their cover is cached); everything else is a cover item. */
const titleOnly = new Set<string>()

/** F-062: paths whose cover the book record asked for: never turned back into a title item. */
const wanted = new Set<string>()

/** Covers saved by the running cover item, until the item ends. */
const savedCovers = new Map<string, Uint8Array>()

let queue: CoverQueue | null = null
let previousQueue: CoverQueue | null = null

function currentQueue(): CoverQueue {
  if (queue !== null) return queue
  // The new queue starts nothing until the cancelled one has settled, so its document is destroyed
  // before the next one loads (one cover document at a time, AC-2).
  queue = createCoverQueue({
    read: (path) => window.bookReader.libraryRead(path),
    render: (bytes, signal) => renderCover(bytes, { ...COVER_BOX, signal }),
    readTitle: (bytes, signal) => readCoverTitle(bytes, signal),
    saveTitle: (path, title) => window.bookReader.saveBookTitle(path, title),
    setTitle: (path, title) => libraryStore.getState().setTitle(path, title),
    needs: (path) => (titleOnly.has(path) ? 'title' : 'cover'),
    titleFailureShows: () => true,
    save: async (path, bytes) => {
      await window.bookReader.librarySaveCover(path, bytes)
      // F-027: the card gets the fresh cover only when the item is done (after its title is set), so a
      // card that reads 'shown' already has its title.
      savedCovers.set(path, bytes)
    },
    // 'shown' is set by the card once its image has loaded; failures go straight to the store.
    setState: (path, state) => {
      const bytes = savedCovers.get(path)
      savedCovers.delete(path)
      if (state === 'shown') {
        if (bytes !== undefined) madeCoversStore.setState((current) => ({ made: addMadeCover(current.made, path, bytes) }))
      } else libraryStore.getState().setCover(path, state)
    },
    warn
  }, previousQueue?.idle())
  return queue
}

/** Cancels the running cover and drops the waiting ones (a new scan, or the library hidden). */
function dropQueue(): void {
  if (queue === null) return
  queue.cancel()
  titleOnly.clear()
  wanted.clear()
  savedCovers.clear()
  previousQueue = queue
  queue = null
}

/** A card with no cover, in or next to the view, asks for one (only while the library is shown). */
export function enqueueCover(path: string): void {
  if (!libraryStore.getState().shown) return
  currentQueue().enqueue(path)
}

/**
 * F-027: a card whose cover is cached and shown but whose title is unread asks for the title alone
 * (same queue, so still one document at a time). Once per path, like a cover.
 */
export function enqueueTitle(path: string): void {
  if (!libraryStore.getState().shown || wanted.has(path)) return
  const q = currentQueue()
  titleOnly.add(path)
  q.enqueue(path)
}

/** F-062: the book record's cover, ahead of everything waiting (the render gives the title too). */
export function requestCover(path: string): void {
  if (!libraryStore.getState().shown) return
  titleOnly.delete(path)
  wanted.add(path)
  currentQueue().request(path)
}

// ---- the open book's pages (F-070) ---------------------------------------------------------

/** The box each page is fitted into: twice the drawn sheet; a wide page lies across both. */
const PAGE_BOX = { maxWidth: 352, maxHeight: 496 }
const WIDE_BOX = { maxWidth: 706, maxHeight: 496 }

/**
 * The open book asks for the pictures of its two pages and its chapter. Kept in memory for one
 * book and page; a key that failed stays on F-069's sheets for the session.
 */
export function showOpenPages(path: string, page: number, direction: 'ltr' | 'rtl'): void {
  if (!libraryStore.getState().shown) return
  const key = openPagesKey(path, page)
  if (!takeOpenPages(key, direction)) return
  const q = currentQueue()
  // The file name and the error's name only: never the title, the chapter or page text (D10).
  const fail = (reason: string): void => {
    warn(`[library] the open pages of ${path.split(/[\\/]/).pop() ?? ''} couldn't be made: ${reason}`)
    failOpenPages(key)
  }
  q.setOpenJob({
    key,
    run: async (signal) => {
      await waitWhileHeld(signal)
      if (signal.aborted) return
      const result = await window.bookReader.libraryRead(path)
      if (signal.aborted) return
      // Nobody looked at the file: no failure, so the pictures are asked for again after it was opened.
      if (!result.ok && result.notOpened) return releaseOpenPages(key)
      if (!result.ok) return fail(result.reason)
      let layout: OpenPages = { kind: 'sides', first: null, second: null }
      const pictures = await renderBookPages(result.bytes, {
        signal,
        onOutline: (entries, pageCount) => {
          if (signal.aborted) return
          setOpenChapter(key, chapterAt(chapterList(entries, pageCount), page)?.title ?? null)
        },
        choose: async (pageCount, sizeOf) => {
          const sizes = new Map([[page, await sizeOf(page)]])
          const partner = openPartner(page, pageCount, false)
          if (partner !== null) sizes.set(partner, await sizeOf(partner))
          layout = openPages(page, pageCount, sizes, false)
          if (layout.kind === 'wide') return [{ page, ...WIDE_BOX }]
          return [layout.first, layout.second].flatMap((n) => (n === null ? [] : [{ page: n, ...PAGE_BOX }]))
        }
      })
      if (signal.aborted) return
      setOpenPictures(key, layout, pictures)
    },
    timedOut: () => fail('timed out'),
    failed: (error) => fail(error instanceof Error ? error.name : 'unknown')
  })
}

/** The open book is gone: its job is cancelled; finished pictures stay. */
export function closeOpenPages(): void {
  queue?.setOpenJob(null)
}

// ---- scans and folders --------------------------------------------------------------------

let scanSequence = 0

/**
 * Runs `request` (a scan, or a folder change that returns one); only the newest result is kept.
 * True when the request itself succeeded.
 */
async function runScan(request: () => Promise<LibraryScan | null>): Promise<boolean> {
  scanSequence += 1
  const sequence = scanSequence
  const library = libraryStore.getState()
  library.setScanning(true)
  try {
    const scan = await request()
    if (scan !== null && sequence === scanSequence) libraryStore.getState().setScan(scan)
    return true
  } catch (error) {
    warn(`[library] the library couldn't be scanned: ${error instanceof Error ? error.name : 'unknown'}`)
    return false
  } finally {
    if (sequence === scanSequence) libraryStore.getState().setScanning(false)
  }
}

export const refreshLibrary = async (): Promise<void> => {
  await runScan(() => window.bookReader.libraryScan())
}
export const addLibraryFolder = async (): Promise<void> => {
  await runScan(() => window.bookReader.libraryAddFolder())
}

/** ADV-04: how long the "Removed … from the library." toast and its Undo stay. */
export const FOLDER_UNDO_TIMEOUT_MS = 8000

/**
 * The × on a folder pill (ADV-04): no question first; the toast says the files are safe and offers
 * Undo for 8 s (paused while hovered or focused). Undo asks main to put the same folder back.
 */
export async function removeLibraryFolder(path: string): Promise<void> {
  if (!(await runScan(() => window.bookReader.libraryRemoveFolder(path)))) return
  const notices = noticesStore.getState()
  let id = 0
  id = notices.push('info', removedFolderMessage(path), {
    timeoutMs: FOLDER_UNDO_TIMEOUT_MS,
    action: {
      label: 'Undo',
      run: () => {
        // Gone (timed out or dismissed): nothing to undo any more.
        if (!noticesStore.getState().notices.some((notice) => notice.id === id)) return
        noticesStore.getState().dismiss(id)
        void runScan(() => window.bookReader.libraryRestoreFolder(path))
      }
    }
  })
}

/**
 * A card: main allows the path for F-001's open flow, which then runs as usual (its messages for
 * a file that can't be opened). Opened, or already the open book: the library closes; the open
 * book while it shows Missing: a toast, the library stays.
 */
export async function openFromLibrary(path: string): Promise<void> {
  const allowed = await window.bookReader.libraryOpen(path).catch(() => false)
  if (!allowed) {
    // An old scan's path: scan again so the cards match the folders.
    void refreshLibrary()
    return
  }
  // The open book's file is gone (moved): opening it again would change nothing, so say so and stay.
  const openPath = openBookStore.getState().book?.path ?? null
  if (openPath !== null && isSameBookPath(path, openPath)) {
    const entry = libraryStore.getState().recent.find((recent) => isSameBookPath(recent.path, path))
    if (entry !== undefined && !entry.exists) {
      noticesStore.getState().push('info', missingOpenBookMessage(cardTitle(entry.title, entry.fileName)))
      return
    }
  }
  const outcome = await bookOpener.open(path)
  // A newly opened book has hidden the library already (startLibrary). Hiding again here would close one
  // the reader has since reopened: 'opened' comes only after the previous document is destroyed.
  if (outcome === 'unchanged') libraryStore.getState().hide()
  // A share book is first looked at when it is opened: draw again, so a gone one shows Missing.
  if (outcome === 'failed' && isSharePath(path) && libraryStore.getState().shown) void refreshLibrary()
}

/** F-012: "Remove from recent": main drops the entry (files untouched), the list is replaced at once. */
export async function removeFromRecent(path: string): Promise<void> {
  try {
    libraryStore.getState().setRecent(await window.bookReader.removeRecent(path))
  } catch (error) {
    warn(`[library] couldn't remove a book from Recent: ${error instanceof Error ? error.name : 'unknown'}`)
  }
}

/** The toolbar button and Ctrl+L: toggles the library over a book; with no book it stays. */
export function toggleLibrary(): void {
  if (openBookStore.getState().book === null) return
  const library = libraryStore.getState()
  if (library.shown) library.hide()
  else library.show()
}

/**
 * Called once from main.tsx, before F-026's reopen (so a reopened book hides the library): keeps
 * `shown` in step with the open book, the modal flag in step with both, scans when the library
 * is shown, and cancels cover work when it is hidden or a new scan arrives.
 */
export function startLibrary(): void {
  let bookPath = openBookStore.getState().book?.path ?? null
  openBookStore.subscribe((state) => {
    const path = state.book?.path ?? null
    if (path === bookPath) return
    bookPath = path
    if (path === null) libraryStore.getState().show()
    else libraryStore.getState().hide()
  })

  const syncModal = (): void => {
    const over = libraryStore.getState().shown && openBookStore.getState().book !== null
    modalStore.getState().setModalOpen(over, MODAL_OWNER)
  }
  openBookStore.subscribe(syncModal)

  libraryStore.subscribe((state, previous) => {
    if (state.scan !== previous.scan) {
      dropQueue()
      madeCoversStore.setState({ made: {} })
    }
    if (state.shown !== previous.shown) {
      syncModal()
      if (state.shown) void refreshLibrary()
      else dropQueue()
    }
  })

  syncModal()
  // The first scan: the library is the screen whenever no book is open.
  void refreshLibrary()
}
