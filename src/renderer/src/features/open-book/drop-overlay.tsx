// The highlighted drop zone while a file is dragged over the window (F-001). It never takes the
// pointer, so the drag events keep reaching the page underneath.
import { FolderOpen } from 'lucide-react'

export function DropOverlay(): React.JSX.Element {
  // F-060: an ink frame on paper.
  return (
    <div data-testid="drop-zone" className="pointer-events-none fixed inset-0 z-40 animate-fade-in p-4">
      <div className="flex h-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-text bg-surface/90">
        <FolderOpen aria-hidden="true" className="size-10 text-text" />
        <p className="text-lg font-semibold text-text">Drop to open</p>
      </div>
    </div>
  )
}
