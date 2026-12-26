// App-wide events (F-001): main's messages, the Ctrl+O shortcut and the window title.
//
// main.tsx calls startAppEvents once, at module level, outside React: StrictMode runs effects
// twice, and a second subscription would show every storage notice twice. Nothing unsubscribes:
// the page keeps listening for as long as it lives (a reload starts a new page).
import type { StoreApi } from 'zustand/vanilla'
import type { BookReaderApi } from '../../shared/ipc'
import { focusKindOf } from './features/navigation/use-navigation-input'
import type { BookOpener } from './features/open-book/book-opener'
import { windowTitle } from './lib/book-file'
import { displayTitle } from './lib/book-title'
import { decideBookmarkKey, isContentsKey, isFullscreenKey, isMarginNotesKey, isPanelKey, isSearchKey, isSettingsKey, searchStepKey } from './lib/input-map'
import { keyToAction } from './lib/navigation'
import { pageEnterStep } from './lib/search-dock'
import { isLibraryKey } from './lib/library-keys'
import type { LibraryState } from './stores/library-store'
import type { ModalStore } from './stores/modal-store'
import type { NoticesStore } from './stores/notices-store'
import type { OpenBookStore } from './stores/open-book-store'

export interface AppEventsDeps {
  api: Pick<BookReaderApi, 'onStorageNotice' | 'onOpenPath' | 'onAppNotice'>
  opener: Pick<BookOpener, 'open' | 'openWithDialog'>
  books: OpenBookStore
  notices: NoticesStore
  target: Pick<Window, 'addEventListener'>
  doc: { title: string }
  /** F-022: opens the settings panel. F-064: on the Margin screen, the same key leaves it. */
  openSettings(): void
  /** F-064: the Margin Settings screen, which Escape leaves. */
  settingsScreen?: { shown(): boolean; questionOpen(): boolean; leave(): void }
  /** F-022: while `modalOpen`, Ctrl+O does nothing. F-011: the library's own flag doesn't count. */
  modal: ModalStore
  /** F-011: Ctrl+L toggles the library over a book; Escape closes it. */
  library: StoreApi<Pick<LibraryState, 'shown' | 'show' | 'hide'>>
  /** F-010: toggles the highlights panel (Ctrl+Shift+H); it does nothing with no book open. */
  togglePanel?(): void
  /** F-013: toggles the contents panel (Ctrl+Shift+C); same guards as the highlights key. */
  toggleContents?(): void
  /** F-039: B and Ctrl+Shift+B (lib/input-map decideBookmarkKey). */
  bookmarks?: { loading(): boolean; toggle(): void; togglePanel(): void }
  /** F-065: M turns Margin notes on or off, in the look that has them. */
  marginNotes?: { available(): boolean; toggle(): void }
  /** F-014: Ctrl+F opens the search box (same guards as the panel keys); F3 / Shift+F3 step while it is open. */
  search?: { open(): void; isOpen(): boolean; step(dir: 1 | -1): void; panelShown?(): boolean }
  /** F-051: `focus()` answers true when the Margin Notebook's filter box took Ctrl+F. */
  notebookFilter?: { focus(): boolean }
  /** F-041: F11 toggles; Escape, as its last step, leaves. */
  fullscreen?: { toggle(): void; leave(): void; isOn(): boolean; linkQuestionOpen(): boolean }
}

/** A control that has its own use for Enter. */
const isOnControl = (target: EventTarget | null): boolean =>
  typeof Element !== 'undefined' &&
  target instanceof Element &&
  target.closest('button, a, input, textarea, select, dialog, [contenteditable], [role="slider"], [role^="menu"]') !== null

/** The api objects already started: a second call with the same one does nothing. */
const started = new WeakSet<object>()

/**
 * Subscribes to storage and app notices (→ a storage toast) and second-launch paths (→ open), listens for
 * Ctrl+O (→ the file dialog), prevents Ctrl + wheel (F-006), and keeps `doc.title` on the open
 * book's name.
 *
 * Ctrl+O comes from keyToAction (F-004's Input map), whose 'open' doesn't depend on the reading
 * direction. This listener has no focus filter, so Ctrl+O also works inside the go-to-page input;
 * the navigation listener (F-004) ignores 'open', so one press opens one dialog.
 */
