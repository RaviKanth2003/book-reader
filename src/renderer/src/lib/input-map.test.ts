import { describe, expect, it } from 'vitest'
import { decideBackKey, decideBookmarkKey, decideKey, decideWheel, isContentsKey, isMarginNotesKey, isPanelKey, isSearchKey, isSettingsKey, keyToZoom, searchStepKey, type BackKeyContext, type InputContext, type InputDecision } from './input-map'
import type { FocusKind, NavKey } from './navigation'

const AREA = { width: 1000, height: 600 }
const ctx = (over: Partial<InputContext> = {}): InputContext => ({
  enabled: true,
  modalOpen: false,
  direction: 'ltr',
  overflow: { x: false, y: false },
  area: AREA,
  ...over
})
const FITS = { x: false, y: false }
const BOTH = { x: true, y: true }
const ONLY_Y = { x: false, y: true }
const ONLY_X = { x: true, y: false }

const key = (k: string, over: Partial<NavKey> = {}): NavKey => ({
  key: k,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  repeat: false,
  ...over
})
const ctrl = (k: string, over: Partial<NavKey> = {}): NavKey => key(k, { ctrlKey: true, ...over })

const wheel = (
  over: Partial<{ deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; shiftKey: boolean }> = {}
) => ({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, shiftKey: false, ...over })

/** A scroll decision with these offsets (adding 0 turns -0 into 0). */
function expectScroll(decision: InputDecision, dx: number, dy: number, what: string) {
  expect(decision.kind, what).toBe('scroll')
  if (decision.kind !== 'scroll') return
  expect(decision.dx + 0, `${what}: dx`).toBeCloseTo(dx, 6)
  expect(decision.dy + 0, `${what}: dy`).toBeCloseTo(dy, 6)
}

describe('zoom keys', () => {
  it('F006_AC2_zoomKeys', () => {
    expect(keyToZoom(ctrl('='))).toBe('in')
    expect(keyToZoom(ctrl('+', { shiftKey: true }))).toBe('in') // Ctrl+Shift+=
    expect(keyToZoom(ctrl('+'))).toBe('in') // numpad +
    expect(keyToZoom(ctrl('-'))).toBe('out') // also numpad -
    expect(keyToZoom(ctrl('0'))).toBe('fit-spread')

    // Not zoom: no Ctrl, Alt or Meta held, other keys.
    for (const k of ['=', '+', '-', '0']) expect(keyToZoom(key(k)), `no ctrl: ${k}`).toBeNull()
    for (const k of ['=', '+', '-', '0']) {
      expect(keyToZoom(ctrl(k, { altKey: true })), `alt: ${k}`).toBeNull()
      expect(keyToZoom(ctrl(k, { metaKey: true })), `meta: ${k}`).toBeNull()
    }
    expect(keyToZoom(ctrl('g'))).toBeNull()
    expect(keyToZoom(ctrl('1'))).toBeNull()

    // Through decideKey: a zoom action when a book is shown, anywhere but a text input.
    expect(decideKey(ctrl('='), 'other', ctx())).toEqual({ kind: 'zoom', action: 'in' })
    expect(decideKey(ctrl('-'), 'other', ctx())).toEqual({ kind: 'zoom', action: 'out' })
    expect(decideKey(ctrl('0'), 'other', ctx())).toEqual({ kind: 'zoom', action: 'fit-spread' })
    expect(decideKey(ctrl('='), 'button', ctx())).toEqual({ kind: 'zoom', action: 'in' })
    expect(decideKey(ctrl('0'), 'other', ctx({ overflow: BOTH, direction: 'rtl' }))).toEqual({
      kind: 'zoom',
      action: 'fit-spread'
    })
    // A text input keeps every key except Ctrl+G and Ctrl+O (F-004).
    for (const k of ['=', '-', '0']) expect(decideKey(ctrl(k), 'text', ctx()).kind, `text: ${k}`).toBe('none')
    // No book (or still loading): nothing.
    for (const k of ['=', '-', '0']) {
      expect(decideKey(ctrl(k), 'other', ctx({ enabled: false })).kind, `disabled: ${k}`).toBe('none')
    }
  })
})

