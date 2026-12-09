// F-016: whether a color swatch is announced as the current one (`aria-pressed`). Both pills
// say it, so a screen reader hears the highlight's (or the default) color in either mode.
import type { HighlightColor } from '../../../shared/ipc'

export function swatchPressed(color: HighlightColor, current: HighlightColor): boolean {
  return color === current
}
