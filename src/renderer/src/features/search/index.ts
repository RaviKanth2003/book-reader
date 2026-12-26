// The app's search (F-014): the store, the debounced background pass, stepping with the jump to
// the match's page, and the counters the test hook reads. Nothing here is saved, and nothing logs
// the query or page text (D10).
//
// F-020: a page whose text is '' (F-024 kind 'scanned') is searched through its OCR words:
//   getPageText ─► text ─────────────────────────────────────► searched
//                └► ''  ─► ocr 'off'?        ─► skipped 'off'
//                         readOcrPage(page)  ─► none ─► skipped 'unread'
//                                            └► words ─► ocrSearchItems ─► normalizeText ─► searched
// readOcrPage reads memory or the cache only: it never fills F-019's memory or starts the worker.
//
// F-049: `listOpen` (search store) is what the reader chose, the panel store's 'search' is what
// shows. startSearch keeps the two in step with the box:
//   box opens and listOpen ──► panel 'search'        box closes ──► 'search' panel closes
import { createRef } from 'react'
import { useStore } from 'zustand'
import type { StoreApi } from 'zustand/vanilla'
import { rowLabel } from '../../lib/highlight-order'
import { endsSearch, opensSearchPanel } from '../../lib/search-dock'
import { ocrSearchItems } from '../../lib/ocr-layout'
import { runSearch, type PageSkip, type PageText } from '../../lib/search-runner'
import { normalizeQuery, normalizeText } from '../../lib/search-text'
import { openBookStore } from '../../stores/open-book-store'
import type { PanelState } from '../../stores/panel-store'
import { createSearchStore, type SearchActions, type SearchState } from '../../stores/search-store'
import { ocrSettingOf } from '../../stores/settings-store'
import { jumpToPage } from '../navigation/jump-app'
import { readOcrPage } from '../ocr'
import { settingsStore } from '../themes'

export const searchStore = createSearchStore()

export function useSearch<T>(selector: (state: SearchState & SearchActions) => T): T {
  return useStore(searchStore, selector)
}

/** The toolbar's Search button: the box gives it the focus back when it closes by button. */
export const searchButtonRef = createRef<HTMLButtonElement>()

/** The pass starts this long after the last keystroke. */
const DEBOUNCE_MS = 300

let timer: number | undefined
let controller: AbortController | null = null
let requests = 0

/** `getPageText` calls made by searches so far (test hook: AC-4's cancel check). */
export function pageTextRequests(): number {
  return requests
}

function stopRunning(): void {
  if (timer !== undefined) window.clearTimeout(timer)
  timer = undefined
  controller?.abort()
  controller = null
}

/** The query changed: stops any search, clears the results and, 300 ms later, starts a new one. */
export function setSearchQuery(query: string): void {
  stopRunning()
  const needle = normalizeQuery(query)
  const { document: doc, book } = openBookStore.getState()
  const runnable = needle !== null && doc !== null && book !== null
  searchStore.getState().setQuery(query, runnable)
  if (!runnable) return
  const startPage = book.currentPage
  timer = window.setTimeout(() => {
    timer = undefined
    const own = new AbortController()
    controller = own
    void runSearch(needle, {
      pageCount: doc.pageCount,
      signal: own.signal,
      getText: async (page): Promise<PageText | PageSkip> => {
        requests += 1
        const read = await doc.getPageText(page)
        if (read.text !== '') return read
        if (ocrSettingOf(settingsStore.getState().settings) === 'off') return { skipped: 'off' }
        const ocr = await readOcrPage(page)
        if (ocr === null) return { skipped: 'unread' }
        return normalizeText(ocrSearchItems(ocr))
      },
      yieldNow: () => new Promise<void>((resolve) => window.setTimeout(resolve, 0)),
      onProgress: (update) => searchStore.getState().applyProgress(update, startPage)
    }).then((result) => {
      if (controller === own) controller = null
      if (!own.signal.aborted) searchStore.getState().finish(result, startPage)
    })
  }, DEBOUNCE_MS)
}

/** Ctrl+F and the toolbar button: opens the box, or asks the open box for the focus again. */
export function openSearch(): void {
  if (openBookStore.getState().book === null) return
  searchStore.getState().openBox()
}

