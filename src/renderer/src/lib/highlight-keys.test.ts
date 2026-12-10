import { describe, expect, it } from 'vitest'
import { decideHighlightKey } from './highlight-keys'
import type { FocusKind, NavKey } from './navigation'

const key = (k: string, over: Partial<NavKey> = {}): NavKey => ({
  key: k,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  repeat: false,
  ...over
})
const READY = { enabled: true, modalOpen: false, canChange: true, hasSelection: true, selectedId: null as string | null }
const ctx = (over: Partial<typeof READY> = {}) => ({ ...READY, ...over })
const SELECTED = { hasSelection: false, selectedId: 'id-1' }

describe('decideHighlightKey', () => {
  it('F008_AC7_highlightKeysFollowFocusRules', () => {
    // H with a selection highlights (a capital H arrives with Shift held).
    expect(decideHighlightKey(key('h'), 'other', ctx())).toBe('highlight')
    expect(decideHighlightKey(key('H', { shiftKey: true }), 'other', ctx())).toBe('highlight')
    // A focused button doesn't block it; a focused text input does.
    expect(decideHighlightKey(key('h'), 'button', ctx())).toBe('highlight')
    expect(decideHighlightKey(key('h'), 'text', ctx())).toBeNull()
    expect(decideHighlightKey(key('H', { shiftKey: true }), 'text', ctx())).toBeNull()
    // No selection: nothing to highlight.
    expect(decideHighlightKey(key('h'), 'other', ctx({ hasSelection: false }))).toBeNull()
    // Another modifier makes it a different shortcut.
    expect(decideHighlightKey(key('h', { ctrlKey: true }), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('h', { altKey: true }), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('h', { metaKey: true }), 'other', ctx())).toBeNull()

    // Delete and Backspace delete the selected highlight, and only then.
    for (const k of ['Delete', 'Backspace']) {
      expect(decideHighlightKey(key(k), 'other', ctx(SELECTED)), k).toBe('delete')
      expect(decideHighlightKey(key(k), 'button', ctx(SELECTED)), `${k} on a button`).toBe('delete')
      expect(decideHighlightKey(key(k), 'text', ctx(SELECTED)), `${k} in a text input`).toBeNull()
      expect(decideHighlightKey(key(k), 'other', ctx()), `${k} without a selected highlight`).toBeNull()
    }

    // Read-only (canChange false): H and Delete do nothing.
    expect(decideHighlightKey(key('h'), 'other', ctx({ canChange: false }))).toBeNull()
    for (const k of ['Delete', 'Backspace']) {
      expect(decideHighlightKey(key(k), 'other', ctx({ ...SELECTED, canChange: false })), k).toBeNull()
    }

    // Escape clears a text selection first, then deselects a highlight.
    expect(decideHighlightKey(key('Escape'), 'other', ctx())).toBe('clear-selection')
    expect(decideHighlightKey(key('Escape'), 'other', ctx({ selectedId: 'id-1' }))).toBe('clear-selection')
    expect(decideHighlightKey(key('Escape'), 'other', ctx(SELECTED))).toBe('deselect')
    expect(decideHighlightKey(key('Escape'), 'other', ctx({ hasSelection: false }))).toBeNull()
    // The go-to-page input's own Escape wins.
    expect(decideHighlightKey(key('Escape'), 'text', ctx())).toBeNull()
    // Escape still works on a read-only book (it changes nothing saved).
    expect(decideHighlightKey(key('Escape'), 'other', ctx({ canChange: false }))).toBe('clear-selection')
  })

  it('F008_AC7_highlightKeysIdleWhenDisabledOrModal', () => {
    const everyKey = [key('h'), key('Delete'), key('Backspace'), key('Escape')]
    const focuses: FocusKind[] = ['other', 'button', 'text']
    for (const focus of focuses) {
      for (const k of everyKey) {
        // A modal is open, or the highlights are loading / none (enabled false): nothing acts.
        expect(decideHighlightKey(k, focus, ctx({ ...SELECTED, hasSelection: true, modalOpen: true })), `${k.key} modal`).toBeNull()
        expect(decideHighlightKey(k, focus, ctx({ ...SELECTED, hasSelection: true, enabled: false })), `${k.key} disabled`).toBeNull()
      }
    }
  })
})

