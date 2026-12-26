// F-070: what lies on the open book of the Margin Library: the pictures of its two pages and its
// chapter, for one book and page at a time, in memory only. index.ts fills it through the cover queue.
import { createStore } from 'zustand/vanilla'
import type { BookReaderTestHook } from '../../../../shared/e2e'
import type { OpenPages } from '../../lib/open-pages'

export interface OpenPagesState {
  /** Book path and saved page; null before the first one. */
  key: string | null
  direction: 'ltr' | 'rtl'
  state: 'none' | 'waiting' | 'ready' | 'failed'
  chapter: string | null
  /** Set with the pictures, when `state` is 'ready'. */
  layout: OpenPages | null
  /** Object URLs by page number. */
  urls: ReadonlyMap<number, string>
  /** Page pictures finished this session. */
  renders: number
}

export const openPagesStore = createStore<OpenPagesState>()(() => ({
  key: null,
  direction: 'ltr',
  state: 'none',
  chapter: null,
  layout: null,
  urls: new Map(),
  renders: 0
}))

export const openPagesKey = (path: string, page: number): string => `${page}|${path}`

/** Books and pages whose pictures couldn't be had: not tried again this session. */
const failedKeys = new Set<string>()

/** Makes `key` the current one, dropping another's pictures. True when its pictures are wanted. */
export function takeOpenPages(key: string, direction: 'ltr' | 'rtl'): boolean {
  const current = openPagesStore.getState()
  if (current.key === key) {
    openPagesStore.setState({ direction })
    return current.state === 'waiting'
  }
  for (const url of current.urls.values()) URL.revokeObjectURL(url)
  const failed = failedKeys.has(key)
  openPagesStore.setState({
    key,
    direction,
    state: failed ? 'failed' : 'waiting',
    chapter: null,
    layout: null,
    urls: new Map()
  })
  return !failed
}

export function setOpenChapter(key: string, chapter: string | null): void {
  if (openPagesStore.getState().key === key) openPagesStore.setState({ chapter })
}

export function setOpenPictures(key: string, layout: OpenPages, pictures: Array<{ page: number; blob: Blob }>): void {
  const current = openPagesStore.getState()
  if (current.key !== key) return
  openPagesStore.setState({
    state: 'ready',
    layout,
    urls: new Map(pictures.map(({ page, blob }) => [page, URL.createObjectURL(blob)])),
    renders: current.renders + pictures.length
  })
}

export function failOpenPages(key: string): void {
  failedKeys.add(key)
  if (openPagesStore.getState().key === key) openPagesStore.setState({ state: 'failed', chapter: null })
}

/** `key` gets no pictures now, but may be asked for again. */
export function releaseOpenPages(key: string): void {
  if (openPagesStore.getState().key === key) openPagesStore.setState({ key: null, state: 'none' })
}

// ---- test mode: holding the job -----------------------------------------------------------

let held = false
const released = new Set<() => void>()

/** Test mode only: a held job waits before it reads the book. */
export function holdOpenPages(hold: boolean): void {
  held = hold
  if (hold) return
  for (const release of released) release()
  released.clear()
}

/** Resolves at once unless the test holds the job; rejects AbortError when `signal` aborts. */
export function waitWhileHeld(signal: AbortSignal): Promise<void> {
  if (!held) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const release = (): void => {
      signal.removeEventListener('abort', abort)
      resolve()
    }
    const abort = (): void => {
      released.delete(release)
      reject(Object.assign(new Error('The page pictures were cancelled.'), { name: 'AbortError' }))
    }
    released.add(release)
    signal.addEventListener('abort', abort, { once: true })
  })
}

/** The test hook's `openBookPages`. */
export function openBookPagesSnapshot(): ReturnType<BookReaderTestHook['openBookPages']> {
  const { layout, direction, chapter, renders, state } = openPagesStore.getState()
  const pages =
    layout === null
      ? []
      : layout.kind === 'wide'
        ? [layout.page]
        : [layout.first, layout.second].filter((page) => page !== null)
  return { pages, direction, chapter, renders, state }
}
