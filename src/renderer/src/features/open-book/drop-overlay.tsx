// The highlighted drop zone while a file is dragged over the window (F-001). It never takes the
// pointer, so the drag events keep reaching the page underneath.
import { FolderOpen } from 'lucide-react'

export function DropOverlay(): React.JSX.Element {
  return (
    <div data-testid="drop-zone" className="pointer-events-none fixed inset-0 z-40 animate-fade-in p-4">
      <div className="flex h-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-accent bg-accent-soft">
        <FolderOpen aria-hidden="true" className="size-10 text-accent" />
        <p className="text-lg font-semibold text-text">Drop a PDF to open it</p>
      </div>
    </div>
  )
}
