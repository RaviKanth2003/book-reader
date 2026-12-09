// F-032: the reading area's visible part, read 100 ms after the last scroll, zoom, pan, resize,
// dpr change or turn. One debounce for all of them: a held key, Ctrl + wheel or a pan-drag gives
// one settled view, at the end. The detail canvases draw from it.

import { useEffect, useState, type RefObject } from 'react'
import { DETAIL_SETTLE_MS, type Rect } from '../../lib/detail-region'

export interface SettledView {
  /** The reading area's client box in content (scroll) px. */
  visibleArea: Rect
  /** Grows with every settle. */
  seq: number
}

interface SettledState extends SettledView {
  trigger: string
}

/**
 * `trigger` holds everything but the scroll position that changes what is visible (spread, content
 * size, area size, dpr); a change of it, or a scroll event, restarts the timer. Null while not
 * `enabled` and from a trigger change until the next settle, so nothing is drawn from a view that
 * belongs to an earlier layout.
 */
export function useSettledView(
  areaRef: RefObject<HTMLDivElement | null>,
  deps: { enabled: boolean; trigger: string }
): SettledView | null {
  const { enabled, trigger } = deps
  const [settled, setSettled] = useState<SettledState | null>(null)

  useEffect(() => {
    const element = areaRef.current
    if (!enabled || element === null) return
    let timer: ReturnType<typeof setTimeout> | null = null
    const fire = (): void => {
      timer = null
      const visibleArea: Rect = {
        x: element.scrollLeft,
        y: element.scrollTop,
        width: element.clientWidth,
        height: element.clientHeight
      }
      setSettled((previous) => ({ trigger, visibleArea, seq: (previous?.seq ?? 0) + 1 }))
    }
    const restart = (): void => {
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(fire, DETAIL_SETTLE_MS)
    }
    restart()
    element.addEventListener('scroll', restart, { passive: true })
    return () => {
      element.removeEventListener('scroll', restart)
      if (timer !== null) clearTimeout(timer)
    }
  }, [areaRef, enabled, trigger])

  if (!enabled || settled === null || settled.trigger !== trigger) return null
  return settled
}
