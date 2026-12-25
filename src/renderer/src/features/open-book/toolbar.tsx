// The toolbar (D18): the Open button is always there, then the open book's name; other
// features' controls (F-003's reading direction) sit at the right end.
import { FolderOpen } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { useControls } from '../../stores/fullscreen-store'

export function Toolbar({
  title,
  onOpen,
  afterOpen,
  back,
  children
}: {
  title: string
  onOpen(): void
  /** F-011: controls right after Open (the Library button). */
  afterOpen?: React.ReactNode
  /** The "Back to <book>" button: takes the title's place while the library covers a book. */
  back?: React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element {
  // F-041: while reading fullscreen, an overlay over the pages.
  const reading = useControls((state) => state.reading)
  const shown = useControls((state) => state.shown.toolbar)
  return (
    // F-011 (plan R6): below 800 px the gaps, the side padding and the Open and Library buttons'
    // padding are tighter, so every control still fits one row in a 640 px window.
    <header
      data-overlay="toolbar"
      data-shown={shown}
      className={`flex h-toolbar shrink-0 items-center gap-3 border-b border-border bg-surface px-4 max-[800px]:gap-1.5 max-[800px]:px-2 ${reading ? 'absolute inset-x-0 top-0 z-30' : ''}`}
    >
      <Button
        variant="secondary"
        size="sm"
        onClick={onOpen}
        aria-keyshortcuts="Control+O"
        title="Open a book (Ctrl+O)"
        className="max-[800px]:px-2"
      >
        <FolderOpen aria-hidden="true" className="size-4" />
        {/* Below 800 px only the icon shows (F-022: room for the Settings button); the name stays. */}
        <span className="max-[800px]:sr-only">Open</span>
      </Button>
      {afterOpen}
      {back}
      {/* With the Back button the title stays for screen readers only (the page keeps its heading). */}
      <h1 className={back === undefined ? 'min-w-0 truncate text-base font-extrabold text-text' : 'sr-only'}>{title}</h1>
      {children !== undefined && <div className="ml-auto flex shrink-0 items-center gap-3 max-[800px]:gap-1.5">{children}</div>}
    </header>
  )
}