describe('Ctrl + wheel', () => {
  it('F006_AC3_ctrlWheelPreventedInEveryState', () => {
    const e = wheel({ deltaY: -100, ctrlKey: true })
    expect(decideWheel(e, ctx({ enabled: false }))).toEqual({ kind: 'none', prevent: true })
    expect(decideWheel(e, ctx({ modalOpen: true }))).toEqual({ kind: 'none', prevent: true })
    expect(decideWheel(e, ctx({ enabled: false, modalOpen: true }))).toEqual({ kind: 'none', prevent: true })
    expect(decideWheel(e, ctx())).toEqual({ kind: 'zoom-delta', deltaPx: -100 })
    // Whatever the overflow: Ctrl + wheel never scrolls or pages.
    expect(decideWheel(e, ctx({ overflow: BOTH }))).toEqual({ kind: 'zoom-delta', deltaPx: -100 })
    // deltaMode is converted: 3 lines of -40 is -120 (one event, one step).
    expect(decideWheel(wheel({ deltaY: -3, deltaMode: 1, ctrlKey: true }), ctx())).toEqual({
      kind: 'zoom-delta',
      deltaPx: -120
    })
    // AC-3: three events of -40 add up in the accumulator, not here.
    expect(decideWheel(wheel({ deltaY: -40, ctrlKey: true }), ctx())).toEqual({ kind: 'zoom-delta', deltaPx: -40 })
  })
})

describe('keys when the spread overflows', () => {
  it('F006_AC4_keysWhenOverflowing', () => {
    for (const direction of ['ltr', 'rtl'] as const) {
      // Overflows both ways: the arrows scroll in screen direction (10 % of the area), whatever the reading direction.
      const both = ctx({ direction, overflow: BOTH })
      expectScroll(decideKey(key('ArrowRight'), 'other', both), 100, 0, `${direction}: →`)
      expectScroll(decideKey(key('ArrowLeft'), 'other', both), -100, 0, `${direction}: ←`)
      expectScroll(decideKey(key('ArrowDown'), 'other', both), 0, 60, `${direction}: ↓`)
      expectScroll(decideKey(key('ArrowUp'), 'other', both), 0, -60, `${direction}: ↑`)

      // The page keys still move, from a spread that overflows.
      const move = (k: NavKey) => decideKey(k, 'other', both)
      expect(move(key('PageDown')), direction).toEqual({ kind: 'move', action: 'next', repeat: false })
      expect(move(key('PageUp')), direction).toEqual({ kind: 'move', action: 'previous', repeat: false })
      expect(move(key(' ')), direction).toEqual({ kind: 'move', action: 'next', repeat: false })
      expect(move(key(' ', { shiftKey: true })), direction).toEqual({ kind: 'move', action: 'previous', repeat: false })
      expect(move(key('Home')), direction).toEqual({ kind: 'move', action: 'first', repeat: false })
      expect(move(key('End')), direction).toEqual({ kind: 'move', action: 'last', repeat: false })
      // A held key says so, for the caller's rate limit.
      expect(move(key('PageDown', { repeat: true })), direction).toEqual({ kind: 'move', action: 'next', repeat: true })

      // Overflows only vertically: → and ← act as when it fits (move by direction); ↑ ↓ scroll.
      const onlyY = ctx({ direction, overflow: ONLY_Y })
      const forward = direction === 'ltr' ? 'ArrowRight' : 'ArrowLeft'
      const back = direction === 'ltr' ? 'ArrowLeft' : 'ArrowRight'
      expect(decideKey(key(forward), 'other', onlyY), direction).toEqual({ kind: 'move', action: 'next', repeat: false })
      expect(decideKey(key(back), 'other', onlyY), direction).toEqual({ kind: 'move', action: 'previous', repeat: false })
      expectScroll(decideKey(key('ArrowDown'), 'other', onlyY), 0, 60, `${direction}: only y ↓`)
      expectScroll(decideKey(key('ArrowUp'), 'other', onlyY), 0, -60, `${direction}: only y ↑`)

      // Overflows only horizontally: → and ← scroll.
      const onlyX = ctx({ direction, overflow: ONLY_X })
      expectScroll(decideKey(key('ArrowRight'), 'other', onlyX), 100, 0, `${direction}: only x →`)
      expectScroll(decideKey(key('ArrowLeft'), 'other', onlyX), -100, 0, `${direction}: only x ←`)

      // Fits: ← and → move by reading direction (RTL: ← is next); ↑ and ↓ are not used.
      const fits = ctx({ direction, overflow: FITS })
      expect(decideKey(key(forward), 'other', fits), direction).toEqual({ kind: 'move', action: 'next', repeat: false })
      expect(decideKey(key(back), 'other', fits), direction).toEqual({ kind: 'move', action: 'previous', repeat: false })
      expect(decideKey(key('ArrowDown'), 'other', fits).kind, direction).toBe('none')
      expect(decideKey(key('ArrowUp'), 'other', fits).kind, direction).toBe('none')
    }
    // The scroll step follows the area: 10 % of its width / height.
    const wide = ctx({ overflow: BOTH, area: { width: 1440, height: 804 } })
    expectScroll(decideKey(key('ArrowRight'), 'other', wide), 144, 0, 'wide area →')
    expectScroll(decideKey(key('ArrowDown'), 'other', wide), 0, 80.4, 'wide area ↓')
    // Ctrl+G still goes to the go-to box; a disabled context does nothing.
    expect(decideKey(ctrl('g'), 'other', ctx())).toEqual({ kind: 'goto' })
    expect(decideKey(key('PageDown'), 'other', ctx({ enabled: false })).kind).toBe('none')
  })

  it('F006_AC7_textInputAndButtonFocusKeepTheirKeys', () => {
    // Home, End, Space, → and PageDown typed in the go-to box never move a spread (F-004's rule).
    for (const overflow of [FITS, BOTH]) {
      for (const k of [key('Home'), key('End'), key(' '), key('ArrowRight'), key('PageDown'), key('ArrowDown')]) {
        expect(decideKey(k, 'text', ctx({ overflow })).kind, `${k.key} in a text input`).toBe('none')
      }
    }
    expect(decideKey(ctrl('g'), 'text', ctx())).toEqual({ kind: 'goto' })
    // A focused button keeps Space (its click moves one spread); other keys are global.
    const focus: FocusKind = 'button'
    expect(decideKey(key(' '), focus, ctx()).kind).toBe('none')
    expect(decideKey(key(' ', { shiftKey: true }), focus, ctx()).kind).toBe('none')
    expect(decideKey(key('PageDown'), focus, ctx())).toEqual({ kind: 'move', action: 'next', repeat: false })
  })
})

