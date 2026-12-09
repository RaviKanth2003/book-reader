// F-016: the five color swatches of the two pills. Each is a button with its color's name
// (`aria-label`) in a 32 px click target around a 20 px round fill; the current color carries a
// Check icon, so color is never the only signal. In the "Highlight" pill a swatch makes the
// highlight in that color ("create"); in the selected-highlight pill it recolors it ("recolor").
// `aria-pressed` marks the current color in both.
import { Check } from 'lucide-react'
import { HIGHLIGHT_COLORS, type HighlightColor } from '../../../../shared/ipc'
import { COLOR_LABELS } from '../../lib/highlight-color'
import { swatchPressed } from '../../lib/swatch-pressed'

export interface ColorSwatchesProps {
  mode: 'create' | 'recolor'
  current: HighlightColor
  disabled?: boolean
  /** Shown as the tooltip of a disabled swatch. */
  disabledTitle?: string
  onPick(color: HighlightColor): void
}

export function ColorSwatches({ mode, current, disabled, disabledTitle, onPick }: ColorSwatchesProps): React.JSX.Element {
  return (
    <div role="group" aria-label="Highlight colors" className="flex items-center">
      {HIGHLIGHT_COLORS.map((color, i) => {
        const label = COLOR_LABELS[color]
        const key = String(i + 1)
        const title = disabled && disabledTitle !== undefined
          ? disabledTitle
          : mode === 'create'
            ? `Highlight in ${label} (${key})`
            : `${label} (${key})`
        return (
          <button
            key={color}
            type="button"
            aria-label={label}
            aria-pressed={swatchPressed(color, current)}
            title={title}
            disabled={disabled}
            className="flex size-8 cursor-pointer items-center justify-center rounded-pill disabled:cursor-default disabled:opacity-60"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onPick(color)}
          >
            <span
              className="flex size-5 items-center justify-center rounded-pill border border-border"
              style={{ backgroundColor: `var(--highlight-${color})` }}
            >
              {color === current && <Check aria-hidden="true" className="size-3 text-text" />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
