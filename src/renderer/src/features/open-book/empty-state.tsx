// What the reading area shows while no book is open (F-001, ui-design skill).
import { useEffect, useRef } from 'react'
import { Button } from '../../components/ui/button'
import { OpenBookIllustration } from './open-book-illustration'

export function EmptyState({
  onOpen,
  focusOnMount = false,
  onAddFolder
}: {
  onOpen(): void
  /** F-026 polish (3): focus "Open a book" when shown, e.g. after a failed slow open replaced it. */
  focusOnMount?: boolean
  /** F-011: shows the secondary "Add a library folder" button (no library folders yet). */
  onAddFolder?: () => void
}): React.JSX.Element {
  const openButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focusOnMount) openButton.current?.focus()
  }, [focusOnMount])

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <OpenBookIllustration className="mb-2 h-32 w-auto" />
      <h2 className="text-xl font-extrabold text-text">Pick a book to start reading</h2>
      <Button ref={openButton} variant="primary" size="lg" onClick={onOpen}>
        Open a book
      </Button>
      <p className="text-muted">or drop a PDF here</p>
      {onAddFolder !== undefined && (
        <Button variant="secondary" size="md" onClick={onAddFolder}>
          Add a library folder
        </Button>
      )}
    </div>
  )
}