describe('the wheel when the spread overflows', () => {
  it('F006_AC4_wheelOverflowRules', () => {
    // Overflows vertically: deltaY scrolls and never pages.
    for (const overflow of [BOTH, ONLY_Y]) {
      const c = ctx({ overflow })
      expectScroll(decideWheel(wheel({ deltaY: 100 }), c), 0, 100, 'down')
      expectScroll(decideWheel(wheel({ deltaY: -50 }), c), 0, -50, 'up')
    }
    // Overflows both ways: deltaX and Shift + wheel scroll horizontally.
    const both = ctx({ overflow: BOTH })
    expectScroll(decideWheel(wheel({ deltaX: 100 }), both), 100, 0, 'deltaX')
    expectScroll(decideWheel(wheel({ deltaX: -100 }), both), -100, 0, 'deltaX back')
    expectScroll(decideWheel(wheel({ deltaY: 100, shiftKey: true }), both), 100, 0, 'shift + wheel')
    expectScroll(decideWheel(wheel({ deltaY: -100, shiftKey: true }), both), -100, 0, 'shift + wheel back')

    // Overflows only horizontally: deltaY turns spreads (accumulated); deltaX and Shift scroll.
    const onlyX = ctx({ overflow: ONLY_X })
    expect(decideWheel(wheel({ deltaY: 100 }), onlyX)).toEqual({ kind: 'page-delta', deltaPx: 100 })
    expect(decideWheel(wheel({ deltaY: -100 }), onlyX)).toEqual({ kind: 'page-delta', deltaPx: -100 })
    expectScroll(decideWheel(wheel({ deltaX: 100 }), onlyX), 100, 0, 'only x: deltaX')
    expectScroll(decideWheel(wheel({ deltaY: 100, shiftKey: true }), onlyX), 100, 0, 'only x: shift')

    // Fits: deltaY pages (deltaMode converted); deltaX and Shift + wheel are ignored.
    const fits = ctx({ overflow: FITS })
    expect(decideWheel(wheel({ deltaY: 2 }), fits)).toEqual({ kind: 'page-delta', deltaPx: 2 })
    expect(decideWheel(wheel({ deltaY: -100 }), fits)).toEqual({ kind: 'page-delta', deltaPx: -100 })
    expect(decideWheel(wheel({ deltaY: 3, deltaMode: 1 }), fits)).toEqual({ kind: 'page-delta', deltaPx: 120 })
    expect(decideWheel(wheel({ deltaX: 100 }), fits).kind).toBe('none')
    expect(decideWheel(wheel({ deltaY: 100, shiftKey: true }), fits).kind).toBe('none')
    expect(decideWheel(wheel({ deltaY: 0 }), fits).kind).toBe('none')

    // No book: nothing.
    expect(decideWheel(wheel({ deltaY: 100 }), ctx({ enabled: false })).kind).toBe('none')
  })

  it('F006_AC4_modalOpenBlocksKeysWheelAndZoom', () => {
    for (const overflow of [FITS, BOTH, ONLY_X, ONLY_Y]) {
      const c = ctx({ modalOpen: true, overflow })
      for (const k of [
        key('PageDown'),
        key('PageUp'),
        key(' '),
        key('Home'),
        key('End'),
        key('ArrowRight'),
        key('ArrowLeft'),
        key('ArrowDown'),
        key('ArrowUp'),
        ctrl('='),
        ctrl('-'),
        ctrl('0')
      ]) {
        expect(decideKey(k, 'other', c).kind, `${k.ctrlKey ? 'Ctrl+' : ''}${k.key}`).toBe('none')
      }
      expect(decideWheel(wheel({ deltaY: 100 }), c).kind).toBe('none')
      expect(decideWheel(wheel({ deltaX: 100 }), c).kind).toBe('none')
      expect(decideWheel(wheel({ deltaY: 100, shiftKey: true }), c).kind).toBe('none')
    }
    // Control: the same inputs act once the flag is off.
    const open = ctx({ modalOpen: false, overflow: BOTH })
    expect(decideKey(key('PageDown'), 'other', open).kind).toBe('move')
    expect(decideKey(ctrl('='), 'other', open).kind).toBe('zoom')
    expect(decideWheel(wheel({ deltaY: 100 }), open).kind).toBe('scroll')
  })
})

