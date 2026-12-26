// F-057: dragging a book in the Margin Library, with pointer events (not HTML drag and drop, so
// Escape, Ctrl, the wheel and the look are ours, and the window's file drop never sees it).
//
//   press on a book ─► armed ─► more than 6 px ─► drag ─► let go ─► shelf-actions (main decides)
//        │ let go sooner: a plain click            └► Escape, blur, outside the window: nothing
//   The click that follows a drag is swallowed. A drop uses only the path the page already had.
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { type BookPlace, dropResult, type DropTarget, shelfKey } from '../../lib/shelf-rows'
import { setPendingOpen } from './book-record'
import { libraryStore } from './index'
import { changeBook, landedStore, openNameBox } from './shelf-actions'

/** What is being dragged, as the hanging copy draws it. */
export interface DragBook {
  path: string
  title: string
  pageCount?: number
}

export interface Drag {
  book: DragBook
  from: BookPlace
  /** The copy's width in px. */
  width: number
  ctrl: boolean
  /** The `data-drop` under the pointer: `new`, `shelf <id>` or `folder <path>`. */
  over: string | null
}

export const dragStore = createStore<{ drag: Drag | null }>()(() => ({ drag: null }))
export function useDrag<T>(selector: (drag: Drag | null) => T): T {
  return useStore(dragStore, (state) => selector(state.drag))
}

const START_PX = 6
const COPY_OFFSET = 8
/** The open book hangs as a lying book of about this width. */
const LYING_WIDTH = 240
const EDGE_PX = 48
const MAX_SCROLL_PX = 12

let point = { x: 0, y: 0 }
let copy: HTMLElement | null = null
/** The Library's scrolling element, while it is on screen. */
let root: HTMLElement | null = null
/** Ends the press or drag under way. */
let cancel: (() => void) | null = null

export function setDragRoot(element: HTMLElement | null): void {
  root = element
  if (element === null) cancel?.()
}

function placeCopy(): void {
  if (copy !== null) copy.style.transform = `translate(${point.x + COPY_OFFSET}px, ${point.y + COPY_OFFSET}px)`
}

/** Ref of the hanging copy: it follows the pointer without a render. */
export function setDragCopy(element: HTMLElement | null): void {
  copy = element
  placeCopy()
}

/** What letting go on `over` changes; {} for nothing. */
export function dropChange(drag: Drag, over: string): { on?: string; off?: string } {
  const to: DropTarget = over === 'new' ? 'new' : over.startsWith('folder ') ? 'folder' : (over as BookPlace)
  const change = dropResult(drag.from, to, drag.ctrl)
  const ids = libraryStore.getState().bookShelves[shelfKey(drag.book.path)] ?? []
  // On that shelf already: nothing changes, also not on the shelf it came from.
  return change.on !== undefined && ids.includes(change.on) ? {} : change
}

function update(changes: Partial<Drag>): void {
  const { drag } = dragStore.getState()
  if (drag === null) return
  const next = { ...drag, ...changes }
  if (next.over !== drag.over || next.ctrl !== drag.ctrl) dragStore.setState({ drag: next })
}

/** Finds the target under the pointer; it asks for the shelf, so lifted books never make it flicker. */
function retarget(): void {
  const found = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-drop]')
  update({ over: found?.dataset.drop ?? null })
}

/** The px to scroll this frame: faster nearer the edge, 0 outside the two zones. */
function edgeSpeed(box: DOMRect, y: number): number {
  const speed = (depth: number): number => Math.ceil((MAX_SCROLL_PX * Math.min(depth, EDGE_PX)) / EDGE_PX)
  if (y < box.top + EDGE_PX) return -speed(box.top + EDGE_PX - y)
  if (y > box.bottom - EDGE_PX) return speed(y - (box.bottom - EDGE_PX))
  return 0
}

