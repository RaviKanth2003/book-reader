// F-016: how a stored `color` and `note` are shown. Stored values can be anything (older files,
// hand edits), so these narrow them: unknown color -> Sunny, invalid note -> none. Pure.
import { HIGHLIGHT_COLORS, type Highlight, type HighlightColor } from '../../../shared/ipc'

export const MAX_NOTE_LENGTH = 2000

export const COLOR_LABELS: Record<HighlightColor, string> = {
  sunny: 'Sunny',
  mint: 'Mint',
  sky: 'Sky',
  pink: 'Pink',
  lavender: 'Lavender'
}

export function colorLabel(color: HighlightColor): string {
  return COLOR_LABELS[color]
}

export function displayColor(highlight: Pick<Highlight, 'color'>): HighlightColor {
  const color = highlight.color
  return HIGHLIGHT_COLORS.find((c) => c === color) ?? 'sunny'
}

export function displayNote(highlight: Pick<Highlight, 'note'>): string | null {
  const note = highlight.note
  return typeof note === 'string' && note.length >= 1 && note.length <= MAX_NOTE_LENGTH ? note : null
}

/** '1'..'5' -> the color with that place in the swatch row. */
export function colorOfDigit(key: string): HighlightColor | null {
  return /^[1-5]$/.test(key) ? HIGHLIGHT_COLORS[Number(key) - 1]! : null
}
