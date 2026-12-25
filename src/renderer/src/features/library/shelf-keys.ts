// F-069: a shelf is one Tab stop (the book last focused there, else the first shown), and the arrow
// keys, Home and End move between its books.
import { useState } from 'react'
import { type MoveKey, moveInShelf } from '../../lib/piles'

const MOVES: readonly string[] = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']

export function useShelfKeys(keys: readonly string[]): {
  /** The key of the book that takes Tab. */
  stop: string | undefined
  onFocus(event: React.FocusEvent): void
  onKeyDown(event: React.KeyboardEvent<HTMLElement>): void
} {
  const [last, setLast] = useState<string | null>(null)
  return {
    stop: last !== null && keys.includes(last) ? last : keys[0],
    onFocus: (event) => {
      const key = (event.target as HTMLElement).dataset.key
      if (key !== undefined) setLast(key)
    },
    onKeyDown: (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !MOVES.includes(event.key)) return
      const target = event.target as HTMLElement
      if (!target.hasAttribute('data-spine')) return
      // Also at the ends: an arrow on a shelf never scrolls the page.
      event.preventDefault()
      const piles = [...event.currentTarget.querySelectorAll('[data-pile]')].map((pile) => [
        ...pile.querySelectorAll<HTMLElement>('[data-spine]')
      ])
      const books = piles.flat()
      const to = moveInShelf(
        piles.map((pile) => pile.map((book) => book.offsetHeight)),
        books.indexOf(target),
        event.key as MoveKey
      )
      if (to !== null) books[to]?.focus()
    }
  }
}
