// F-061: the rail's View menu: every view choice of the toolbar. It stays open after a choice,
// except Fullscreen. While open it holds `modalOpen` (owner 'menu'), so the page keys do nothing
// and a fullscreen rail stays.
import { Minus, Plus, SlidersHorizontal } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import { useStore } from 'zustand'
import { Menu } from '../../components/ui/menu'
import { fullscreenStore } from '../../stores/fullscreen-store'
import { useReadingDirection } from '../../stores/reading-direction-store'
import { setBookDirection } from '../book-spread/direction-toggle'
import { fullscreenActions } from '../fullscreen/actions'
import { useSettingsPanel } from '../settings'
import { settingsStore } from '../themes'
import { THEME_OPTIONS, useThemeChoice } from '../themes/theme-control'
import { modalStore, zoomStore } from '../zoom'
import { percentTitle, useZoomState } from '../zoom/zoom-control'
import { RailButton } from './rail-button'

function Choices({
  label,
  note,
  options
}: {
  label: string
  note?: string
  options: ReadonlyArray<{ name: string; pressed: boolean; disabled?: boolean; title?: string; choose(): void }>
}): React.JSX.Element {
  return (
    <div data-menu-section="">
      <span data-menu-label="">
        {label}
        {note !== undefined && <span data-numbers="">{` · ${note}`}</span>}
      </span>
      <div role="group" aria-label={label} data-menu-segments="">
        {options.map(({ name, pressed, disabled, title, choose }) => (
          <button key={name} type="button" aria-pressed={pressed} disabled={disabled} title={title} onClick={choose}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

function ViewControls({ onClose }: { onClose(): void }): React.JSX.Element {
  const { mode, percent, canStep } = useZoomState()
  const { theme, until } = useThemeChoice()
  const direction = useReadingDirection((state) => state.direction)
  const fullscreen = useStore(fullscreenStore, (state) => state.fullscreen)
  const enabled = percent !== null

  return (
    <>
      <div role="group" aria-label="Zoom" data-menu-zoom="">
        <span>Zoom</span>
        <button type="button" aria-label="Zoom out" title="Zoom out (Ctrl+-)" disabled={!canStep('out')} onClick={() => zoomStore.getState().zoomStep('out')}>
          <Minus aria-hidden="true" className="size-5" />
        </button>
        <span data-numbers="" title={percentTitle(mode, percent)}>
          {enabled ? `${percent}%` : ''}
        </span>
        <button type="button" aria-label="Zoom in" title="Zoom in (Ctrl+=)" disabled={!canStep('in')} onClick={() => zoomStore.getState().zoomStep('in')}>
          <Plus aria-hidden="true" className="size-5" />
        </button>
      </div>
      <Choices
        label="Fit"
        options={(['fit-spread', 'fit-width'] as const).map((fit) => ({
          name: fit === 'fit-spread' ? 'Fit spread' : 'Fit width',
          pressed: enabled && mode === fit,
          disabled: !enabled,
          title: fit === 'fit-spread' ? 'Fit spread (Ctrl+0)' : 'Fit width',
          choose: () => zoomStore.getState().setZoom({ mode: fit })
        }))}
      />
      <Choices
        label="Theme"
        note={until === null ? undefined : `until ${until}`}
        options={THEME_OPTIONS.map(({ value, label }) => ({
          name: label,
          pressed: value === theme,
          choose: () => void settingsStore.getState().pickTheme(value)
        }))}
      />
      <Choices
        label="Reading direction"
        options={(['ltr', 'rtl'] as const).map((value) => ({
          name: value === 'ltr' ? 'Left to right' : 'Right to left',
          pressed: value === direction,
          title: 'Reading direction (remembered for this book)',
          choose: () => setBookDirection(value)
        }))}
      />
      <button
        type="button"
        data-menu-action=""
        aria-keyshortcuts="F11"
        onClick={() => {
          onClose()
          fullscreenActions.toggle()
        }}
      >
        <span>{fullscreen ? 'Leave fullscreen' : 'Fullscreen'}</span>
        <span data-numbers="">F11</span>
      </button>
    </>
  )
}

export function ViewMenu(): React.JSX.Element {
  const [open, setOpen] = useState(false)
  // Settings (Ctrl+,) takes over: close, and leave the focus to the dialog.
  const settingsOpen = useSettingsPanel((state) => state.open)
  if (settingsOpen && open) setOpen(false)
  useLayoutEffect(() => {
    if (!open) return
    modalStore.getState().setModalOpen(true, 'menu')
    return () => modalStore.getState().setModalOpen(false, 'menu')
  }, [open])

  return (
    <Menu
      label="View"
      open={open}
      onOpenChange={setOpen}
      panelTestId="view-menu"
      panelClassName="view-menu"
      button={(props) => <RailButton name="View" Icon={SlidersHorizontal} {...props} />}
    >
      <ViewControls onClose={() => setOpen(false)} />
    </Menu>
  )
}
