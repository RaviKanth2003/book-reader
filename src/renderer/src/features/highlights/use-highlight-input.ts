// F-008: the window-wide input for highlights. The key decisions are in lib/highlight-keys.ts;
// this hook only listens and calls the store, the action and the deleter.
//
//   pointerdown on a shown page ─► pointerup:  moved < 4 px, no text selected, not on a link
//                                                 → highlightAt → select (a miss deselects)
//                                              otherwise → readSelection → setSelection (text)
//   selectionchange to nothing (a click, a zoom rebuilding the layer) → the text selection goes
//   keydown → decideHighlightKey → highlight / delete / clear-selection / deselect / color / note /
//             next / previous highlight (F-047)
import { useEffect } from 'react'
import { CLICK_SLOP_PX } from '../../lib/area-drag'
import { highlightAt } from '../../lib/highlight-geometry'
import { normalizeLookupText } from '../../../../shared/lookup-text'
import { decideHighlightKey } from '../../lib/highlight-keys'
import type { FocusKind } from '../../lib/navigation'
import type { PdfDocument } from '../../pdf'
import { marginNotesStore } from '../../stores/margin-notes-store'
import { modalStore } from '../zoom'
import { needsRecolor } from '../../lib/highlight-groups'
import { clearDomSelection, highlightAction, highlightDeleter, highlightsStore, stepHighlight } from './app-highlights'
import { closeMeaning, meaning, meaningStore, meaningTextOf, selectionRects } from '../meaning'
import { searchTextOf, webSearch } from '../web-search'
import { rowsOf } from './highlight-rows'
import { readSelection, SHOWN_PAGE_SELECTOR } from './read-selection'
import { knownGeometry } from './use-page-geometry'
import { openNote } from './open-note'

/** What has focus, for the Input map's focus rules (as F-004's navigation input). */
function focusKindOf(target: EventTarget | null): FocusKind {
  if (!(target instanceof HTMLElement)) return 'other'
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return 'text'
  if (target.isContentEditable) return 'text'
  if (target instanceof HTMLButtonElement) return 'button'
  return 'other'
}

/** Ends every text layer's drag state (see text-layer.tsx). */
function endSelecting(): void {
  for (const layer of document.querySelectorAll('.textLayer.selecting')) layer.classList.remove('selecting')
}

const isCollapsed = (selection: Selection | null): boolean =>
  selection === null || selection.rangeCount === 0 || selection.isCollapsed

/** The click selects the highlight under it on that page, or deselects when there is none. */
function hitTest(doc: PdfDocument, pageElement: HTMLElement, x: number, y: number): void {
  const page = Number(pageElement.dataset.page)
  const geometry = knownGeometry(doc, page)
  const { status, highlights } = highlightsStore.getState()
  const box = pageElement.getBoundingClientRect()
  const id =
    geometry === undefined || status !== 'ok'
      ? null
      : highlightAt(
          { x: x - box.left, y: y - box.top },
          highlights.filter((highlight) => highlight.page === page),
          geometry,
          { width: box.width, height: box.height }
        )
  const state = highlightsStore.getState()
  if (id !== state.selectedId || state.selection !== null) state.select(id)
}

