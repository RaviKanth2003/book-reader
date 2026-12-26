// F-041: while fullscreen with a book shown ("reading"), shows a control at once when it is wanted
// (lib/fullscreen) and hides it 1,500 ms after it stops being wanted. It follows the stores, the
// pointer and keyboard focus directly, so a pointer move renders nothing unless a control changes.
import { useEffect } from 'react'
import {
  controlsShown,
  HIDE_AFTER_MS,
  pointerZones,
  railZone,
  type Control,
  type ControlsShown
} from '../../lib/fullscreen'
import { controlsStore, fullscreenStore } from '../../stores/fullscreen-store'
import { openBookStore } from '../../stores/open-book-store'
import { readingDirectionStore } from '../../stores/reading-direction-store'
import { highlightsStore } from '../highlights'
import { panelStore } from '../highlights-panel'
import { libraryStore } from '../library'
import { meaningStore } from '../meaning'
import { searchStore } from '../search'
import { settingsPanelStore } from '../settings'
import { settingsScreenShown } from '../settings/screen'
import { settingsStore } from '../themes'
import { modalStore } from '../zoom'

const CONTROLS: readonly Control[] = ['toolbar', 'indicator', 'arrowStart', 'arrowEnd']

const isReading = (): boolean => {
  const { book, document, loading } = openBookStore.getState()
  return (
    fullscreenStore.getState().fullscreen &&
    book !== null &&
    document !== null &&
    loading === null &&
    !libraryStore.getState().shown &&
    !settingsScreenShown() // F-064: the book is not shown, so the rail stays
  )
}

const somethingOpen = (): boolean =>
  controlsStore.getState().goToOpen ||
  searchStore.getState().open ||
  panelStore.getState().sidePanel !== 'none' ||
  meaningStore.getState().open ||
  highlightsStore.getState().editingNoteId !== null ||
  modalStore.getState().isModalOpenExcept('library')

/** The overlaid control that holds `element`, or null. */
const controlOf = (element: Element | null): Control | null =>
  (element?.closest('[data-overlay]')?.getAttribute('data-overlay') as Control | undefined) ?? null

function startControls(): () => void {
  let point: { x: number; y: number } | null = null
  let focused: Control | null = null
  /** The control that has the focus from a mouse click, until the focus leaves it. */
  let clicked: Element | null = null
  let wasOpen = somethingOpen()
  let flashSeq = controlsStore.getState().flashSeq
  let wanted: ControlsShown = { ...controlsStore.getState().shown }
  const timers = new Map<Control, number>()

  const show = (control: Control, on: boolean): void => {
    const { shown } = controlsStore.getState()
    if (shown[control] !== on) controlsStore.setState({ shown: { ...shown, [control]: on } })
  }
  const stopTimer = (control: Control): void => {
    window.clearTimeout(timers.get(control))
    timers.delete(control)
  }
  const hideLater = (control: Control): void => {
    stopTimer(control)
    timers.set(
      control,
      window.setTimeout(() => {
        timers.delete(control)
        show(control, false)
      }, HIDE_AFTER_MS)
    )
  }

  const update = (): void => {
    const reading = isReading()
    // The zones only matter while reading. Measuring at other times would lay the whole page out on
    // every store change, in the middle of a look switch too (F-064: Margin drawn within 200 ms).
    const area = (reading ? document.querySelector('main')?.getBoundingClientRect() : undefined) ?? {
      left: 0,
      right: window.innerWidth
    }
    const zones = pointerZones(point, window.innerHeight, area)
    const open = somethingOpen()
    // The last open thing closed: whatever it gave the focus back to would stay over the page for
    // good, so the page takes it. After the close handler, which focuses that control.
    if (wasOpen && !open && reading) window.setTimeout(leaveControl, 0)
    wasOpen = open

    const started = reading && !controlsStore.getState().reading
    // The click that started reading (the fullscreen button) must not leave its focus behind.
    if (started) window.setTimeout(leaveClicked, 0)
    const next = controlsShown({
      reading,
      zones,
      // F-061: the rail is shown from the left edge.
      railZone: railZone(point),
      focused,
      somethingOpen: open,
      direction: readingDirectionStore.getState().direction
    })
    const previous = wanted
    wanted = next
    const state = controlsStore.getState()
    if (state.reading !== reading || state.bottomZone !== zones.bottom) {
      controlsStore.setState({ reading, bottomZone: zones.bottom })
    }
    for (const control of CONTROLS) {
      if (next[control]) {
        stopTimer(control)
        show(control, true)
      } else if (started || previous[control]) {
        hideLater(control)
      }
    }
    const seq = controlsStore.getState().flashSeq
    if (seq !== flashSeq) {
      flashSeq = seq
      if (reading) {
        show('indicator', true)
        if (!next.indicator) hideLater('indicator')
      }
    }
  }

  function leaveControl(): void {
    const active = document.activeElement
    if (isReading() && active instanceof HTMLElement && controlOf(active) !== null) active.blur()
  }

  function leaveClicked(): void {
    if (clicked !== null && clicked === document.activeElement) leaveControl()
  }

  // While reading, a mouse click on a control gives the focus to the page: a button that kept it
  // would become :focus-visible at the next key and stay over the page. A click made by a key has
  // detail 0, and a text box or something the click opened keeps the focus.
  const onClick = (event: MouseEvent): void => {
    const active = document.activeElement
    if (event.detail === 0 || active === null || active instanceof HTMLInputElement) return
    if (controlOf(active) === null) return
    // The path, not the target: an icon the click replaced is no longer inside its button. The
    // focused control need not be the clicked one: a page arrow that reaches its end hands over.
    if (!event.composedPath().some((node) => node instanceof Element && node.hasAttribute('data-overlay'))) return
    clicked = active
    if (isReading()) leaveControl()
  }

  /** Keyboard focus is focus the reader can see: a control clicked with the mouse is not held. */
  const readFocus = (): void => {
    const active = document.activeElement
    const next = active?.matches(':focus-visible') === true ? controlOf(active) : null
    if (next === focused) return
    focused = next
    update()
  }
  const onFocusOut = (): void => {
    clicked = null
    if (focused === null) return
    focused = null
    update()
  }
  const onPointerMove = (event: PointerEvent): void => {
    point = { x: event.clientX, y: event.clientY }
    update()
  }
  const onPointerLeave = (): void => {
    point = null
    update()
  }

  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('click', onClick)
  document.documentElement.addEventListener('pointerleave', onPointerLeave)
  document.addEventListener('focusin', readFocus)
  document.addEventListener('focusout', onFocusOut)
  // A key can make the focus of a clicked control visible without moving it.
  window.addEventListener('keyup', readFocus)
  const stops = [
    fullscreenStore,
    openBookStore,
    libraryStore,
    controlsStore,
    searchStore,
    panelStore,
    meaningStore,
    highlightsStore,
    modalStore,
    readingDirectionStore,
    settingsStore,
    settingsPanelStore
  ].map((store) => (store as { subscribe(listener: () => void): () => void }).subscribe(update))
  update()

  return () => {
    for (const stop of stops) stop()
    for (const control of CONTROLS) stopTimer(control)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('click', onClick)
    document.documentElement.removeEventListener('pointerleave', onPointerLeave)
    document.removeEventListener('focusin', readFocus)
    document.removeEventListener('focusout', onFocusOut)
    window.removeEventListener('keyup', readFocus)
  }
}

/** Called once, by App. */
export function useFullscreenControls(): void {
  useEffect(() => startControls(), [])
}
