// F-069: the test hook's libraryShelves(): each shelf as it is drawn, read from the page.
import type { BookReaderTestHook } from '../../../../shared/e2e'

export function librarySnapshot(): ReturnType<BookReaderTestHook['libraryShelves']> {
  const stem = (book: Element): string => book.getAttribute('data-file-stem') ?? ''
  return [...document.querySelectorAll('[data-shelf-row]')].map((shelf) => {
    const open = shelf.querySelector('[data-open-book]')
    const piles = [...shelf.querySelectorAll('[data-pile]')].map((pile) => [...pile.querySelectorAll('[data-spine]')].map(stem))
    return {
      name: shelf.querySelector('h3')?.textContent ?? '',
      boards: shelf.querySelectorAll('[data-board]').length,
      piles: open === null ? piles : [[stem(open)], ...piles]
    }
  })
}