export function startAppEvents(deps: AppEventsDeps): void {
  const { api, opener, books, notices, target, doc, openSettings, modal, library, togglePanel, toggleContents, bookmarks, search, fullscreen } = deps
  const { settingsScreen, marginNotes, notebookFilter } = deps
  if (started.has(api)) return
  started.add(api)

  api.onStorageNotice((notice) => {
    notices.getState().push('storage', notice.message)
  })
  // F-023: main's own messages (e.g. "the window was reloaded") use the storage toast's tone.
  api.onAppNotice((notice) => {
    notices.getState().push('storage', notice.message)
  })
  api.onOpenPath((path) => {
    void opener.open(path)
  })

  if (settingsScreen !== undefined) {
    // F-064: Escape leaves the Settings screen. Capture, so that nothing hidden under the screen
    // spends the press first. With a question open, the question takes it.
    target.addEventListener(
      'keydown',
      (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        if (!settingsScreen.shown() || settingsScreen.questionOpen()) return
        event.preventDefault()
        event.stopImmediatePropagation()
        settingsScreen.leave()
      },
      true
    )
  }

  target.addEventListener('keydown', (event: KeyboardEvent) => {
    // F-022: Ctrl+, opens the settings panel from any focus and in any state.
    if (isSettingsKey(event)) {
      event.preventDefault()
      openSettings()
      return
    }
    // F-011: Ctrl+L from any focus toggles the library over a book (with no book it is the
    // screen already); Escape closes it unless another handler (go-to-page) used the press.
    // Neither acts while a dialog other than the library holds `modalOpen` (Settings).
    if (isLibraryKey(event)) {
      event.preventDefault()
      if (books.getState().book === null || modal.getState().isModalOpenExcept('library')) return
      if (library.getState().shown) library.getState().hide()
      else library.getState().show()
      return
    }
    // F-010: Ctrl+Shift+H from any focus (the go-to input gets no "H") toggles the highlights
    // panel; nothing with no book, or while a dialog other than the library holds `modalOpen`.
    if (isPanelKey(event)) {
      event.preventDefault()
      if (books.getState().book === null || modal.getState().isModalOpenExcept('library')) return
      if (library.getState().shown) return // the library covers the book: no panel beside it
      togglePanel?.()
      return
    }
    if (isContentsKey(event)) {
      event.preventDefault()
      if (books.getState().book === null || modal.getState().isModalOpenExcept('library')) return
      if (library.getState().shown) return // F-011 AC-3: nothing opens while the library covers the book
      toggleContents?.()
      return
    }
    // F-039: B and Ctrl+Shift+B. A key that does nothing is left alone, so inputs still get "b".
    if (bookmarks !== undefined && (event.key === 'b' || event.key === 'B')) {
      const decision = decideBookmarkKey(event, {
        hasBook: books.getState().book !== null,
        loading: bookmarks.loading(),
        modalOpen: modal.getState().isModalOpenExcept('library'),
        libraryShown: library.getState().shown,
        focus: focusKindOf(event.target)
      })
      if (decision !== null && decision.kind !== 'none') {
        event.preventDefault()
        if (decision.kind === 'toggle') bookmarks.toggle()
        else bookmarks.togglePanel()
        return
      }
    }
    // F-065: M. `modalOpen` also covers the Library, Settings, the View menu and the link question.
    if (marginNotes?.available() === true && isMarginNotesKey(event, focusKindOf(event.target))) {
      const { book, document } = books.getState()
      if (book === null || document === null || modal.getState().modalOpen) return
      event.preventDefault()
      marginNotes.toggle()
      return
    }
    // F-014: Ctrl+F from any focus (also inside a text input) opens the search box; nothing with
    // no book, a dialog other than the library, or the library shown over the book.
    if (isSearchKey(event)) {
      event.preventDefault()
      if (modal.getState().isModalOpenExcept('library')) return
      // F-051: on the Notebook the key goes to its filter box, with or without a book.
      if (notebookFilter?.focus() === true) return
      if (books.getState().book === null || library.getState().shown) return
      search?.open()
      return
    }
    // F-014: F3 and Shift+F3 step through the matches from any focus while the box is open.
    const searchDir = searchStepKey(event)
    if (searchDir !== null && search?.isOpen() === true) {
      event.preventDefault()
      if (books.getState().book === null || modal.getState().isModalOpenExcept('library')) return
      if (library.getState().shown) return // the library covers the book: F3 does nothing (v0.3)
      search.step(searchDir)
      return
    }
    // F-063: with the Margin Search panel open, Enter and Shift+Enter step from the page too.
    if (event.key === 'Enter' && !event.defaultPrevented && search?.panelShown?.() === true) {
      const dir = pageEnterStep(event, isOnControl(event.target))
      if (dir === null || books.getState().book === null || modal.getState().isModalOpenExcept('library')) return
      if (library.getState().shown) return
      event.preventDefault()
      search.step(dir)
      return
    }
    if (event.key === 'Escape') {
      if (
        event.defaultPrevented ||
        books.getState().book === null ||
        !library.getState().shown ||
        modal.getState().isModalOpenExcept('library')
      ) {
        return
      }
      event.preventDefault()
      library.getState().hide()
      return
    }
    if (keyToAction(event, 'ltr') !== 'open') return
    // A dialog or panel is open: Ctrl+O does nothing (F-022). The library isn't a dialog: Ctrl+O
    // works over it (F-011).
    if (modal.getState().isModalOpenExcept('library')) return
    event.preventDefault()
    void opener.openWithDialog()
  })

  if (fullscreen !== undefined) {
    // F-041: F11 from any focus, with or without a book. Capture: panels and the note editor stop
    // their keys from reaching the window.
    target.addEventListener(
      'keydown',
      (event: KeyboardEvent) => {
        if (!isFullscreenKey(event)) return
        event.preventDefault()
        if (!event.repeat && !fullscreen.linkQuestionOpen()) fullscreen.toggle()
      },
      true
    )
    // F-041: Escape's last step. A dialog is read now (it closes right after this event); whether
    // anything else used the press is known only once every other listener has run.
    target.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !fullscreen.isOn() || modal.getState().isModalOpenExcept('library')) return
      setTimeout(() => {
        if (!event.defaultPrevented) fullscreen.leave()
      }, 0)
    })
  }

  // F-006: Ctrl + wheel (and touchpad pinch, which Chromium sends as Ctrl + wheel) never reaches
  // Chromium's own zoom, in every state: no book, loading, or a dialog open. The navigation
  // input (only there while a book is shown) turns it into the app's zoom.
  target.addEventListener(
    'wheel',
    (event: WheelEvent) => {
      if (event.ctrlKey) event.preventDefault()
    },
    { passive: false }
  )

  // Electron's window title follows document.title.
  const updateTitle = (): void => {
    const { book, metaTitle } = books.getState()
    doc.title = windowTitle(book === null ? null : displayTitle(metaTitle, book.fileName))
  }
  updateTitle()
  books.subscribe(updateTitle)
}
