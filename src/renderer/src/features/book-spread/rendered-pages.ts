// F-024: the DOM read behind the test hook's renderedPages().

/**
 * Pages in [data-testid="book-view"] whose page canvas is `rendered` and holds a canvas with a
 * width above 0 (a freed canvas is 0 × 0). Ascending, no duplicates.
 */
export function renderedPagesIn(root: ParentNode): number[] {
  const pages = new Set<number>()
  root
    .querySelectorAll('[data-testid="book-view"] [data-testid="page-canvas"][data-state="rendered"]')
    .forEach((element) => {
      const canvas = element.querySelector('canvas')
      if (canvas === null || canvas.width <= 0) return
      const page = Number(element.getAttribute('data-page-number'))
      if (Number.isInteger(page) && page >= 1) pages.add(page)
    })
  return [...pages].sort((a, b) => a - b)
}
