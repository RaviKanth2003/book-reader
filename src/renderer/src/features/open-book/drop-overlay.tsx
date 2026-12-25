// The highlighted drop zone while a file is dragged over the window (F-001). It never takes the
// pointer, so the drag events keep reaching the page underneath.
import { FolderOpen } from 'lucide-react'
import { useSettings } from '../themes'

export function DropOverlay(): React.JSX.Element {
  // F-060: the Margin look: an ink frame on paper, and its own words.
  const margin = useSettings((state) => state.settings.look) === 'margin'
  return (
    <div data-testid="drop-zone" className="pointer-events-none fixed inset-0 z-40 animate-fade-in p-4">
      <div
        className={`flex h-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed ${
          margin ? 'border-text bg-surface/90' : 'border-accent bg-accent-soft'
        }`}
      >
        <FolderOpen aria-hidden="true" className={margin ? 'size-10 text-text' : 'size-10 text-accent'} />
        <p className="text-lg font-semibold text-text">{margin ? 'Drop to open' : 'Drop a PDF to open it'}</p>
      </div>
    </div>
  )
}
