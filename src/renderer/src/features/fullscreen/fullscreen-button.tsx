// F-041: the toolbar's fullscreen button, on every screen.
import { Maximize, Minimize } from 'lucide-react'
import { useStore } from 'zustand'
import { IconButton } from '../../components/ui/icon-button'
import { fullscreenStore } from '../../stores/fullscreen-store'
import { fullscreenActions } from './actions'

export function FullscreenButton(): React.JSX.Element {
  const fullscreen = useStore(fullscreenStore, (state) => state.fullscreen)
  const Icon = fullscreen ? Minimize : Maximize
  return (
    <IconButton
      label={fullscreen ? 'Leave fullscreen (F11)' : 'Fullscreen (F11)'}
      aria-keyshortcuts="F11"
      aria-pressed={fullscreen}
      className="size-8!"
      onClick={fullscreenActions.toggle}
    >
      <Icon aria-hidden="true" className="size-5" />
    </IconButton>
  )
}
