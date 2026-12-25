// The toolbar's reading-direction toggle (F-003, D12, D18): "Left to right" and "Right to
// left", the active one highlighted. A click changes the open book and saves the choice for it
// (F-021); no keyboard shortcut.
import { ArrowLeft, ArrowRight, type LucideIcon } from 'lucide-react'
import { warn } from '../../app-log'
import { Button } from '../../components/ui/button'
import type { ReadingDirection } from '../../lib/spreads'
import { readingDirectionStore, useReadingDirection } from '../../stores/reading-direction-store'
import { createDirectionSetter } from './set-book-direction'

const OPTIONS: ReadonlyArray<{ value: ReadingDirection; label: string; Icon: LucideIcon }> = [
  { value: 'ltr', label: 'Left to right', Icon: ArrowRight },
  { value: 'rtl', label: 'Right to left', Icon: ArrowLeft }
]

export const setBookDirection = createDirectionSetter({
  store: readingDirectionStore,
  save: (bookKey, direction) => window.bookReader.setBookDirection(bookKey, direction),
  warn
})

export function DirectionToggle(): React.JSX.Element {
  const direction = useReadingDirection((state) => state.direction)
  return (
    <div
      role="group"
      aria-label="Reading direction"
      className="flex shrink-0 items-center gap-1 rounded-md border border-border p-0.5"
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = value === direction
        return (
          <Button
            key={value}
            size="sm"
            variant={active ? 'selected' : 'ghost'}
            aria-pressed={active}
            title="Reading direction (remembered for this book)"
            onClick={() => setBookDirection(value)}
            // F-010 (spike R1, learner decision): below 800 px every toolbar icon button is 32 px.
            className="max-[800px]:px-2"
          >
            {/* Below 800 px an arrow replaces the words (F-022: one toolbar row at 640 px). */}
            <Icon aria-hidden="true" data-toolbar-icon="" className="hidden size-4 max-[800px]:block" />
            <span data-toolbar-word="" className="max-[800px]:sr-only">{label}</span>
          </Button>
        )
      })}
    </div>
  )
}
