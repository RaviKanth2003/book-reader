// F-037: "Back to page xii", beside the page indicator at the reading-start side. Only rendered
// when there is a Back target.
import { Undo2 } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { backLabel } from '../../lib/jump-history'

export interface BackButtonProps {
  /** The page label as the indicator shows it (or the number). */
  label: string
  onBack(): void
  /** F-059: `secondary` on the Margin bar. */
  variant?: 'ghost' | 'secondary'
}

export function BackButton({ label, onBack, variant = 'ghost' }: BackButtonProps): React.JSX.Element {
  return (
    <Button
      variant={variant}
      size="sm"
      title={`Back to page ${label} (Alt+Left)`}
      aria-keyshortcuts="Alt+ArrowLeft"
      onClick={onBack}
      // Only the fill fades: the global focus ring must show at once, not blend in with the hover fade.
      style={{ transitionProperty: 'background-color' }}
      className="pointer-events-auto whitespace-nowrap"
    >
      <Undo2 aria-hidden className="size-4" />
      {`Back to page ${backLabel(label)}`}
    </Button>
  )
}