describe('settings key (F-022)', () => {
  it('F022_AC1_isSettingsKey', () => {
    const e = (over: Partial<Record<'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', unknown>> = {}) => ({
      key: ',',
      ctrlKey: true,
      altKey: false,
      shiftKey: false,
      metaKey: false,
      ...over
    }) as Parameters<typeof isSettingsKey>[0]
    expect(isSettingsKey(e())).toBe(true)
    expect(isSettingsKey(e({ shiftKey: true }))).toBe(false)
    expect(isSettingsKey(e({ altKey: true }))).toBe(false)
    expect(isSettingsKey(e({ metaKey: true }))).toBe(false)
    expect(isSettingsKey(e({ ctrlKey: false }))).toBe(false)
    expect(isSettingsKey(e({ key: '.' }))).toBe(false)
    expect(isSettingsKey(e({ key: ';' }))).toBe(false)
  })
})

describe('Ctrl+A (F-008)', () => {
  it('F008_AC7_ctrlAPreventedOutsideTextInputs', () => {
    // Select-all would select the text layers of every page: it is blocked outside text inputs.
    for (const focus of ['other', 'button'] as const) {
      expect(decideKey(ctrl('a'), focus, ctx()), `focus ${focus}`).toEqual({ kind: 'none', prevent: true })
      expect(decideKey(ctrl('A', { shiftKey: true }), focus, ctx()), `focus ${focus}, Shift`).toEqual({
        kind: 'none',
        prevent: true
      })
      // Also with no book shown.
      expect(decideKey(ctrl('a'), focus, ctx({ enabled: false })), `focus ${focus}, no book`).toEqual({
        kind: 'none',
        prevent: true
      })
    }
    // In a text input Ctrl+A keeps its meaning (select the input's text).
    expect(decideKey(ctrl('a'), 'text', ctx())).toEqual({ kind: 'none', prevent: false })
    expect(decideKey(ctrl('a'), 'text', ctx({ enabled: false }))).toEqual({ kind: 'none', prevent: false })
    // Plain A is not touched.
    expect(decideKey(key('a'), 'other', ctx())).toEqual({ kind: 'none', prevent: false })
  })
})

