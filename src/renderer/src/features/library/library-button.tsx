// The toolbar's Library button (F-011): right after Open; pressed while the library is shown. With
// no book open the library is the screen, so it shows as pressed and a click does nothing.
import { Library } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { libraryButtonRef, toggleLibrary, useLibrary } from './index'

export function LibraryButton(): React.JSX.Element {
  const shown = useLibrary((state) => state.shown)
  return (
    <Button
      ref={(element) => {
        libraryButtonRef.current = element
      }}
      variant={shown ? 'selected' : 'secondary'}
      size="sm"
      aria-pressed={shown}
      aria-label="Library (Ctrl+L)"
      aria-keyshortcuts="Control+L"
      title="Library (Ctrl+L)"
      // 'selected' has no border: the same 1 px as a transparent border, so the width stays.
      className={shown ? 'border border-transparent max-[800px]:px-2' : 'max-[800px]:px-2'}
      onClick={toggleLibrary}
    >
      <Library aria-hidden="true" className="size-4" />
      {/* Below 800 px only the icon shows, like Open (room for the toolbar's other controls). */}
      <span className="max-[800px]:sr-only">Library</span>
    </Button>
  )
}
