// F-057: what a drag draws beside the shelves: the copy that hangs on the pointer, and the place in
// the header that makes a new shelf.
import { MAX_SHELVES } from '../../../../shared/shelf-names'
import { bookLook, spineColour } from '../../lib/spine'
import { useLibrary } from './index'
import { setDragCopy, useDrag } from './shelf-drag'
import { clothStyle } from './spine'

/** Inside [data-shelf-rows], for the shelves' colours. */
export function DragCopy(): React.JSX.Element | null {
  const book = useDrag((drag) => drag?.book ?? null)
  const width = useDrag((drag) => drag?.width ?? 0)
  const ctrl = useDrag((drag) => drag?.ctrl ?? false)
  if (book === null) return null
  const look = bookLook(book.title, book.pageCount)
  const cloth = spineColour(book.title)
  return (
    <div ref={setDragCopy} data-drag-copy="" aria-hidden="true" style={{ width }}>
      <div
        data-spine=""
        data-binding={look.binding}
        data-light={cloth.light ? '' : undefined}
        style={{ height: look.thickness, ...clothStyle(cloth) }}
      >
        <span data-spine-title="" dir="auto">
          {book.title}
        </span>
      </div>
      {ctrl && <span data-drag-plus="">+</span>}
    </div>
  )
}

/** With 30 shelves the header's buttons stay. */
export function useDropRoom(): boolean {
  const room = useLibrary((state) => state.shelves.length < MAX_SHELVES)
  return useDrag((drag) => drag !== null) && room
}

/** Lies over the header's buttons, which keep their room. */
export function NewShelfDrop(): React.JSX.Element {
  const over = useDrag((drag) => drag?.over === 'new')
  return (
    <div data-new-shelf-drop="" data-drop="new" data-over={over ? '' : undefined}>
      Drop here for a new shelf
    </div>
  )
}