describe('panel key (F-010)', () => {
  it('F010_AC1_panelKeyIsCtrlShiftH', () => {
    const e = (over: Partial<Record<'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', unknown>> = {}) =>
      ({
        key: 'H',
        ctrlKey: true,
        altKey: false,
        shiftKey: true,
        metaKey: false,
        ...over
      }) as Parameters<typeof isPanelKey>[0]
    expect(isPanelKey(e())).toBe(true)
    expect(isPanelKey(e({ key: 'h' }))).toBe(true)
    expect(isPanelKey(e({ shiftKey: false }))).toBe(false) // Ctrl+H
    expect(isPanelKey(e({ ctrlKey: false }))).toBe(false) // Shift+H
    expect(isPanelKey(e({ altKey: true }))).toBe(false)
    expect(isPanelKey(e({ metaKey: true }))).toBe(false)
    expect(isPanelKey(e({ key: 'g' }))).toBe(false)
  })
})

describe('contents key (F-013)', () => {
  it('F013_AC1_contentsKeyIsCtrlShiftC', () => {
    const e = (over: Partial<Record<'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', unknown>> = {}) =>
      ({
        key: 'C',
        ctrlKey: true,
        altKey: false,
        shiftKey: true,
        metaKey: false,
        ...over
      }) as Parameters<typeof isContentsKey>[0]
    expect(isContentsKey(e())).toBe(true)
    expect(isContentsKey(e({ key: 'c' }))).toBe(true)
    expect(isContentsKey(e({ shiftKey: false, key: 'c' }))).toBe(false) // Ctrl+C
    expect(isContentsKey(e({ ctrlKey: false }))).toBe(false) // Shift+C
    expect(isContentsKey(e({ altKey: true }))).toBe(false)
    expect(isContentsKey(e({ metaKey: true }))).toBe(false)
    expect(isContentsKey(e({ key: 'H' }))).toBe(false)
    // Ctrl+Shift+C is not the highlights key.
    expect(isPanelKey(e({ key: 'C' }))).toBe(false)
  })
})

