// F-036: the meaning popup. A small, non-modal region near the selection: no scrim, no focus trap, no
// `modalOpen`; the page's keys keep working. It draws a result as text only (never as HTML).
// It is rendered right after the selection pill, so Tab goes from the pill's last button into it
// (Show more, Search the web, Close). `position: fixed` with viewport coordinates, measured before paint.
import { Search, TriangleAlert, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { MeaningResult } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { placeMeaningPopup, type MeaningPlacement } from '../../lib/meaning-placement'
import { visibleSenses } from '../../lib/meaning-view'
import { openBookStore } from '../../stores/open-book-store'
import { webSearch } from '../web-search'
import { zoomStore } from '../zoom'
import { meaning, meaningStore, useMeaning } from './index'

const MAX_WIDTH_PX = 360
const MAX_HEIGHT_PX = 320
const WINDOW_MARGIN_PX = 8

export interface MeaningPopupViewProps {
  /** The selection's text as looked up. */
  text: string
  result: MeaningResult
  expanded: boolean
  onShowMore(): void
  onSearch(): void
  onClose(): void
}

/** The region's name: the words of the text only (no markup characters or quotes in an attribute). */
const labelOf = (text: string): string => text.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim()

/** The card: everything inside the positioned wrapper. */
export function MeaningPopupView({ text, result, expanded, onShowMore, onSearch, onClose }: MeaningPopupViewProps): React.JSX.Element {
  const found = result.status === 'found' ? result : null
  const view = found === null ? null : visibleSenses(found.senses, expanded)
  return (
    <div
      role="region"
      aria-label={`Meaning of "${labelOf(text)}"`}
      aria-live="polite"
      data-testid="meaning-popup"
      className="relative flex max-h-[inherit] flex-col gap-2 overflow-y-auto rounded-md border border-border bg-surface p-3 pe-10 text-sm text-text shadow-page"
    >
      {found !== null && view !== null ? (
        <>
          <div className="flex flex-col gap-0.5">
            <span data-testid="meaning-headword" className="text-base font-semibold text-text">
              {found.headword}
            </span>
            {found.formOf === null ? null : (
              <span data-testid="meaning-form-of" className="text-muted">
                {`Form of "${found.formOf}"`}
              </span>
            )}
          </div>
          <ol className="flex list-decimal flex-col gap-2 ps-5">
            {view.shown.map((sense, i) => (
              <li key={i} data-testid="meaning-sense">
                <span data-testid="meaning-pos" className="block text-xs font-semibold text-muted [font-variant-caps:small-caps]">
                  {sense.pos}
                </span>
                <span data-testid="meaning-gloss" className="block">
                  {sense.gloss}
                </span>
                {sense.example === null ? null : (
                  <span data-testid="meaning-example" className="block text-muted italic">
                    {sense.example}
                  </span>
                )}
              </li>
            ))}
          </ol>
          {view.canExpand ? (
            <div>
              <Button variant="ghost" size="sm" onClick={onShowMore}>
                Show more
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="flex items-start gap-2">
          {result.status === 'none' ? (
            `No entry for "${text}" in the built-in dictionary.`
          ) : (
            <>
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
              The dictionary couldn't be read.
            </>
          )}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onSearch}>
          <Search aria-hidden="true" className="size-4 shrink-0" />
          Search the web
        </Button>
        {found === null ? null : (
          <span data-testid="meaning-credit" className="text-xs text-muted">
            WordNet
          </span>
        )}
      </div>
      <button
        type="button"
        aria-label="Close"
        title="Close"
        className="absolute end-1 top-1 inline-flex size-7 cursor-pointer items-center justify-center rounded-pill bg-surface-raised text-text transition-colors duration-(--duration-fast) ease-soft hover:bg-accent-soft"
        onClick={onClose}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

/** Closes the popup; with `returnFocus` the focus goes back to the pill's "Meaning" button. */
export function closeMeaning(returnFocus: boolean): void {
  meaning.close()
  if (returnFocus) document.querySelector<HTMLElement>('[data-meaning-button]')?.focus()
}

export function MeaningPopup(): React.JSX.Element | null {
  const open = useMeaning((state) => state.open)
  const text = useMeaning((state) => state.text)
  const result = useMeaning((state) => state.result)
  const anchor = useMeaning((state) => state.anchor)
  const expanded = useMeaning((state) => state.expanded)
  const wrapper = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<MeaningPlacement | null>(null)

  // Measured before paint, so the card is never seen at a wrong place.
  useLayoutEffect(() => {
    const card = wrapper.current?.firstElementChild
    if (!open || !(card instanceof HTMLElement)) return
    const win = { width: window.innerWidth, height: window.innerHeight }
    const cap = Math.min(MAX_HEIGHT_PX, win.height - 2 * WINDOW_MARGIN_PX)
    const borders = card.offsetHeight - card.clientHeight
    const size = { width: Math.min(MAX_WIDTH_PX, win.width - 2 * WINDOW_MARGIN_PX), height: Math.min(card.scrollHeight + borders, cap) }
    setPlace(placeMeaningPopup({ rects: anchor }, size, win))
    const { startedAt, shownMs } = meaningStore.getState()
    if (startedAt !== null && shownMs === null) meaningStore.getState().markShown(performance.now() - startedAt)
  }, [open, result, expanded, anchor, text])

  // Closes on a click away, a page turn, a resize or a zoom (Escape: use-highlight-input).
  useLayoutEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (wrapper.current?.contains(target) === true || target.closest('[data-meaning-button]') !== null) return
      meaning.close()
    }
    const onResize = (): void => meaning.close()
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('resize', onResize)
    const stopZoom = zoomStore.subscribe((now, before) => {
      if (now.zoom !== before.zoom || now.effectivePercent !== before.effectivePercent) meaning.close()
    })
    const stopPage = openBookStore.subscribe((now, before) => {
      if (now.book?.currentPage !== before.book?.currentPage) meaning.close()
    })
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('resize', onResize)
      stopZoom()
      stopPage()
    }
  }, [open])

  if (!open || result === null) return null
  const cap = Math.min(MAX_HEIGHT_PX, window.innerHeight - 2 * WINDOW_MARGIN_PX)
  return (
    <div
      ref={wrapper}
      className="fixed z-30 motion-safe:animate-fade-in"
      style={{
        left: `${place?.left ?? 0}px`,
        top: `${place?.top ?? 0}px`,
        width: `${Math.min(MAX_WIDTH_PX, window.innerWidth - 2 * WINDOW_MARGIN_PX)}px`,
        maxHeight: `${Math.min(cap, place?.maxHeight ?? cap)}px`,
        visibility: place === null ? 'hidden' : 'visible'
      }}
    >
      <MeaningPopupView
        text={text}
        result={result}
        expanded={expanded}
        onShowMore={() => meaningStore.getState().expand()}
        onSearch={() => {
          webSearch.run(text).catch(() => undefined)
          meaning.close()
        }}
        onClose={() => closeMeaning(true)}
      />
    </div>
  )
}
