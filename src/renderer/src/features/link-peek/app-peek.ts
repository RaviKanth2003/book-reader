// F-045: the app's preview instance: the real stores, pdf/, and everything that closes a preview.
// Kept apart from the controller so its rules load in Node tests.
import { warn } from '../../app-log'
import { releasePage, renderPage } from '../../pdf'
import { openBookStore } from '../../stores/open-book-store'
import { readingDirectionStore } from '../../stores/reading-direction-store'
import { renderWindowStore } from '../../stores/render-window-store'
import { panelStore } from '../highlights-panel'
import { meaningStore } from '../meaning'
import { searchStore } from '../search'
import { settingsPanelStore } from '../settings'
import { modalStore, zoomStore } from '../zoom'
import { createPeekController } from './peek-controller'

const TEXT_INPUT = 'textarea, [contenteditable="true"], input:not([type="range"], [type="checkbox"], [type="radio"])'

export const peekController = createPeekController({
  renderPage,
  releasePage,
  createCanvas: () => document.createElement('canvas'),
  windowPages: (doc) => {
    const state = renderWindowStore.getState()
    return state.doc === doc ? state.pages : []
  },
  view: () => ({
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio,
    direction: readingDirectionStore.getState().direction
  }),
  blocked: () => modalStore.getState().modalOpen,
  watch,
  warn
})

/** Attached while a preview is pending or open; returns the detach. */
function watch(): () => void {
  const close = (): void => peekController.close()
  const listeners = new AbortController()
  const capture = { capture: true, signal: listeners.signal }

  window.addEventListener('blur', close, { signal: listeners.signal })
  window.addEventListener('resize', close, { signal: listeners.signal })
  window.addEventListener('wheel', close, { ...capture, passive: true })
  window.addEventListener(
    'scroll',
    (event) => {
      if (event.target instanceof Element && event.target.matches('[data-testid="book-view"]')) close()
    },
    capture
  )
  window.addEventListener(
    'focusin',
    (event) => {
      if (event.target instanceof Element && event.target.matches(TEXT_INPUT)) close()
    },
    capture
  )
  window.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-testid="link-peek"], [data-testid="page-link"]') !== null) {
        return
      }
      close()
    },
    capture
  )
  // Escape's order: after go-to-page and the meaning popup, before every later step.
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || peekController.store.getState().target === null) return
      if (meaningStore.getState().open) return
      if (event.target instanceof Element && event.target.closest('[data-testid="go-to-page"]') !== null) return
      event.preventDefault()
      event.stopImmediatePropagation()
      close()
    },
    capture
  )

  const stops = [
    openBookStore.subscribe((now, before) => {
      if (now.document !== before.document || now.book?.currentPage !== before.book?.currentPage) close()
    }),
    zoomStore.subscribe((now, before) => {
      if (now.zoom !== before.zoom || now.effectivePercent !== before.effectivePercent) close()
    }),
    panelStore.subscribe((now, before) => {
      if (now.sidePanel !== before.sidePanel) close()
    }),
    searchStore.subscribe((now, before) => {
      if (now.open && !before.open) close()
    }),
    meaningStore.subscribe((now, before) => {
      if (now.open && !before.open) close()
    }),
    settingsPanelStore.subscribe((now, before) => {
      if (now.open && !before.open) close()
    }),
    modalStore.subscribe((now, before) => {
      if (now.modalOpen && !before.modalOpen) close()
    }),
    readingDirectionStore.subscribe((now, before) => {
      if (now.direction !== before.direction) close()
    })
  ]
  return () => {
    listeners.abort()
    for (const stop of stops) stop()
  }
}
