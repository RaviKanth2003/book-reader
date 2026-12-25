// The app's contents panel (F-013): the outline loader's store (per book, newest wins), the
// collapsed entries, the jump wiring, the rows published for the test hook, and the test-only
// delay and failure of the next load.
import { createRef } from 'react'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import { warn } from '../../app-log'
import { failNextOutlineReadForTest } from '../../pdf'
import type { OutlineEntry, OutlineTarget, PdfDocument } from '../../pdf'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { shownThemeOf } from '../../stores/settings-store'
import { libraryStore } from '../library'
import { followLink } from '../links/follow-link'
import { jumpToPage } from '../navigation/jump-app'
import { settingsStore } from '../themes'

export interface ContentsState {
  /** The document the outline was asked for (null: nothing asked). */
  document: PdfDocument | null
  status: 'idle' | 'loading' | 'ok' | 'error'
  entries: OutlineEntry[]
  /** performance.now() when the current load was requested (the shimmer waits 300 ms from it). */
  since: number
  /** Collapsed entry ids of this book; kept while the panel is closed, cleared for another book. */
  collapsed: ReadonlySet<string>
}

const IDLE: ContentsState = { document: null, status: 'idle', entries: [], since: 0, collapsed: new Set() }

export const contentsStore: StoreApi<ContentsState> = createStore<ContentsState>()(() => IDLE)

export function useContents<T>(selector: (state: ContentsState) => T): T {
  return useStore(contentsStore, selector)
}

/** The toolbar's Contents button: Escape in the panel closes it and gives this the focus. */
export const contentsButtonRef = createRef<HTMLButtonElement>()

let nextDelayMs = 0
let latestLoad = 0

/** Test mode only: the NEXT outline load result waits this long first. */
export function setOutlineDelay(ms: number): void {
  nextDelayMs = Number.isFinite(ms) && ms > 0 ? ms : 0
}

/** Test mode only: the NEXT outline read rejects with an error named FormatError (pdf/ logs it like a real one). */
export function failNextOutline(): void {
  failNextOutlineReadForTest()
}

/**
 * Asks for the outline of `doc` unless it is loading or loaded; an earlier failure is tried again.
 * Another document drops the old result and the collapsed entries (newest wins).
 */
export function requestOutline(doc: PdfDocument): void {
  const current = contentsStore.getState()
  if (current.document === doc && (current.status === 'loading' || current.status === 'ok')) return
  const delay = nextDelayMs
  nextDelayMs = 0
  const load = ++latestLoad
  contentsStore.setState({
    document: doc,
    status: 'loading',
    entries: [],
    since: performance.now(),
    collapsed: current.document === doc ? current.collapsed : new Set()
  })
  const finish = (patch: Partial<ContentsState>): void => {
    if (load === latestLoad) contentsStore.setState(patch)
  }
  void (async () => {
    try {
      const entries = await doc.getOutline()
      if (delay > 0) await new Promise((resolve) => window.setTimeout(resolve, delay))
      finish({ status: 'ok', entries })
    } catch {
      finish({ status: 'error', entries: [] })
    }
  })()
}

/** Drops the loaded outline when another book (or none) is open. Called once from main.tsx. */
export function startContentsPanel(): void {
  openBookStore.subscribe((state) => {
    const { document } = contentsStore.getState()
    if (document !== null && document !== state.document) {
      latestLoad += 1
      contentsStore.setState(IDLE)
    }
  })
}

export function toggleCollapsed(id: string): void {
  const next = new Set(contentsStore.getState().collapsed)
  if (!next.delete(id)) next.add(id)
  contentsStore.setState({ collapsed: next })
}

/** A row click or Enter: a page entry sets the current page, a web entry asks first (F-025). */
export function jumpTo(target: OutlineTarget): void {
  if (target.kind === 'none') return
  if (target.kind === 'page' && libraryStore.getState().shown) libraryStore.getState().hide()
  followLink(target, 'contents', {
    currentPage: () => openBookStore.getState().book?.currentPage ?? null,
    jumpToPage,
    openExternal: (url) => window.bookReader.openExternal(url, shownThemeOf(settingsStore.getState())),
    toast: (message) => {
      noticesStore.getState().push('error', message)
    },
    warn
  })
}

// ---- the rows, for the test hook -------------------------------------------------------

export interface PublishedContentsRow {
  title: string
  level: number
  label: string
  current: boolean
  disabled: boolean
}

let published: readonly PublishedContentsRow[] = []

/** The open panel's visible rows; [] while it is closed or has none. */
export function publishedContentsRows(): PublishedContentsRow[] {
  return published.map((row) => ({ ...row }))
}

export function publishContentsRows(rows: readonly PublishedContentsRow[]): void {
  published = rows
}
