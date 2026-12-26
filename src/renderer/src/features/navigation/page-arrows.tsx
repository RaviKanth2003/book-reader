// "Previous spread" and "Next spread" (F-004): 44 px round buttons at the ends of the bottom bar
// (F-059), around `children`, so they never cover a page. Their sides follow the reading
// direction; each is disabled at its end of the book.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { IconButton } from '../../components/ui/icon-button'
import type { ReadingDirection } from '../../lib/spreads'

type Which = 'previous' | 'next'

export interface PageArrowsProps {
  direction: ReadingDirection
  previousDisabled: boolean
  nextDisabled: boolean
  onPrevious(): void
  onNext(): void
  children?: React.ReactNode
}

const ICON = { 'aria-hidden': true, className: 'size-7' } as const

export function PageArrows({
  direction,
  previousDisabled,
  nextDisabled,
  onPrevious,
  onNext,
  children
}: PageArrowsProps): React.JSX.Element {
  const previousRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  /** The arrow that had focus, kept while its blur came from being disabled. */
  const lastFocused = useRef<Which | null>(null)

  // Focus hand-over (AC-7): when the focused arrow becomes disabled, focus the other one, so a
  // keyboard reader isn't dropped onto the page. This runs right after the commit, before
  // Chromium moves focus off the disabled button; the `lastFocused` fallback covers the case
  // where it already has.
  useLayoutEffect(() => {
    const active = document.activeElement
    const lost = (which: Which, button: HTMLButtonElement | null): boolean =>
      (button !== null && active === button) ||
      ((active === null || active === document.body) && lastFocused.current === which)
    if (nextDisabled && !previousDisabled && lost('next', nextRef.current)) {
      previousRef.current?.focus()
    } else if (previousDisabled && !nextDisabled && lost('previous', previousRef.current)) {
      nextRef.current?.focus()
    }
  }, [previousDisabled, nextDisabled])

  const rememberFocus = (event: React.FocusEvent<HTMLButtonElement>): void => {
    lastFocused.current = event.currentTarget === nextRef.current ? 'next' : 'previous'
  }
  const forgetFocus = (event: React.FocusEvent<HTMLButtonElement>): void => {
    // Focus left on purpose (a click elsewhere, Tab): forget it. A blur caused by becoming
    // disabled keeps it for the hand-over above.
    if (!event.currentTarget.disabled) lastFocused.current = null
  }

  const ltr = direction === 'ltr'
  const previous = (
    <IconButton
      ref={previousRef}
      label="Previous spread"
      shortcut={ltr ? '←' : '→'}
      size="lg"
      disabled={previousDisabled}
      onClick={onPrevious}
      className="size-11!"
      onFocus={rememberFocus}
      onBlur={forgetFocus}
    >
      {ltr ? <ChevronLeft {...ICON} /> : <ChevronRight {...ICON} />}
    </IconButton>
  )
  const next = (
    <IconButton
      ref={nextRef}
      label="Next spread"
      shortcut={ltr ? '→' : '←'}
      size="lg"
      disabled={nextDisabled}
      onClick={onNext}
      className="size-11!"
      onFocus={rememberFocus}
      onBlur={forgetFocus}
    >
      {ltr ? <ChevronRight {...ICON} /> : <ChevronLeft {...ICON} />}
    </IconButton>
  )
  return (
    <>
      {previous}
      {children}
      {next}
    </>
  )
}