/** Escape, the close button and the toolbar button when open: aborts the search and clears the marks. */
export function closeSearch(): void {
  stopRunning()
  searchStore.getState().closeBox()
}

export function toggleSearch(): void {
  if (searchStore.getState().open) closeSearch()
  else openSearch()
}

/** Enter, F3 and the buttons. */
export function stepSearch(dir: 1 | -1): void {
  searchStore.getState().step(dir)
}

// ---- F-049: the result list ------------------------------------------------------------

/** The app's panel store, handed in by startSearch (highlights-panel imports this module). */
let panels: StoreApi<PanelState> | null = null

/** The box's list button: shows the list, or hides it and remembers that. */
export function toggleResultsList(): void {
  if (panels === null) return
  const open = panels.getState().sidePanel === 'search'
  searchStore.getState().setListOpen(!open)
  panels.getState().setSidePanel(open ? 'none' : 'search')
}

/** The panel's own close button. */
export function closeResultsList(): void {
  searchStore.getState().setListOpen(false)
  panels?.getState().setSidePanel('none')
}

/** The labels the open panel shows, for the test hook's rows. */
let listLabels: readonly string[] | null = null

export function publishListLabels(labels: readonly string[] | null): void {
  listLabels = labels
}

/** Test hook: one entry per match while the panel is open, [] while it is closed. */
export function searchRowsSnapshot(): Array<{
  page: number
  pageText: string
  before: string
  match: string
  after: string
  current: boolean
}> {
  if (panels?.getState().sidePanel !== 'search') return []
  const { matches, current } = searchStore.getState()
  return matches.map(({ page, snippet }, index) => ({
    page,
    pageText: rowLabel(page, listLabels),
    ...snippet,
    current: index === current
  }))
}

/** Whether F-063's Search panel is the open one (Enter from the page steps only then). */
export function searchPanelShown(): boolean {
  return searchStore.getState().open && panels?.getState().sidePanel === 'search'
}

/** The pages of the shown spread, read from the page boxes the book view draws. */
function shownPages(): number[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-testid="spread-page"]')).map((el) =>
    Number(el.dataset.page)
  )
}

/**
 * Called once from main.tsx: another book (or none) resets the search, and every move the reader
 * asked for shows the current match's page (a match on the shown spread changes nothing).
 * F-049: the result list opens and closes with the box.
 * F-063: the panel is the search, so leaving it ends the search.
 */
export function startSearch(panel: StoreApi<PanelState>): void {
  panels = panel
  let wasOpen = searchStore.getState().open
  searchStore.subscribe((state) => {
    if (state.open === wasOpen) return
    wasOpen = state.open
    if (state.open) {
      if (opensSearchPanel(true, state.listOpen)) panel.getState().setSidePanel('search')
    } else if (panel.getState().sidePanel === 'search') {
      panel.getState().setSidePanel('none')
    }
  })
  panel.subscribe((state, before) => {
    if (endsSearch(true, before.sidePanel, state.sidePanel, searchStore.getState().open)) closeSearch()
  })
  let document: unknown = openBookStore.getState().document
  openBookStore.subscribe((state) => {
    if (state.document === document) return
    document = state.document
    stopRunning()
    searchStore.getState().reset()
  })
  let seen = searchStore.getState().jumpSeq
  searchStore.subscribe((state) => {
    if (state.jumpSeq === seen) return
    seen = state.jumpSeq
    const match = state.matches[state.current]
    if (match === undefined) return
    if (shownPages().includes(match.page)) return
    const { book } = openBookStore.getState()
    if (book !== null && match.page !== book.currentPage) jumpToPage(match.page, 'search')
  })
}

/** Test hook: the numbers the e2e tests read. `current` is 1-based, 0 when none. */
export function searchSnapshot(): {
  count: number
  current: number
  running: boolean
  scannedSkipped: number
  unreadSkipped: number
  offSkipped: number
  failedPages: number
  capped: boolean
} {
  const s = searchStore.getState()
  return {
    count: s.matches.length,
    current: s.current + 1,
    running: s.running,
    scannedSkipped: s.scannedSkipped,
    unreadSkipped: s.unreadSkipped,
    offSkipped: s.offSkipped,
    failedPages: s.failedPages,
    capped: s.capped
  }
}
