// F-041 AC-2: the pointer zones and the "a hidden control is shown while" rule, as tables.
import { describe, expect, it } from 'vitest'
import {
  EDGE_PX,
  HIDE_AFTER_MS,
  SIDE_PX,
  controlsShown,
  pointerZones,
  railZone,
  type ControlsShown,
  type ControlsState,
  type PointerZones
} from './fullscreen'

const NONE: PointerZones = { top: false, bottom: false, left: false, right: false }
const zones = (over: Partial<PointerZones>): PointerZones => ({ ...NONE, ...over })

const state = (over: Partial<ControlsState> = {}): ControlsState => ({
  reading: true,
  zones: NONE,
  focused: null,
  somethingOpen: false,
  direction: 'ltr',
  ...over
})

const HIDDEN: ControlsShown = { toolbar: false, indicator: false, arrowStart: false, arrowEnd: false }
const only = (...names: Array<keyof ControlsShown>): ControlsShown =>
  names.reduce<ControlsShown>((shown, name) => ({ ...shown, [name]: true }), HIDDEN)
const ALL = only('toolbar', 'indicator', 'arrowStart', 'arrowEnd')

describe('fullscreen rules', () => {
  // Catches: arrows not mirrored in RTL, a zone that shows the wrong control, focus or an open
  // thing ignored, controls hidden outside "reading".
  const rows: Array<[string, Partial<ControlsState>, ControlsShown]> = [
    ['not reading: everything', { reading: false }, ALL],
    ['reading, nothing', {}, HIDDEN],
    ['top edge', { zones: zones({ top: true }) }, only('toolbar')],
    ['bottom edge', { zones: zones({ bottom: true }) }, only('indicator')],
    ['left strip, ltr', { zones: zones({ left: true }) }, only('arrowStart')],
    ['right strip, ltr', { zones: zones({ right: true }) }, only('arrowEnd')],
    ['left strip, rtl', { zones: zones({ left: true }), direction: 'rtl' }, only('arrowEnd')],
    ['right strip, rtl', { zones: zones({ right: true }), direction: 'rtl' }, only('arrowStart')],
    ['a corner', { zones: zones({ top: true, left: true }) }, only('toolbar', 'arrowStart')],
    ['focus in the toolbar', { focused: 'toolbar' }, only('toolbar')],
    ['focus in the row', { focused: 'indicator' }, only('indicator')],
    ['focus on the start arrow', { focused: 'arrowStart' }, only('arrowStart')],
    ['focus on the end arrow, rtl', { focused: 'arrowEnd', direction: 'rtl' }, only('arrowEnd')],
    ['something open', { somethingOpen: true }, only('toolbar', 'indicator')]
  ]

  it.each(rows)('F041_AC2_controlsShownTable: %s', (_label, over, expected) => {
    expect(controlsShown(state(over))).toEqual(expected)
  })

  // Catches: other edge sizes, the right zone measured from the window instead of the reading area.
  it('F041_AC2_controlsShownTable: the zones and the wait', () => {
    expect([HIDE_AFTER_MS, EDGE_PX, SIDE_PX]).toEqual([1500, 48, 80])
    const area = { left: 0, right: 1000 }
    const at = (x: number, y: number) => pointerZones({ x, y }, 800, area)
    expect(at(500, 400)).toEqual(NONE)
    expect(at(500, 47)).toEqual(zones({ top: true }))
    expect(at(500, 49)).toEqual(NONE)
    expect(at(500, 753)).toEqual(zones({ bottom: true }))
    expect(at(500, 751)).toEqual(NONE)
    expect(at(79, 400)).toEqual(zones({ left: true }))
    expect(at(81, 400)).toEqual(NONE)
    expect(at(921, 400)).toEqual(zones({ right: true }))
    expect(at(919, 400)).toEqual(NONE)
    // A side panel narrows the reading area: the right strip is at its edge, not the window's.
    expect(pointerZones({ x: 650, y: 400 }, 800, { left: 0, right: 700 })).toEqual(zones({ right: true }))
    expect(pointerZones(null, 800, area)).toEqual(NONE)
  })

  // Catches: another edge size, a left zone that leaks into Classic (no `railZone`), and the top
  // edge still bringing the rail in Margin.
  it('F061_AC6_leftZoneInMargin', () => {
    expect([47, 48].map((x) => railZone({ x, y: 300 }))).toEqual([true, false])
    expect(railZone(null)).toBe(false)

    const top = zones({ top: true })
    expect(controlsShown(state({ railZone: true }))).toEqual(only('toolbar'))
    expect(controlsShown(state({ railZone: false, zones: top }))).toEqual(HIDDEN)
    expect(controlsShown(state({ railZone: undefined, zones: top }))).toEqual(only('toolbar'))
    // What holds the toolbar holds the rail.
    expect(controlsShown(state({ railZone: false, focused: 'toolbar' }))).toEqual(only('toolbar'))
    expect(controlsShown(state({ railZone: false, somethingOpen: true }))).toEqual(only('toolbar', 'indicator'))
    expect(controlsShown(state({ railZone: false, reading: false }))).toEqual(ALL)
  })
})
