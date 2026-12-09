// A Recent card (F-012): F-011's card with the reading progress, plus a "Remove from recent"
// button in its top-right corner (shown on hover and focus, always reachable with Tab). The button
// is a sibling of the card, not inside it: a button can't hold a button.
//
// The wrapper is the grid item, so it is a one-column grid itself: the card fills the column
// exactly. A plain block wrapper let the card button size to its content (a wide cover or a long
// unbroken file name), and it spilled over the next card.
//
// F-030: a Missing card also gets "Relocate book…" below it (after the card in Tab order). While
// the chosen file is checked, the button shows a spinner and is disabled; the rest stays usable.
// Every wrapper spans two rows of the section's grid (a subgrid): the cards of one visual row share
// the first track, so a Missing card keeps the full height of its neighbours (ADV-06), and its
// button sits in the second track, which is empty (0 high) in a row without a Missing card.
import { FolderSearch, LoaderCircle, X } from 'lucide-react'
import { useState } from 'react'
import type { LibraryScan, RecentBook } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import type { CoverState } from '../../stores/library-store'
import { LibraryCard } from './library-card'
import { relocateBook } from './relocate-book'

export function RecentCard({
  recent,
  scan,
  state,
  onRemove
}: {
  recent: RecentBook
  scan: LibraryScan
  state: CoverState | undefined
  onRemove(path: string): void
}): React.JSX.Element {
  // The scan's own entry (when the book is in a library folder) knows whether its cover is cached.
  // Outside the folders, the card asks main for a cached cover first and has it made when none.
  const book = scan.books.find((candidate) => candidate.path === recent.path) ?? {
    path: recent.path,
    fileName: recent.fileName,
    cover: 'cached' as const,
    title: recent.title ?? ({ state: 'unread' } as const)
  }
  const [relocating, setRelocating] = useState(false)
  const relocate = (): void => {
    setRelocating(true)
    void relocateBook(recent).finally(() => setRelocating(false))
  }
  return (
    <div
      data-recent-card=""
      className="group/recent relative row-span-2 grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-subgrid gap-y-2"
    >
      <LibraryCard book={book} scan={scan} state={state} recent={recent} />
      {!recent.exists && (
        <Button
          variant="secondary"
          size="sm"
          className="justify-self-start text-xs!"
          disabled={relocating}
          aria-busy={relocating}
          onClick={relocate}
        >
          {relocating ? (
            <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 motion-safe:animate-spin" />
          ) : (
            <FolderSearch aria-hidden="true" className="size-3.5 shrink-0" />
          )}
          Relocate book…
        </Button>
      )}
      <button
        type="button"
        aria-label="Remove from recent"
        title="Remove from recent"
        onClick={() => onRemove(recent.path)}
        className={[
          'absolute top-1 right-1 inline-flex size-7 cursor-pointer items-center justify-center rounded-pill',
          'bg-surface-raised text-text shadow-page hover:bg-accent-soft',
          'opacity-0 group-hover/recent:opacity-100 group-focus-within/recent:opacity-100 focus-visible:opacity-100',
          'transition-opacity duration-(--duration-fast) ease-soft'
        ].join(' ')}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}
