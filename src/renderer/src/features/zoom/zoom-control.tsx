// The zoom as its controls show it (F-006): the state for the View menu and the percent's tooltip.
import { nextZoomStep, type ZoomMode } from '../../lib/zoom'
import { useOpenBook } from '../../stores/open-book-store'
import { useZoom } from './index'

const FIT_LABEL = { 'fit-spread': 'Fit spread', 'fit-width': 'Fit width' } as const

/** The percent's tooltip. Zoomed in, the arrows and the wheel scroll; it says which keys still turn pages. */
export function percentTitle(mode: ZoomMode, percent: number | null): string | undefined {
  if (percent === null) return undefined
  if (mode === 'percent') return `Zoom · ${percent}% · PageUp/PageDown turn pages`
  if (mode === 'fit-width') return `${FIT_LABEL[mode]} · ${percent}% · PageUp/PageDown turn pages`
  return `${FIT_LABEL[mode]} · ${percent}%`
}

/** The zoom as its controls show it (F-061's View menu). */
export function useZoomState() {
  const zoom = useZoom((state) => state.zoom)
  const effectivePercent = useZoom((state) => state.effectivePercent)
  const shown = useOpenBook((state) => state.document !== null && state.loading === null)
  const percent = shown ? effectivePercent : null
  const enabled = percent !== null
  // A step starts from the chosen percent, or in a fit mode from the effective one (zoom-store).
  const from = zoom.mode === 'percent' ? zoom.percent : percent
  const canStep = (direction: 'in' | 'out'): boolean =>
    enabled && from !== null && nextZoomStep(from, direction) !== null
  return { zoom, mode: zoom.mode, percent, enabled, canStep }
}

