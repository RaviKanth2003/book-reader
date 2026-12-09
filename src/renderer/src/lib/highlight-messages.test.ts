import { describe, expect, it } from 'vitest'
import { changedHighlightsMessage, highlightLimitMessage, panelChangedMessage } from './highlight-messages'

describe('highlight messages', () => {
  it('F007_AC4_changedMessageSingularAndPlural', () => {
    expect(changedHighlightsMessage('java precisely.pdf', 3)).toBe(
      '"java precisely.pdf" has changed since you highlighted it, so its 3 old highlights are hidden. They stay saved; new highlights start a fresh list.'
    )
    expect(changedHighlightsMessage('Rahula.pdf', 1)).toBe(
      '"Rahula.pdf" has changed since you highlighted it, so its 1 old highlight is hidden. They stay saved; new highlights start a fresh list.'
    )
  })

  it('F007_AC5_limitMessage', () => {
    expect(highlightLimitMessage('DeepWork.pdf')).toBe(
      '"DeepWork.pdf" already has 5,000 highlights, the most Book Reader keeps for one book.'
    )
  })

  it('F010_AC4_changedMessageSingularAndPlural', () => {
    expect(panelChangedMessage(3)).toBe('This file has changed since you highlighted it, so its 3 old highlights are hidden.')
    expect(panelChangedMessage(1)).toBe('This file has changed since you highlighted it, so its 1 old highlight is hidden.')
  })
})