/** Listens on the window and the document for as long as the book view is mounted. */
export function useHighlightInput(doc: PdfDocument): void {
  useEffect(() => {
    let down: { x: number; y: number; page: HTMLElement; onLink: boolean } | null = null

    const onPointerDown = (event: PointerEvent): void => {
      down = null
      if (event.button !== 0 || !(event.target instanceof Element)) return
      const page = event.target.closest<HTMLElement>(SHOWN_PAGE_SELECTOR)
      if (page === null) return
      // A note badge handles its own click (F-016).
      if (event.target.closest('[data-testid="note-badge"]') !== null) return
      const onLink = event.target.closest('[data-testid="page-link"]') !== null
      down = { x: event.clientX, y: event.clientY, page, onLink }
    }

    const onPointerUp = (event: PointerEvent): void => {
      endSelecting()
      const start = down
      down = null
      if (start === null || event.button !== 0) return
      const selection = window.getSelection()
      const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y)
      if (moved < CLICK_SLOP_PX && isCollapsed(selection)) {
        if (!start.onLink) hitTest(doc, start.page, event.clientX, event.clientY)
        return
      }
      const pages = readSelection(selection, doc)
      const state = highlightsStore.getState()
      if (pages.length > 0) state.setSelection({ kind: 'text', pages })
      else if (state.selection?.kind === 'text') state.setSelection(null)
    }

    const onSelectionChange = (): void => {
      const selection = window.getSelection()
      if (!isCollapsed(selection) && down !== null && selection !== null) {
        // As PDF.js's TextLayerBuilder: while a drag runs, every text layer the selection reaches
        // (the next page's too) gets `selecting`, so its empty area can't make the selection jump.
        const range = selection.getRangeAt(0)
        for (const layer of document.querySelectorAll('.textLayer')) {
          if (range.intersectsNode(layer)) layer.classList.add('selecting')
        }
        return
      }
      // A zoom or resize empties the text layer, a click collapses the selection: either way the
      // text selection the store holds is gone from the page.
      if (!isCollapsed(selection)) return
      const state = highlightsStore.getState()
      if (state.selection?.kind === 'text') state.setSelection(null)
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      // F-041 AC-4: an Escape something else already used (go-to-page, from one of its buttons) does
      // nothing more here: the selection stays until the next one.
      if (event.key === 'Escape' && event.defaultPrevented) return
      const state = highlightsStore.getState()
      // F-036: Escape closes only the meaning popup; the selection stays until the next Escape. With the focus
      // inside the popup it goes back to the "Meaning" button. The go-to field and notes own their Escape.
      if (
        event.key === 'Escape' &&
        meaningStore.getState().open &&
        focusKindOf(event.target) !== 'text' &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey
      ) {
        event.preventDefault()
        closeMeaning(event.target instanceof Element && event.target.closest('[data-testid="meaning-popup"]') !== null)
        return
      }
      // F-065: Escape closes only an open "+n" list; the focus goes back to its button.
      if (
        event.key === 'Escape' &&
        marginNotesStore.getState().openFold !== null &&
        !modalStore.getState().modalOpen &&
        focusKindOf(event.target) !== 'text' &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey
      ) {
        event.preventDefault()
        const button = document.querySelector<HTMLElement>('[data-testid="slip-fold"][aria-expanded="true"]')
        marginNotesStore.getState().closeList()
        button?.focus({ preventScroll: true })
        return
      }
      // F-036: the text selected right now (a selection made by script moves the DOM selection with no pointer
      // event, so the store can lag); the store's text when the DOM selection isn't in a page.
      const liveText =
        (event.key === 'd' || event.key === 'D') && state.selection?.kind === 'text'
          ? (() => {
              const parts = readSelection(window.getSelection(), doc)
              return parts.length === 0 ? null : parts.map((part) => part.text).join(' ')
            })()
          : null
      const decision = decideHighlightKey(event, focusKindOf(event.target), {
        enabled: state.status === 'ok' || state.status === 'changed',
        modalOpen: modalStore.getState().modalOpen,
        canChange: !state.readOnly,
        hasSelection: state.selection !== null,
        selectedId: state.selectedId,
        highlightStatus: state.status,
        searchText: searchTextOf(state.selection, state.selectedId === null ? undefined : rowsOf(state.highlights).byId.get(state.selectedId)),
        meaningText: liveText ?? meaningTextOf(state.selection)
      })
      if (decision === null) return
      event.preventDefault()
      if (typeof decision === 'object') {
        // F-016: 1-5 highlight the selection in that color, or recolor the selected highlight.
        const { color } = decision
        if (state.selection !== null) highlightAction.highlight(color).catch(() => undefined)
        else if (state.selectedId !== null) {
          // F-029: the whole row (both parts of a cross-page highlight) is compared and changed.
          const row = rowsOf(state.highlights).byId.get(state.selectedId)
          if (row === undefined || needsRecolor(row, color)) {
            state.update(state.selectedId, { color }).catch(() => undefined)
          }
        }
        return
      }
      switch (decision) {
        case 'highlight':
          // A failure was explained by the store (toast or log); the selection stays.
          highlightAction.highlight().catch(() => undefined)
          return
        case 'delete':
          if (state.selectedId !== null) highlightDeleter.deleteHighlight(state.selectedId).catch(() => undefined)
          return
        case 'clear-selection':
          state.setSelection(null)
          clearDomSelection()
          return
        case 'deselect':
          state.select(null)
          return
        case 'search': {
          const row = state.selectedId === null ? undefined : rowsOf(state.highlights).byId.get(state.selectedId)
          const text = searchTextOf(state.selection, row)
          if (text !== null) webSearch.run(text).catch(() => undefined)
          return
        }
        case 'meaning': {
          const text = liveText ?? meaningTextOf(state.selection)
          if (text !== null) meaning.request(normalizeLookupText(text), selectionRects(window.getSelection())).catch(() => undefined)
          return
        }
        case 'next':
          stepHighlight(1)
          return
        case 'previous':
          stepHighlight(-1)
          return
        case 'note':
          if (state.selectedId !== null) void openNote(state.selectedId)
          return
      }
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerUp, true)
    document.addEventListener('selectionchange', onSelectionChange)
    window.addEventListener('blur', endSelecting)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerUp, true)
      document.removeEventListener('selectionchange', onSelectionChange)
      window.removeEventListener('blur', endSelecting)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [doc])
}
