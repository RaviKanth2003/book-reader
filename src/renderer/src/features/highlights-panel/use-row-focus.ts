// Keyboard use of a windowed panel list (ADV-03): focus a row by index even when it is not mounted
// yet (the list is scrolled to it first), and Up / Down / Home / End moving between row buttons.
// Rows are wrappers with data-row-index; `buttonSelector` finds the row's main button inside.
import { useCallback, useEffect, useRef, useState } from 'react'

export interface RowFocusOptions {
  rowHeight: number
  count: number
  buttonSelector: string
  /** The mounted range: a change retries a focus that waited for its row to be mounted. */
  rangeStart: number
  rangeEnd: number
  /** F-048: a row's top in the list, when rows aren't every item (default index * rowHeight). */
  topOf?: (index: number) => number
}

export function useRowFocus(
  listRef: React.RefObject<HTMLDivElement | null>,
  { rowHeight, count, buttonSelector, rangeStart, rangeEnd, topOf }: RowFocusOptions
): { focusRow(index: number): void; onKeyDown(event: React.KeyboardEvent<HTMLElement>): void } {
  const pending = useRef<number | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const index = pending.current
    const list = listRef.current
    if (index === null || list === null) return
    const button = list.querySelector<HTMLElement>(`[data-row-index="${index}"] ${buttonSelector}`)
    if (button !== null) {
      pending.current = null
      button.focus()
      return
    }
    // Not mounted: scroll it into the window; the render after the scroll focuses it.
    list.scrollTop = Math.max(0, (topOf?.(index) ?? index * rowHeight) - list.clientHeight / 2)
  }, [tick, rangeStart, rangeEnd, count, rowHeight, topOf, buttonSelector, listRef])

  const focusRow = useCallback((index: number): void => {
    pending.current = index
    setTick((value) => value + 1)
  }, [])

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const keys = ['ArrowUp', 'ArrowDown', 'Home', 'End']
    if (!keys.includes(event.key) || !(event.target instanceof HTMLElement)) return
    if (!event.target.matches(buttonSelector)) return
    const row = event.target.closest<HTMLElement>('[data-row-index]')
    if (row === null || count === 0) return
    const at = Number(row.dataset.rowIndex)
    const next =
      event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : Math.min(count - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)))
    event.preventDefault()
    event.stopPropagation()
    focusRow(next)
  }

  return { focusRow, onKeyDown }
}
