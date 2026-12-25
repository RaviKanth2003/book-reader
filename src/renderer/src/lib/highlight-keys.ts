// F-008: what a key does to highlights (the Input map rows F-008 owns). Pure: no DOM.
//
//   H          a selection exists           → highlight it
//   Delete     a highlight is selected      → delete it (also Backspace)
//   1-5        a selection or a selected highlight → highlight in / recolor to that color (F-016)
//   N          a highlight is selected      → open its note editor (F-016)
//   S          a text selection or a selected text highlight → search the web (F-035; also read-only)
//   D          a text selection of at most 4 words and 80 characters → the meaning popup (F-036; also read-only)
//   Escape     a selection, else a selected → clear the selection, else deselect
//   J / K      the highlights are loaded or none → go to the next / previous one (F-047; also
//              read-only and with no highlights, which gets a toast; not while loading)
//
// A repeated H, Delete, J or K (a held key) does nothing: only the first press acts.
//
// Nothing acts while a modal is open, in a text input (the go-to field types its own `h` and owns
// its Escape), or while the book's highlights are loading or none (`enabled` false; J and K act on
// none). A read-only
// file (`canChange` false) still lets Escape act: it changes nothing saved.
import type { HighlightColor } from '../../../shared/ipc'
import { hasSearchableChars } from '../../../shared/lookup-text'
import { checkMeaningText } from '../../../shared/meaning-text'
import { colorOfDigit } from './highlight-color'
import type { FocusKind, NavKey } from './navigation'

export type HighlightKeyDecision =
  | 'highlight'
  | 'delete'
  | 'clear-selection'
  | 'deselect'
  | 'note'
  | 'search'
  | 'meaning'
  | 'next'
  | 'previous'
  | { color: HighlightColor }
  | null

export interface HighlightKeyContext {
  /** The highlights are 'ok' or 'changed' (not loading, not none). */
  enabled: boolean
  modalOpen: boolean
  /** The highlights file can be changed (not read-only). */
  canChange: boolean
  /** A text or area selection exists. */
  hasSelection: boolean
  selectedId: string | null
  /** F-047: the highlights' load status (`enabled` can't tell loading from none). */
  highlightStatus: 'loading' | 'none' | 'ok' | 'changed'
  /** F-035: the text "Search" would send; null or missing for none or an area. */
  searchText?: string | null
  /** F-036: the text "Meaning" would look up (a text selection only); null or missing for none, an area or a selected highlight. */
  meaningText?: string | null
}

const noModifier = (e: NavKey): boolean => !e.ctrlKey && !e.altKey && e.metaKey !== true

function stepOf(key: string): 'next' | 'previous' | null {
  if (key === 'j' || key === 'J') return 'next'
  return key === 'k' || key === 'K' ? 'previous' : null
}

export function decideHighlightKey(e: NavKey, focus: FocusKind, ctx: HighlightKeyContext): HighlightKeyDecision {
  if (ctx.modalOpen || focus === 'text' || !noModifier(e)) return null
  // F-047: before the `enabled` check, so a book with no highlights can say so.
  const step = stepOf(e.key)
  if (step !== null) return ctx.highlightStatus === 'loading' || e.repeat ? null : step
  if (!ctx.enabled) return null
  switch (e.key) {
    case 'h':
    case 'H':
      // A held key repeats: only the first press acts (F-009 backlog: one highlight, not several).
      return ctx.hasSelection && ctx.canChange && !e.repeat ? 'highlight' : null
    case 'Delete':
    case 'Backspace':
      return ctx.selectedId !== null && ctx.canChange && !e.shiftKey && !e.repeat ? 'delete' : null
    case 'Escape':
      if (ctx.hasSelection) return 'clear-selection'
      return ctx.selectedId !== null ? 'deselect' : null
    case 's':
    case 'S':
      return ctx.searchText != null && hasSearchableChars(ctx.searchText) && !e.repeat ? 'search' : null
    case 'd':
    case 'D':
      return ctx.meaningText != null && checkMeaningText(ctx.meaningText).ok && !e.repeat ? 'meaning' : null
    case 'n':
    case 'N':
      return ctx.selectedId !== null && ctx.canChange && !e.repeat ? 'note' : null
    default: {
      const color = colorOfDigit(e.key)
      if (color === null) return null
      return (ctx.hasSelection || ctx.selectedId !== null) && ctx.canChange && !e.repeat ? { color } : null
    }
  }
}
