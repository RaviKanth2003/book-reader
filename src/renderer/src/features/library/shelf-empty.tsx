// F-060: the Margin look's first start and empty Library: one empty shelf and the two ways to fill it.
import { useEffect, useRef } from 'react'
import { Button } from '../../components/ui/button'

export function ShelfEmpty({
  onOpen,
  focusOnMount = false,
  onAddFolder
}: {
  onOpen(): void
  /** F-026 polish (3): focus "Open a file" when shown. */
  focusOnMount?: boolean
  onAddFolder(): void
}): React.JSX.Element {
  const openButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focusOnMount) openButton.current?.focus()
  }, [focusOnMount])

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-reading-bg p-8 text-center">
      <div aria-hidden="true" className="h-37.5 w-full max-w-md border-b border-(--hairline)" />
      <h2 className="text-xl font-semibold text-text">Your shelf is empty.</h2>
      <Button ref={openButton} variant="primary" size="lg" onClick={onOpen}>
        Open a file
      </Button>
      <Button variant="secondary" size="md" onClick={onAddFolder}>
        Add a library folder
      </Button>
      <p className="text-muted">or drop a PDF here</p>
    </div>
  )
}
