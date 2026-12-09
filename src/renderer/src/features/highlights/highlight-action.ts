// F-008: the "Highlight" action (floating button and H), for both selection kinds. A text
// selection already holds its rects in PDF user space (read-selection.ts); an area selection
// (F-009 sets it) holds a box in CSS px, turned into one rect here.
//
//   selection ─► one page: add · two pages: addPair, one call, one save (F-029)
//             ─► resolved: selection cleared (store + DOM), the new highlight selected (ADV-25) · rejected: the selection stays (try again)
import { boxToPdfRect } from '../../lib/highlight-geometry'
import type { Size } from '../../lib/render-size'
import type { PageGeometry } from '../../pdf/types'
import type { HighlightsStore } from '../../stores/highlights-store'
import type { HighlightColor, NewHighlight } from '../../../../shared/ipc'

export interface HighlightActionDeps {
  store: HighlightsStore
  /** The page's geometry, when it is known (a shown page). */
  geometryOf(page: number): PageGeometry | undefined
  /** The page box's size in CSS px, when the page is shown. */
  shownOf(page: number): Size | undefined
  /** Empties the page's DOM selection. */
  clearDomSelection(): void
  /** F-016: the color of `highlightColor` in the settings (used when none is picked). */
  currentColor(): HighlightColor
  /** F-016: saves a picked color as the new `highlightColor`. */
  rememberColor(color: HighlightColor): void
}

export interface HighlightAction {
  /** Status 'ok' or 'changed', not read-only, and a selection exists. */
  canHighlight(): boolean
  /**
   * Adds the selection's highlight. Clears the selection (store and DOM) and selects the new highlight when the add resolved;
   * a rejection keeps it (and rejects). Does nothing when !canHighlight(), or while an earlier
   * call is still saving (a double H must not add the same highlight twice). `color`: a picked
   * swatch or digit (remembered once the add resolved); without it `currentColor()` is used.
   */
  highlight(color?: HighlightColor): Promise<void>
}

export function createHighlightAction(deps: HighlightActionDeps): HighlightAction {
  const { store } = deps
  /** An earlier highlight() is still waiting for its adds. */
  let inFlight = false

  const canHighlight = (): boolean => {
    const { status, readOnly, selection } = store.getState()
    return (status === 'ok' || status === 'changed') && !readOnly && selection !== null
  }

  /** The inputs for the selection; null when an area's page isn't shown (nothing to measure it by). */
  const inputsFor = (color: HighlightColor): NewHighlight[] | null => {
    const { selection } = store.getState()
    if (selection === null) return null
    if (selection.kind === 'text') {
      return selection.pages.map(({ page, rects, text }) => ({ kind: 'text', page, rects, text, color }))
    }
    const geometry = deps.geometryOf(selection.page)
    const shown = deps.shownOf(selection.page)
    if (geometry === undefined || shown === undefined) return null
    // No `text` key at all: F-007 refuses `text: undefined` on an area highlight.
    return [{ kind: 'area', page: selection.page, rects: [boxToPdfRect(selection.box, geometry, shown)], color }]
  }

  return {
    canHighlight,
    async highlight(picked) {
      if (inFlight || !canHighlight()) return
      const { selection } = store.getState()
      const inputs = inputsFor(picked ?? deps.currentColor())
      if (inputs === null || inputs.length === 0) return
      // The store toasts or logs a failure. A text selection over two pages is one highlight: a
      // linked pair that main saves in one go, or not at all (F-029).
      let addedId: string | null = null
      inFlight = true
      try {
        const [first, second] = inputs
        if (first !== undefined && second !== undefined && inputs.length === 2) {
          addedId = (await store.getState().addPair([first, second]))[0]?.id ?? null
        } else if (first !== undefined) {
          addedId = (await store.getState().add(first)).id
        }
      } finally {
        inFlight = false
      }
      if (picked !== undefined) deps.rememberColor(picked)
      // Only the selection that was highlighted is cleared (the reader may have made a new one).
      if (store.getState().selection === selection) {
        // ADV-25: the new highlight (a pair: its first part, F-029) becomes the selected one, as after
        // a click on it, so N, the color keys and Delete act on it. select() clears the selection.
        if (addedId !== null) store.getState().select(addedId)
        else store.getState().setSelection(null)
        deps.clearDomSelection()
      }
    }
  }
}
