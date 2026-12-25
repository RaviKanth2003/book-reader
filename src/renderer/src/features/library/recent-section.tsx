// The Recent section of the library (F-012): the books read last, newest first, above "All books".
// With no recent books it isn't shown.
import { useEffect } from 'react'
import type { LibraryScan, RecentBook } from '../../../../shared/ipc'
import type { CoverState } from '../../stores/library-store'
import { removeFromRecent } from './index'
import { RecentCard } from './recent-card'

export const RECENT_HEADING_ID = 'library-recent'
export const LIBRARY_HEADING_ID = 'library-heading'

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-6'

/** ADV-12: puts the focus on the first Recent card (so Enter opens it). False when there is none. */
export function focusFirstRecentCard(): boolean {
  // F-069: Margin's first focus is Continue reading, else the first book on the shelves.
  const card =
    document.querySelector<HTMLElement>('[data-continue]') ??
    document.querySelector<HTMLElement>('[data-shelf-rows] [data-book-card]') ??
    document.querySelector<HTMLElement>('[data-recent-card] [data-book-card]')
  card?.focus()
  return card !== null
}

/** The removed button leaves the page: focus goes to the "Recent" heading, or the "Library" one. */
export async function removeAndRefocus(path: string): Promise<void> {
  await removeFromRecent(path)
  window.setTimeout(() => {
    const target = document.getElementById(RECENT_HEADING_ID) ?? document.getElementById(LIBRARY_HEADING_ID)
    target?.focus()
  }, 0)
}

/** ADV-12: when Recent appears, its first card gets the focus (unless the reader moved it). */
export function useFocusFirstRecent(focusOnShow: boolean, present: boolean): void {
  useEffect(() => {
    if (!focusOnShow || !present) return
    const active = document.activeElement
    if (active === null || active === document.body || active.id === LIBRARY_HEADING_ID) focusFirstRecentCard()
  }, [focusOnShow, present])
}

export function RecentSection({
  recent,
  scan,
  covers,
  focusOnShow = false
}: {
  recent: RecentBook[]
  scan: LibraryScan
  covers: Record<string, CoverState>
  /** ADV-12: when the section appears, the first card gets the focus (unless the reader moved it). */
  focusOnShow?: boolean
}): React.JSX.Element | null {
  const present = recent.length > 0
  useFocusFirstRecent(focusOnShow, present)
  if (!present) return null
  return (
    <section data-recent-books="" aria-labelledby={RECENT_HEADING_ID} className="flex flex-col gap-4">
      <h3 id={RECENT_HEADING_ID} tabIndex={-1} className="text-lg font-extrabold text-text">
        Recent
      </h3>
      <div className={GRID}>
        {recent.map((book) => (
          <RecentCard
            key={book.path}
            recent={book}
            scan={scan}
            state={covers[book.path]}
            onRemove={(path) => void removeAndRefocus(path)}
          />
        ))}
      </div>
    </section>
  )
}
