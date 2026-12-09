import { describe, expect, it } from 'vitest'
import { createModalStore } from './modal-store'
import { createZoomStore } from './zoom-store'

describe('zoom store (F-006)', () => {
  it('F006_AC2_zoomStepStartsFromTheEffectivePercent', () => {
    const store = createZoomStore()
    expect(store.getState().zoom).toEqual({ mode: 'fit-spread' })
    expect(store.getState().effectivePercent).toBeNull()

    // No spread laid out: nothing to step from.
    store.getState().zoomStep('in')
    expect(store.getState().zoom).toEqual({ mode: 'fit-spread' })

    // Fit spread at 87 %: in → 90 %, in percent mode.
    store.getState().setEffectivePercent(87)
    store.getState().zoomStep('in')
    expect(store.getState().zoom).toEqual({ mode: 'percent', percent: 90 })

    // BookView publishes the new effective percent; the next step starts from it.
    store.getState().setEffectivePercent(90)
    store.getState().zoomStep('out')
    expect(store.getState().zoom).toEqual({ mode: 'percent', percent: 75 })

    // The ends: nothing changes.
    store.getState().setZoom({ mode: 'percent', percent: 400 })
    store.getState().setEffectivePercent(400)
    store.getState().zoomStep('in')
    expect(store.getState().zoom).toEqual({ mode: 'percent', percent: 400 })
    store.getState().setZoom({ mode: 'percent', percent: 25 })
    store.getState().setEffectivePercent(25)
    store.getState().zoomStep('out')
    expect(store.getState().zoom).toEqual({ mode: 'percent', percent: 25 })

    // Ctrl+0 / a reset goes back to a fit mode.
    store.getState().resetForBook('fit-width')
    expect(store.getState().zoom).toEqual({ mode: 'fit-width' })
    store.getState().resetForBook('fit-spread')
    expect(store.getState().zoom).toEqual({ mode: 'fit-spread' })
  })
})

describe('modal store (F-006)', () => {
  it('F006_AC4_modalFlag', () => {
    const store = createModalStore()
    expect(store.getState().modalOpen).toBe(false)
    store.getState().setModalOpen(true)
    expect(store.getState().modalOpen).toBe(true)
    store.getState().setModalOpen(false)
    expect(store.getState().modalOpen).toBe(false)
  })
})
