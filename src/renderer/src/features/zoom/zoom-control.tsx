// The toolbar's "Zoom" group (F-006): Zoom out, the effective percent, Zoom in, then the
// "Fit spread" / "Fit width" toggle. Icon-only buttons with an aria-label and a tooltip that
// names the shortcut; the active fit mode is highlighted, neither at a percent. Until a spread is
// laid out (no book, a book loading, its page sizes not read yet) the group is off: every button
// disabled, no mode highlighted, the percent blank. The percent's width is fixed, so the toolbar
// never shifts.
import { Columns2, Minus, MoveHorizontal, Plus, type LucideIcon } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { nextZoomStep } from '../../lib/zoom'
import { useOpenBook } from '../../stores/open-book-store'
import { useZoom, zoomStore } from './index'

interface ZoomButtonProps {
  label: string
  shortcut?: string
  Icon: LucideIcon
  disabled: boolean
  pressed?: boolean
  onClick(): void
}

function ZoomButton({ label, shortcut, Icon, disabled, pressed, onClick }: ZoomButtonProps): React.JSX.Element {
  return (
    <Button
      size="sm"
      variant={pressed === true ? 'selected' : 'ghost'}
      aria-pressed={pressed}
      aria-label={label}
      title={shortcut === undefined ? label : `${label} (${shortcut})`}
      disabled={disabled}
      onClick={onClick}
      // F-010 (spike R1, learner decision): below 800 px every toolbar icon button is 32 px.
      className="max-[800px]:px-2"
    >
      <Icon aria-hidden="true" className="size-4" />
    </Button>
  )
}

const FIT_LABEL = { 'fit-spread': 'Fit spread', 'fit-width': 'Fit width' } as const

/** The zoom as its controls show it (the toolbar, and F-061's View menu). */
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

export function ZoomControl(): React.JSX.Element {
  const { zoom, percent, enabled, canStep } = useZoomState()

  // Zoomed in, the arrows and the wheel scroll; the title says which keys still turn pages.
  const percentTitle =
    percent === null
      ? undefined
      : zoom.mode === 'percent'
        ? `Zoom · ${percent}% · PageUp/PageDown turn pages`
        : zoom.mode === 'fit-width'
          ? `${FIT_LABEL[zoom.mode]} · ${percent}% · PageUp/PageDown turn pages`
          : `${FIT_LABEL[zoom.mode]} · ${percent}%`

  return (
    <div
      role="group"
      aria-label="Zoom"
      className="flex shrink-0 items-center gap-1 rounded-md border border-border p-0.5"
    >
      <ZoomButton
        label="Zoom out"
        shortcut="Ctrl+-"
        Icon={Minus}
        disabled={!canStep('out')}
        onClick={() => zoomStore.getState().zoomStep('out')}
      />
      <span title={percentTitle} data-numbers="" className="w-12 text-center text-sm text-text tabular-nums">
        {percent === null ? '' : `${percent}%`}
      </span>
      <ZoomButton
        label="Zoom in"
        shortcut="Ctrl+="
        Icon={Plus}
        disabled={!canStep('in')}
        onClick={() => zoomStore.getState().zoomStep('in')}
      />
      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />
      <ZoomButton
        label="Fit spread"
        shortcut="Ctrl+0"
        Icon={Columns2}
        disabled={!enabled}
        pressed={enabled && zoom.mode === 'fit-spread'}
        onClick={() => zoomStore.getState().setZoom({ mode: 'fit-spread' })}
      />
      <ZoomButton
        label="Fit width"
        Icon={MoveHorizontal}
        disabled={!enabled}
        pressed={enabled && zoom.mode === 'fit-width'}
        onClick={() => zoomStore.getState().setZoom({ mode: 'fit-width' })}
      />
    </div>
  )
}
