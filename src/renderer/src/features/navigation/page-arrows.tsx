// "Previous spread" and "Next spread" (F-004): 56 px round buttons centered in the 80 px strips
// beside the reading area (F-003), so they never cover a page. Their sides follow the reading
// direction; each is disabled at its end of the book. F-059: on the Margin bottom bar they are
// 44 px and stand at its ends, around `children`.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { IconButton } from '../../components/ui/icon-button'
import type { ReadingDirection } from '../../lib/spreads'
import { useControls } from '../../stores/fullscreen-store'
import { isNarrowWindow, subscribeNarrowWindow } from '../../stores/panel-store'
import { usePanel } from '../highlights-panel'

type Which = 'previous' | 'next'

export interface PageArrowsProps {
  direction: ReadingDirection
  previousDisabled: boolean
  nextDisabled: boolean
  onPrevious(): void
  onNext(): void
  /** F-059: the bar variant: the two buttons around `children`, with no strips. */
  bar?: boolean
  children?: React.ReactNode
}

const ICON = { 'aria-hidden': true, className: 'size-7' } as const

/** Semi-transparent until hovered or focused. */
const ARROW_CLASSES =
  'opacity-70 enabled:hover:opacity-100 focus-visible:opacity-100 disabled:opacity-30'

export function PageArrows({
  direction,
  previousDisabled,
  nextDisabled,
  onPrevious,
  onNext,
  bar = false,
  children
}: PageArrowsProps): React.JSX.Element {
  // A narrow window shows a side panel over the page: the big arrows would sit on top of it (ADV-07).
  // F-041: while reading fullscreen, each strip fades with its arrow and takes no click itself.
  const shown = useControls((state) => state.shown)
  const panelOpen = usePanel((state) => state.sidePanel !== 'none')
  const narrow = useSyncExternalStore(subscribeNarrowWindow, isNarrowWindow)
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

  // The bar always has both arrows: it covers no page.
  if (panelOpen && narrow && !bar) return <></>
  const ltr = direction === 'ltr'
  const strip = 'absolute top-0 bottom-12 flex w-20 items-center justify-center'
  const classes = bar ? 'size-11!' : ARROW_CLASSES
  const previous = (
    <IconButton
      ref={previousRef}
      label="Previous spread"
      shortcut={ltr ? '←' : '→'}
      size="lg"
      disabled={previousDisabled}
      onClick={onPrevious}
      className={classes}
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
      className={classes}
      onFocus={rememberFocus}
      onBlur={forgetFocus}
    >
      {ltr ? <ChevronRight {...ICON} /> : <ChevronLeft {...ICON} />}
    </IconButton>
  )
  if (bar) {
    return (
      <>
        {previous}
        {children}
        {next}
      </>
    )
  }
  return (
    <>
      <div data-overlay="arrowStart" data-shown={shown.arrowStart} className={`${strip} ${ltr ? 'left-0' : 'right-0'}`}>
        {previous}
      </div>
      <div data-overlay="arrowEnd" data-shown={shown.arrowEnd} className={`${strip} ${ltr ? 'right-0' : 'left-0'}`}>
        {next}
      </div>
    </>
  )
}
