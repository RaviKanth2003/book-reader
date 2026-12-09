// F-008: what a key does to highlights (the Input map rows F-008 owns). Pure: no DOM.
//
//   H          a selection exists           → highlight it
//   Delete     a highlight is selected      → delete it (also Backspace)
//   1-5        a selection or a selected highlight → highlight in / recolor to that color (F-016)
//   N          a highlight is selected      → open its note editor (F-016)
//   Escape     a selection, else a selected → clear the selection, else deselect
//
// A repeated H or Delete (a held key) does nothing: only the first press acts.
//
// Nothing acts while a modal is open, in a text input (the go-to field types its own `h` and owns
// its Escape), or while the book's highlights are loading or none (`enabled` false). A read-only
// file (`canChange` false) still lets Escape act: it changes nothing saved.
import type { HighlightColor } from '../../../shared/ipc'
import { colorOfDigit } from './highlight-color'
import type { FocusKind, NavKey } from './navigation'

export type HighlightKeyDecision =
  | 'highlight'
  | 'delete'
  | 'clear-selection'
  | 'deselect'
  | 'note'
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
}

const noModifier = (e: NavKey): boolean => !e.ctrlKey && !e.altKey && e.metaKey !== true

export function decideHighlightKey(e: NavKey, focus: FocusKind, ctx: HighlightKeyContext): HighlightKeyDecision {
  if (!ctx.enabled || ctx.modalOpen || focus === 'text' || !noModifier(e)) return null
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