describe('decideHighlightKey (F-009 backlog)', () => {
  it('F009_backlog_heldHIsIgnored', () => {
    // A held key repeats: only the first press acts.
    expect(decideHighlightKey(key('h', { repeat: true }), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('H', { shiftKey: true, repeat: true }), 'other', ctx())).toBeNull()
    for (const k of ['Delete', 'Backspace']) {
      expect(decideHighlightKey(key(k, { repeat: true }), 'other', ctx(SELECTED)), `${k} held`).toBeNull()
      // The first press still acts (the test is not passing because nothing works).
      expect(decideHighlightKey(key(k), 'other', ctx(SELECTED)), `${k} first press`).toBe('delete')
    }
    expect(decideHighlightKey(key('h'), 'other', ctx())).toBe('highlight')
  })
})

describe('decideHighlightKey (F-016)', () => {
  const COLORS = ['sunny', 'mint', 'sky', 'pink', 'lavender']

  it('F016_AC1_digitAndNKeyDecisions', () => {
    // 1-5 with a selection, and with a selected highlight, pick that color
    COLORS.forEach((color, i) => {
      const digit = String(i + 1)
      expect(decideHighlightKey(key(digit), 'other', ctx()), `${digit} with a selection`).toEqual({ color })
      expect(decideHighlightKey(key(digit), 'other', ctx(SELECTED)), `${digit} with a selected highlight`).toEqual({
        color
      })
      expect(decideHighlightKey(key(digit), 'button', ctx()), `${digit} on a button`).toEqual({ color })
    })
    // nothing to act on
    expect(decideHighlightKey(key('1'), 'other', ctx({ hasSelection: false }))).toBeNull()
    // not a color digit
    for (const k of ['0', '6', '9', '!']) {
      expect(decideHighlightKey(key(k), 'other', ctx()), k).toBeNull()
    }
    // no digit in a text focus, a modal, a read-only file, a held key, with another modifier, or disabled
    expect(decideHighlightKey(key('2'), 'text', ctx())).toBeNull()
    expect(decideHighlightKey(key('2'), 'other', ctx({ modalOpen: true }))).toBeNull()
    expect(decideHighlightKey(key('2'), 'other', ctx({ canChange: false }))).toBeNull()
    expect(decideHighlightKey(key('2', { repeat: true }), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('2', { ctrlKey: true }), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('2', { altKey: true }), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('2', { metaKey: true }), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('2'), 'other', ctx({ enabled: false }))).toBeNull()

    // N opens the note editor of the selected highlight only
    expect(decideHighlightKey(key('n'), 'other', ctx(SELECTED))).toBe('note')
    expect(decideHighlightKey(key('N', { shiftKey: true }), 'other', ctx(SELECTED))).toBe('note')
    expect(decideHighlightKey(key('n'), 'button', ctx(SELECTED))).toBe('note')
    expect(decideHighlightKey(key('n'), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('n'), 'other', ctx({ hasSelection: true, selectedId: null }))).toBeNull()
    expect(decideHighlightKey(key('n'), 'text', ctx(SELECTED))).toBeNull()
    expect(decideHighlightKey(key('n'), 'other', ctx({ ...SELECTED, modalOpen: true }))).toBeNull()
    expect(decideHighlightKey(key('n'), 'other', ctx({ ...SELECTED, canChange: false }))).toBeNull()
    expect(decideHighlightKey(key('n', { repeat: true }), 'other', ctx(SELECTED))).toBeNull()
    expect(decideHighlightKey(key('n', { ctrlKey: true }), 'other', ctx(SELECTED))).toBeNull()
    expect(decideHighlightKey(key('n'), 'other', ctx({ ...SELECTED, enabled: false }))).toBeNull()

    // Escape and the older keys are unchanged
    expect(decideHighlightKey(key('Escape'), 'other', ctx())).toBe('clear-selection')
    expect(decideHighlightKey(key('Escape'), 'other', ctx(SELECTED))).toBe('deselect')
    expect(decideHighlightKey(key('h'), 'other', ctx())).toBe('highlight')
    expect(decideHighlightKey(key('Delete'), 'other', ctx(SELECTED))).toBe('delete')
  })
})