function drop(): void {
  const { drag } = dragStore.getState()
  if (drag === null || drag.over === null) return
  const { path } = drag.book
  if (drag.over === 'new') return openNameBox({ kind: 'new', path, focusBook: true })
  const change = dropChange(drag, drag.over)
  if (change.on === undefined && change.off === undefined) return
  void changeBook(path, change, change.on === undefined ? 'folder' : `shelf ${change.on}`)
}

/** `pointerdown` on a book that can be dragged. */
export function armDrag(event: React.PointerEvent<HTMLElement>, book: DragBook, from: BookPlace): void {
  if (event.button !== 0 || !event.isPrimary || event.pointerType === 'touch') return
  cancel?.()
  const start = { x: event.clientX, y: event.clientY }
  const button = event.currentTarget
  const box = button.closest<HTMLElement>('[data-spine-box]') ?? button
  const listeners = new AbortController()
  const { signal } = listeners
  let frame = 0
  let dragging = false

  /** The press or drag is over; only the click swallowing goes on until the button is up. */
  const finish = (): void => {
    dragging = false
    cancelAnimationFrame(frame)
    box.removeAttribute('data-dragged')
    document.documentElement.removeAttribute('data-book-drag')
    dragStore.setState({ drag: null })
    listeners.abort()
    if (cancel === finish) cancel = null
  }
  cancel = finish

  const scroll = (): void => {
    frame = requestAnimationFrame(scroll)
    if (root === null) return
    const speed = edgeSpeed(root.getBoundingClientRect(), point.y)
    if (speed !== 0) root.scrollTop += speed
  }

  const begin = (ctrl: boolean): void => {
    dragging = true
    setPendingOpen(null)
    landedStore.setState({ key: null })
    box.setAttribute('data-dragged', '')
    document.documentElement.setAttribute('data-book-drag', '')
    const width = button.hasAttribute('data-open-book') ? LYING_WIDTH : box.offsetWidth
    dragStore.setState({ drag: { book, from, width, ctrl, over: null } })
    frame = requestAnimationFrame(scroll)

    const swallow = new AbortController()
    window.addEventListener(
      'click',
      (click) => {
        click.preventDefault()
        click.stopImmediatePropagation()
      },
      { capture: true, signal: swallow.signal }
    )
    // The click of this press comes right after `pointerup`, before any timer.
    const release = (): void => void window.setTimeout(() => swallow.abort(), 0)
    window.addEventListener('pointerup', release, { signal: swallow.signal })
    window.addEventListener('pointercancel', release, { signal: swallow.signal })
    window.addEventListener('pointerdown', () => swallow.abort(), { capture: true, signal: swallow.signal })

    // Capture, and stopped: the record, the Library and fullscreen don't use this Escape.
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Control') update({ ctrl: event.type === 'keydown' })
      if (event.key !== 'Escape' || event.type !== 'keydown') return
      event.preventDefault()
      event.stopImmediatePropagation()
      finish()
    }
    window.addEventListener('keydown', key, { capture: true, signal })
    window.addEventListener('keyup', key, { capture: true, signal })
    window.addEventListener('scroll', retarget, { capture: true, signal })
  }

  window.addEventListener(
    'pointermove',
    (move) => {
      if (!move.isPrimary) return
      point = { x: move.clientX, y: move.clientY }
      if ((move.buttons & 1) === 0) return finish()
      if (!dragging) {
        if (Math.hypot(point.x - start.x, point.y - start.y) <= START_PX) return
        begin(move.ctrlKey)
      }
      if (point.x < 0 || point.y < 0 || point.x >= window.innerWidth || point.y >= window.innerHeight) return finish()
      placeCopy()
      update({ ctrl: move.ctrlKey })
      retarget()
    },
    { signal }
  )
  window.addEventListener(
    'pointerup',
    (up) => {
      if (dragging) {
        point = { x: up.clientX, y: up.clientY }
        update({ ctrl: up.ctrlKey })
        retarget()
        drop()
      }
      finish()
    },
    { signal }
  )
  window.addEventListener('pointercancel', finish, { signal })
  window.addEventListener('blur', finish, { signal })
}
