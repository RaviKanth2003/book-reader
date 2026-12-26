// F-051: the Margin Notebook's filter box (the drawing DetailNotebook). The list follows the box
// 150 ms after the last keystroke.
//
//   Escape with text: the box empties · Escape when empty: the app's (back to the book)
//   ArrowDown: the first row · Ctrl+F (app-events): the box, its text selected
import { Search, X } from 'lucide-react'
import { useEffect, useLayoutEffect } from 'react'
import { settingsScreenShown } from '../settings/screen'
import { notebookStore, useNotebook } from './app-notebook'

const FILTER_WAIT_MS = 150
const LABEL = 'Filter highlights and notes'
const SELECTOR = '[data-testid="notebook-filter"]'

/** Ctrl+F: true when the box is on screen and now has the focus. */
export function focusNotebookFilter(): boolean {
  const box = document.querySelector<HTMLInputElement>(SELECTOR)
  if (box === null || box.closest('[inert]') !== null || settingsScreenShown()) return false
  box.focus()
  box.select()
  return true
}

/** Puts the box's focus back (its X and the no-match `Clear` go away when used). */
export function clearNotebookFilter(): void {
  notebookStore.getState().setFilter('')
  document.querySelector<HTMLInputElement>(SELECTOR)?.focus()
}

export function FilterBox({ onArrowDown }: { onArrowDown(): void }): React.JSX.Element {
  const filter = useNotebook((state) => state.filter)

  // A text typed just before the Notebook was left filters at once on the way back.
  useLayoutEffect(() => notebookStore.getState().applyFilter(), [])
  useEffect(() => {
    if (filter === notebookStore.getState().applied) return
    const timer = window.setTimeout(() => notebookStore.getState().applyFilter(), FILTER_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [filter])

  return (
    <div data-notebook-filter="">
      <Search aria-hidden="true" data-notebook-filter-icon="" className="size-5" />
      <input
        type="text"
        data-testid="notebook-filter"
        aria-label={LABEL}
        placeholder={LABEL}
        dir="auto"
        value={filter}
        onChange={(event) => notebookStore.getState().setFilter(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && filter !== '') {
            event.preventDefault()
            notebookStore.getState().setFilter('')
          } else if (event.key === 'ArrowDown' && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
            event.preventDefault()
            onArrowDown()
          }
        }}
      />
      {filter !== '' && (
        <button type="button" aria-label="Clear filter" onClick={clearNotebookFilter}>
          <X aria-hidden="true" className="size-5" />
        </button>
      )}
    </div>
  )
}