describe('search keys (F-014)', () => {
  const e = (over: Partial<Record<'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', unknown>> = {}) =>
    ({
      key: 'f',
      ctrlKey: true,
      altKey: false,
      shiftKey: false,
      metaKey: false,
      ...over
    }) as Parameters<typeof isSearchKey>[0]

  it('F014_AC1_searchKeys', () => {
    expect(isSearchKey(e())).toBe(true)
    expect(isSearchKey(e({ key: 'F' }))).toBe(true)
    expect(isSearchKey(e({ shiftKey: true }))).toBe(false)
    expect(isSearchKey(e({ altKey: true }))).toBe(false)
    expect(isSearchKey(e({ metaKey: true }))).toBe(false)
    expect(isSearchKey(e({ ctrlKey: false }))).toBe(false)
    expect(isSearchKey(e({ key: 'g' }))).toBe(false)

    // F3 steps to the next match, Shift+F3 to the previous one (the direction `stepIndex` takes).
    const f3 = (over: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', unknown>> = {}) =>
      e({ key: 'F3', ctrlKey: false, ...over })
    expect(searchStepKey(f3())).toBe(1)
    expect(searchStepKey(f3({ shiftKey: true }))).toBe(-1)
    expect(searchStepKey(f3({ ctrlKey: true }))).toBeNull()
    expect(searchStepKey(f3({ altKey: true }))).toBeNull()
    expect(searchStepKey(f3({ metaKey: true }))).toBeNull()
    expect(searchStepKey(e({ key: 'F4', ctrlKey: false }))).toBeNull()
    expect(searchStepKey(e())).toBeNull()
  })
})

// ---- F-037: Alt+Left is "Back to the page you came from" ----------------------------------------

describe('Alt+Left back key', () => {
  const backCtx = (over: Partial<BackKeyContext> = {}): BackKeyContext => ({
    enabled: true,
    modalOpen: false,
    hasTarget: true,
    ...over
  })
  const alt = (k: string, over: Partial<NavKey> = {}): NavKey => key(k, { altKey: true, ...over })
  const BACK = { kind: 'back' }
  const PREVENT = { kind: 'none', prevent: true }

  // wrong implementation caught: a key that fires with Shift/Ctrl/Meta, on a repeat, with no target,
  // in a modal or with no book / one that leaves Alt+Left unprevented when it does nothing / one
  // that mirrors the key in rtl (the context has no direction: the decision cannot depend on it)
  it('F037_AC4_backKeyDecision', () => {
    expect(decideBackKey(alt('ArrowLeft'), backCtx())).toEqual(BACK)

    // nothing to do, but the browser's own history key never acts: always prevented
    expect(decideBackKey(alt('ArrowLeft'), backCtx({ hasTarget: false }))).toEqual(PREVENT)
    expect(decideBackKey(alt('ArrowLeft'), backCtx({ modalOpen: true }))).toEqual(PREVENT)
    expect(decideBackKey(alt('ArrowLeft'), backCtx({ enabled: false, hasTarget: false }))).toEqual(PREVENT)
    expect(decideBackKey(alt('ArrowLeft'), backCtx({ enabled: false }))).toEqual(PREVENT) // library over a book
    expect(decideBackKey(alt('ArrowLeft', { repeat: true }), backCtx())).toEqual(PREVENT)
    expect(decideBackKey(alt('ArrowLeft', { shiftKey: true }), backCtx())).toEqual(PREVENT)
    expect(decideBackKey(alt('ArrowLeft', { ctrlKey: true }), backCtx())).toEqual(PREVENT)
    expect(decideBackKey(alt('ArrowLeft', { metaKey: true }), backCtx())).toEqual(PREVENT)

    // Alt+Right: no Forward, but also prevented, in every state
    expect(decideBackKey(alt('ArrowRight'), backCtx())).toEqual(PREVENT)
    expect(decideBackKey(alt('ArrowRight'), backCtx({ hasTarget: false, enabled: false }))).toEqual(PREVENT)
    expect(decideBackKey(alt('ArrowRight', { shiftKey: true }), backCtx())).toEqual(PREVENT)

    // not our key: no Alt, or another key (null: the rest of the Input map decides)
    expect(decideBackKey(key('ArrowLeft'), backCtx())).toBeNull()
    expect(decideBackKey(key('ArrowRight'), backCtx())).toBeNull()
    expect(decideBackKey(key('ArrowLeft', { shiftKey: true }), backCtx())).toBeNull()
    expect(decideBackKey(ctrl('ArrowLeft'), backCtx())).toBeNull()
    expect(decideBackKey(alt('ArrowUp'), backCtx())).toBeNull()
    expect(decideBackKey(alt('Backspace'), backCtx())).toBeNull()
    expect(decideBackKey(alt('g'), backCtx())).toBeNull()

    // the existing rows are untouched: plain arrows still page, and Alt+arrow is still no navigation
    expect(decideKey(key('ArrowLeft'), 'other', ctx())).toEqual({ kind: 'move', action: 'previous', repeat: false })
    expect(decideKey(alt('ArrowLeft'), 'other', ctx())).toEqual({ kind: 'none', prevent: false })
  })
})

describe('F-039 bookmark keys', () => {
  type BookmarkContext = Parameters<typeof decideBookmarkKey>[1]
  const at = (over: Partial<BookmarkContext> = {}): BookmarkContext => ({
    hasBook: true,
    loading: false,
    modalOpen: false,
    libraryShown: false,
    focus: 'other',
    ...over
  })
  const NOTHING = { kind: 'none' }

  // Catches: B acting with a modifier or while typing; Ctrl+Shift+B toggling instead of opening the
  // panel; Shift+B or a focused button ignored; a held key toggling again; a press while loading.
  it('F039_AC4_bookmarkKeys', () => {
    for (const k of ['b', 'B']) {
      for (const shiftKey of [false, true]) {
        for (const focus of ['other', 'button'] as const) {
          expect(decideBookmarkKey(key(k, { shiftKey }), at({ focus })), `${k} ${shiftKey} ${focus}`).toEqual({ kind: 'toggle' })
        }
      }
    }

    // Ctrl, Alt or Meta: never a toggle (and only Ctrl+Shift is the panel)
    const modified: Array<Partial<NavKey>> = [
      { ctrlKey: true },
      { altKey: true },
      { metaKey: true },
      { ctrlKey: true, altKey: true },
      { altKey: true, shiftKey: true },
      { ctrlKey: true, shiftKey: true, altKey: true },
      { ctrlKey: true, shiftKey: true, metaKey: true }
    ]
    for (const over of modified) {
      const decision = decideBookmarkKey(key('b', over), at())
      expect(decision === null || decision.kind === 'none', JSON.stringify(over)).toBe(true)
    }

    // a text input keeps B
    for (const k of ['b', 'B']) {
      const decision = decideBookmarkKey(key(k, { shiftKey: k === 'B' }), at({ focus: 'text' }))
      expect(decision === null || decision.kind === 'none', `text input ${k}`).toBe(true)
    }

    // nothing happens: repeat, loading, a dialog, no book, the library
    expect(decideBookmarkKey(key('b', { repeat: true }), at())).toEqual(NOTHING)
    expect(decideBookmarkKey(key('b'), at({ loading: true }))).toEqual(NOTHING)
    expect(decideBookmarkKey(key('b'), at({ modalOpen: true }))).toEqual(NOTHING)
    expect(decideBookmarkKey(key('b'), at({ hasBook: false }))).toEqual(NOTHING)
    expect(decideBookmarkKey(key('b'), at({ libraryShown: true }))).toEqual(NOTHING)

    // the panel: also from a text input and while loading; not with a dialog, no book or a repeat
    const panel = ctrl('B', { shiftKey: true })
    expect(decideBookmarkKey(panel, at())).toEqual({ kind: 'panel' })
    expect(decideBookmarkKey(ctrl('b', { shiftKey: true }), at())).toEqual({ kind: 'panel' })
    expect(decideBookmarkKey(panel, at({ focus: 'text' }))).toEqual({ kind: 'panel' })
    expect(decideBookmarkKey(panel, at({ loading: true }))).toEqual({ kind: 'panel' })
    expect(decideBookmarkKey(panel, at({ modalOpen: true }))).toEqual(NOTHING)
    expect(decideBookmarkKey(panel, at({ hasBook: false }))).toEqual(NOTHING)
    expect(decideBookmarkKey(panel, at({ libraryShown: true }))).toEqual(NOTHING)
    expect(decideBookmarkKey(ctrl('B', { shiftKey: true, repeat: true }), at())).toEqual(NOTHING)

    // other keys are not this function's business
    for (const k of ['v', 'n', 'h', 'ArrowRight', 'Enter', ' ']) expect(decideBookmarkKey(key(k), at()), k).toBeNull()
    expect(decideBookmarkKey(ctrl('H', { shiftKey: true }), at())).toBeNull()
  })
})

// Catches: Ctrl, Alt or Meta chords taken, a held key toggling again and again, `m` taken from a
// text field, and Shift+M ignored.
describe('the Margin notes key (F-065)', () => {
  it('F065_AC1_marginNotesKey', () => {
    for (const focus of ['other', 'button'] as const) {
      expect(isMarginNotesKey(key('m'), focus), focus).toBe(true)
      expect(isMarginNotesKey(key('M', { shiftKey: true }), focus), focus).toBe(true)
    }
    expect(isMarginNotesKey(key('m'), 'text')).toBe(false)
    for (const over of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { repeat: true }]) {
      expect(isMarginNotesKey(key('m', over), 'other'), JSON.stringify(over)).toBe(false)
    }
    for (const other of ['n', 'b', 'Enter']) expect(isMarginNotesKey(key(other), 'other'), other).toBe(false)
  })
})
