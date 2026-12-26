// F-063 AC-4: the pure rules for when the Margin Search panel opens, ends the search and steps.
import { describe, expect, it } from 'vitest'
import { endsSearch, opensSearchPanel, pageEnterStep } from './search-dock'

const key = (over: Partial<{ key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) => ({
  key: 'Enter',
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...over
})

describe('search dock rules (F-063)', () => {
  // Catches: Margin waiting for F-049's list memory, the box lost when a panel changes with no panel search,
  // and Enter stepping while a button, link or field has the focus.
  it('F063_AC4_searchDockRules', () => {
    expect(opensSearchPanel(true, false)).toBe(true)
    expect(opensSearchPanel(true, true)).toBe(true)
    expect(opensSearchPanel(false, true)).toBe(true)
    expect(opensSearchPanel(false, false)).toBe(false)

    for (const after of ['none', 'contents', 'highlights', 'bookmarks'] as const) {
      expect(endsSearch(true, 'search', after, true), `Margin: search to ${after}`).toBe(true)
      expect(endsSearch(false, 'search', after, true), `not Margin: search to ${after}`).toBe(false)
      expect(endsSearch(true, 'search', after, false), 'no search open').toBe(false)
    }
    expect(endsSearch(true, 'search', 'search', true)).toBe(false)
    expect(endsSearch(true, 'contents', 'none', true)).toBe(false)
    expect(endsSearch(true, 'none', 'search', true)).toBe(false)

    expect(pageEnterStep(key(), false)).toBe(1)
    expect(pageEnterStep(key({ shiftKey: true }), false)).toBe(-1)
    expect(pageEnterStep(key(), true), 'Enter on a button does nothing').toBeNull()
    for (const over of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { key: ' ' }]) {
      expect(pageEnterStep(key(over), false), JSON.stringify(over)).toBeNull()
    }
  })
})
