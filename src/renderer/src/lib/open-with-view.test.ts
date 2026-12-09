import { describe, expect, it } from 'vitest'
import { OPEN_WITH_ERROR, openWithView } from './open-with-view'

describe('openWithView', () => {
  it('F018_AC5_viewPerState', () => {
    expect(openWithView({ available: true, state: 'not-registered' })).toEqual({
      text: "Book Reader isn't in the Open with list yet.",
      button: { label: 'Add to Open with', action: 'register' }
    })
    expect(openWithView({ available: true, state: 'registered' })).toEqual({
      text: 'PDFs can be opened with Book Reader.',
      button: { label: 'Remove from Open with', action: 'unregister' }
    })
    expect(openWithView({ available: true, state: 'other-location' })).toEqual({
      text: 'Book Reader was added from another folder.',
      button: { label: 'Update location', action: 'register' }
    })
    for (const state of ['not-registered', 'registered', 'other-location'] as const) {
      expect(openWithView({ available: false, state })).toEqual({
        text: 'Open with is available in the packaged app.',
        button: null
      })
    }
  })

  it('F018_AC5_errorToastText', () => {
    expect(OPEN_WITH_ERROR).toBe("Couldn't change the Open with list. Windows refused the change.")
  })
})
