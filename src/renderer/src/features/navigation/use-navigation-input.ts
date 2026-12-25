// The window-wide keyboard and wheel input for navigation, scrolling and zoom (F-004's Input map,
// as F-006 extends it). The decisions are in lib/input-map.ts; this hook only listens, applies
// the rate limit and the wheel accumulators, and calls back.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { decideKey, decideWheel, type InputContext, type InputDecision } from '../../lib/input-map'
import { createRateLimiter, type FocusKind, type MoveAction } from '../../lib/navigation'
import { createWheelAccumulator, type Overflow } from '../../lib/zoom'
import { readingDirectionStore } from '../../stores/reading-direction-store'
import { modalStore, zoomStore } from '../zoom'

export interface NavigationInputOptions {
  /** A book is shown, not loading, and the current spread is known. */
  enabled: boolean
  /** F-006: whether the shown spread overflows the reading area, per axis. */
  overflow: Overflow
  /** F-006: the reading area's client size (the 10 % key scroll steps). */
  area: { width: number; height: number }
  /** Ctrl+G. */
  onGoTo(): void
  go(action: MoveAction): void
  /** F-006: scrolls the reading area by this many CSS px. */
  scrollBy(dx: number, dy: number): void
}

/** What has focus, for the Input map's focus rules. */
export function focusKindOf(target: EventTarget | null): FocusKind {
  if (!(target instanceof HTMLElement)) return 'other'
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return 'text'
  if (target.isContentEditable) return 'text'
  if (target instanceof HTMLButtonElement) return 'button'
  return 'other'
}

/** The wheel accumulators' settings (spec: a step per 100 px, the total restarts after 300 ms). */
const ACCUMULATOR = { threshold: 100, resetMs: 300 }

/**
 * One `keydown` and one `wheel` listener on `window` for as long as the component is mounted.
 * Wheel paging and held-down (repeat) keys share one limit of one spread change per 200 ms;
 * separate presses are not limited. The wheel pages and zooms by accumulated delta. Ctrl+O
 * belongs to app-events (F-001), so it is ignored here. While `modalOpen` is true, the keys and
 * the wheel do nothing (lib/input-map.ts).
 */
export function useNavigationInput(options: NavigationInputOptions): void {
  // The listeners are added once; they read the latest options through this ref.
  const latest = useRef(options)
  useLayoutEffect(() => {
    latest.current = options
  })

  useEffect(() => {
    const limiter = createRateLimiter()
    const pageWheel = createWheelAccumulator(ACCUMULATOR)
    const zoomWheel = createWheelAccumulator(ACCUMULATOR)

    const context = (): InputContext => {
      const { enabled, overflow, area } = latest.current
      return {
        enabled,
        modalOpen: modalStore.getState().modalOpen,
        direction: readingDirectionStore.getState().direction,
        overflow,
        area
      }
    }

    const apply = (decision: InputDecision, event: Event, repeat: boolean): void => {
      const { onGoTo, go, scrollBy } = latest.current
      switch (decision.kind) {
        case 'none':
          if (decision.prevent) event.preventDefault()
          return
        case 'goto':
          event.preventDefault()
          onGoTo()
          return
        case 'zoom':
          event.preventDefault()
          if (decision.action === 'fit-spread') zoomStore.getState().setZoom({ mode: 'fit-spread' })
          else zoomStore.getState().zoomStep(decision.action)
          return
        case 'scroll':
          event.preventDefault()
          scrollBy(decision.dx, decision.dy)
          return
        case 'move':
          event.preventDefault()
          if (repeat && !limiter.allow(performance.now())) return
          go(decision.action)
          return
        case 'zoom-delta': {
          event.preventDefault()
          const step = zoomWheel.push(decision.deltaPx)
          if (step !== 0) zoomStore.getState().zoomStep(step < 0 ? 'in' : 'out')
          return
        }
        case 'page-delta': {
          event.preventDefault()
          const step = pageWheel.push(decision.deltaPx)
          if (step === 0 || !limiter.allow(performance.now())) return
          go(step > 0 ? 'next' : 'previous')
          return
        }
      }
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      const focus = focusKindOf(event.target)
      const ctx = context()
      // A focused button keeps Enter (its click), but a held Enter is rate-limited like a held
      // key (F-004's limit; F-006 backlog item 2): a refused repeat is prevented, which stops
      // Chromium's repeated click. The first press counts towards the limit too, so the hold's
      // first repeat can't follow it at once.
      if (event.key === 'Enter' && focus === 'button' && ctx.enabled && !ctx.modalOpen) {
        const allowed = limiter.allow(performance.now())
        if (event.repeat && !allowed) event.preventDefault()
        return
      }
      apply(decideKey(event, focus, ctx), event, event.repeat)
    }

    const onWheel = (event: WheelEvent): void => {
      apply(decideWheel(event, context()), event, true)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('wheel', onWheel)
    }
  }, [])
}
