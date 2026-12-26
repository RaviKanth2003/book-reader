// F-057: the record's `Shelves` block: a chip for each shelf the book is on, and `Add to a shelf`,
// which opens a tick list in place. A tick shows once main has answered.
import { Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { MAX_SHELVES } from '../../../../shared/shelf-names'
import { Button } from '../../components/ui/button'
import { SHELF_LIMIT_HINT } from '../../lib/shelf-messages'
import { shelfKey, sortShelves } from '../../lib/shelf-rows'
import { useLibrary } from './index'
import { changeBook, openNameBox } from './shelf-actions'

export function RecordShelves({ path }: { path: string }): React.JSX.Element {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const shelves = sortShelves(useLibrary((state) => state.shelves))
  const ids = useLibrary((state) => state.bookShelves[shelfKey(path)]) ?? []
  const full = shelves.length >= MAX_SHELVES
  const on = shelves.filter((shelf) => ids.includes(shelf.id))
  return (
    <section data-record-shelves="" className="flex w-full flex-col items-start gap-2">
      <h4 className="text-sm font-semibold">Shelves</h4>
      {on.length > 0 && (
        <ul className="flex max-w-full flex-wrap gap-2">
          {on.map((shelf) => (
            <li key={shelf.id} data-shelf-chip="" data-ui="chip" title={shelf.name}>
              <span dir="auto" className="truncate">
                {shelf.name}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="secondary"
        size="sm"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen(!open)}
      >
        Add to a shelf
      </Button>
      {open && (
        <div id={listId} data-shelf-ticks="">
          {shelves.map((shelf) => (
            <label key={shelf.id} title={shelf.name}>
              <input
                type="checkbox"
                checked={ids.includes(shelf.id)}
                onChange={(event) => void changeBook(path, event.target.checked ? { on: shelf.id } : { off: shelf.id })}
              />
              <span dir="auto" className="truncate">
                {shelf.name}
              </span>
            </label>
          ))}
          <Button
            variant="ghost"
            size="sm"
            disabled={full}
            title={full ? SHELF_LIMIT_HINT : undefined}
            onClick={() => openNameBox({ kind: 'new', path })}
          >
            <Plus aria-hidden="true" className="size-4" />
            New shelf…
          </Button>
        </div>
      )}
    </section>
  )
}
