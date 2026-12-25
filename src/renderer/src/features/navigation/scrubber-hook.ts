// F-038: the shown bar publishes how to read itself, for the test hook's scrubber().
import type { HookBox } from '../../../../shared/e2e'

export interface ScrubberSnapshot {
  visible: boolean
  /** In window CSS px. */
  trackBox: HookBox | null
  /** x and position: CSS px from the track's left edge. */
  marks: { kind: string; page: number; x: number }[]
  position: number
  preview: { page: number; label: string } | null
}

let reader: (() => ScrubberSnapshot) | null = null

export function publishScrubber(read: (() => ScrubberSnapshot) | null): void {
  reader = read
}

export function scrubberSnapshot(): ScrubberSnapshot {
  return reader?.() ?? { visible: false, trackBox: null, marks: [], position: 0, preview: null }
}
