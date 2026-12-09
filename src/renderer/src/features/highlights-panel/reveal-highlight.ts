// F-010 AC-2: the DOM part of the jump's scroll. After the page change the new spread is in the
// DOM from the same React commit (BookView's own scroll reset runs in a layout effect of that
// commit), so the next frame can measure: the shown page box, the highlight's first rect on it
// (linkBox with the page's geometry), and the book view's scroll state. lib/reveal.ts says how far
// to scroll. Nothing to do when the spread doesn't overflow (the move is clamped to 0 anyway).
import type { Highlight } from '../../../../shared/ipc'
import { linkBox } from '../../lib/link-geometry'
import { scrollDeltaToReveal } from '../../lib/reveal'
import type { PageGeometry, PdfDocument } from '../../pdf'
import { knownGeometry } from '../highlights/use-page-geometry'

/** About 1 s of frames: after that the reveal gives up silently (the selection still works). */
const MAX_FRAMES = 60

export function revealHighlight(doc: PdfDocument, highlight: Highlight): void {
  const rect = highlight.rects[0]
  if (rect === undefined) return
  let geometry: PageGeometry | undefined = knownGeometry(doc, highlight.page)
  if (geometry === undefined) {
    doc.getPageGeometry(highlight.page).then(
      (read) => {
        geometry = read
      },
      () => undefined // pdf/ logged it; no reveal
    )
  }
  let frames = 0
  const attempt = (): void => {
    frames += 1
    const view = document.querySelector<HTMLElement>('[data-testid="book-view"]')
    const page = document.querySelector<HTMLElement>(`[data-testid="spread-page"][data-page="${highlight.page}"]`)
    if (view === null || page === null || geometry === undefined) {
      if (frames < MAX_FRAMES) window.requestAnimationFrame(attempt)
      return
    }
    const pageBox = page.getBoundingClientRect()
    const viewBox = view.getBoundingClientRect()
    const box = linkBox(rect, geometry, { width: pageBox.width, height: pageBox.height })
    const { dx, dy } = scrollDeltaToReveal(
      {
        x: pageBox.left - viewBox.left - view.clientLeft + view.scrollLeft + box.x,
        y: pageBox.top - viewBox.top - view.clientTop + view.scrollTop + box.y,
        width: box.width,
        height: box.height
      },
      { left: view.scrollLeft, top: view.scrollTop },
      { width: view.clientWidth, height: view.clientHeight }
    )
    if (dx !== 0 || dy !== 0) view.scrollBy({ left: dx, top: dy, behavior: 'instant' })
  }
  window.requestAnimationFrame(attempt)
}