describe('decideHighlightKey (F-035)', () => {
  const withText = (over: Record<string, unknown> = {}) => ({ ...ctx(), searchText: 'three selected words', ...over })

  // Catches: S ignoring the focus rules (typing `s` in go-to or a note searches), S acting with
  // Ctrl/Alt/Meta, S acting while a modal is open or the highlights are not enabled, a held S
  // opening several tabs, S needing canChange (a read-only file still searches), S working on
  // an area selection (searchText null), Shift+S not acting as S, a focused button blocking S.
  it('F035_AC3_searchKeyRules', () => {
    // S and Shift+S with a text to search
    expect(decideHighlightKey(key('s'), 'other', withText())).toBe('search')
    expect(decideHighlightKey(key('S', { shiftKey: true }), 'other', withText())).toBe('search')
    // a selected text highlight (no selection, text from its row)
    expect(decideHighlightKey(key('s'), 'other', withText({ hasSelection: false, selectedId: 'id-1' }))).toBe('search')
    // a focused button keeps only Space and Enter: S searches there
    expect(decideHighlightKey(key('s'), 'button', withText())).toBe('search')
    // a read-only file still searches (it changes nothing saved)
    expect(decideHighlightKey(key('s'), 'other', withText({ canChange: false }))).toBe('search')

    // nothing to search: no text, or an area selection / area highlight (null)
    expect(decideHighlightKey(key('s'), 'other', withText({ searchText: null }))).toBeNull()
    expect(decideHighlightKey(key('s'), 'other', ctx())).toBeNull()
    expect(decideHighlightKey(key('s'), 'other', ctx({ hasSelection: false }))).toBeNull()
    // a text with no letter or digit: nothing to search
    expect(decideHighlightKey(key('s'), 'other', withText({ searchText: ' ... ' }))).toBeNull()
    expect(decideHighlightKey(key('s'), 'other', withText({ searchText: '' }))).toBeNull()
    // typing in a text input keeps S
    expect(decideHighlightKey(key('s'), 'text', withText())).toBeNull()
    expect(decideHighlightKey(key('S', { shiftKey: true }), 'text', withText())).toBeNull()
    // another modifier makes it a different shortcut
    expect(decideHighlightKey(key('s', { ctrlKey: true }), 'other', withText())).toBeNull()
    expect(decideHighlightKey(key('s', { altKey: true }), 'other', withText())).toBeNull()
    expect(decideHighlightKey(key('s', { metaKey: true }), 'other', withText())).toBeNull()
    expect(decideHighlightKey(key('S', { shiftKey: true, ctrlKey: true }), 'other', withText())).toBeNull()
    // a modal, a disabled highlights state, a held key
    expect(decideHighlightKey(key('s'), 'other', withText({ modalOpen: true }))).toBeNull()
    expect(decideHighlightKey(key('s'), 'button', withText({ modalOpen: true }))).toBeNull()
    expect(decideHighlightKey(key('s'), 'other', withText({ enabled: false }))).toBeNull()
    expect(decideHighlightKey(key('s', { repeat: true }), 'other', withText())).toBeNull()

    // the older keys are unchanged by the new optional field
    expect(decideHighlightKey(key('h'), 'other', withText())).toBe('highlight')
    expect(decideHighlightKey(key('Escape'), 'other', withText())).toBe('clear-selection')
  })
})
