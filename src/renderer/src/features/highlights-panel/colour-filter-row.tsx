// F-048: the five colour buttons above the panel's list, each a toggle, in F-016's swatch look, and
// the line naming F-047's keys under them.
import { Check } from 'lucide-react'
import { HIGHLIGHT_COLORS, type HighlightColor } from '../../../../shared/ipc'
import { COLOR_LABELS } from '../../lib/highlight-color'

/** F-063: the line naming F-047's keys, at the right of the buttons. */
export const MARGIN_KEYS_HINT = 'J / K to move'

interface ColourFilterRowProps {
  pressed: ReadonlySet<HighlightColor>
  onToggle(colour: HighlightColor): void
}

export function ColourFilterRow({ pressed, onToggle }: ColourFilterRowProps): React.JSX.Element {
  return (
    <div data-colour-row="" className="flex shrink-0 flex-col gap-1 border-b border-border px-4 py-2">
      <div data-testid="panel-colours" role="group" aria-label="Filter by color" className="flex items-center gap-2">
        {HIGHLIGHT_COLORS.map((colour) => {
          const on = pressed.has(colour)
          const label = `Show only ${COLOR_LABELS[colour]} highlights`
          return (
            <button
              key={colour}
              type="button"
              data-colour=""
              aria-label={label}
              aria-pressed={on}
              title={label}
              className={`flex size-7 cursor-pointer items-center justify-center rounded-pill ${on ? 'ring-2 ring-accent' : ''}`}
              onClick={() => onToggle(colour)}
            >
              <span
                className="flex size-5 items-center justify-center rounded-pill border border-border"
                style={{ backgroundColor: `var(--highlight-${colour})` }}
              >
                {on && <Check aria-hidden="true" className="size-3 text-text" />}
              </span>
            </button>
          )
        })}
      </div>
      <p data-testid="panel-keys" className="text-xs text-muted">
        {MARGIN_KEYS_HINT}
      </p>
    </div>
  )
}
