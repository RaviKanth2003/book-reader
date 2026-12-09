// F-006: every book that opens starts at `defaultZoom` (settings.json). The reset runs inside the
// open-book store's update (a zustand listener is called synchronously by `set`), so React's
// first render of the new book already sees it: the previous book's zoom never shows.
import type { DefaultZoom } from '../../../../shared/zoom'
import type { OpenBookStore } from '../../stores/open-book-store'
import type { ZoomStore } from '../../stores/zoom-store'

/** Subscribes once; a new `document` resets the zoom to `defaultZoom()`, read at that moment. */
export function startZoomReset(books: OpenBookStore, zoom: ZoomStore, defaultZoom: () => DefaultZoom): void {
  books.subscribe((state, previous) => {
    if (state.document !== null && state.document !== previous.document) {
      zoom.getState().resetForBook(defaultZoom())
    }
  })
}
