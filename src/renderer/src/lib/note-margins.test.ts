// F-065: when the margins show, and the layout between them.
import { describe, expect, it } from 'vitest'
import type { Look } from '../../../shared/themes'
import { layoutBesideNotes, noteBounds, noteColumnLeft, noteMarginsState, NOTE_MARGIN_PX, NOTE_MARGINS_FROM_PX } from './note-margins'
import { layoutSpread, SPREAD_LAYOUT } from './spread-layout'
import { computeSpreads } from './spreads'

/** A 1280 x 800 window in Margin: the reading area less the 48 px bar. */
const AREA = { width: 1224, height: 752 }
const SIZES = Array.from({ length: 4 }, () => ({ width: 432, height: 648 }))

describe('the size rule (F-065)', () => {
  // Catches: 180 px taken off once, the pages not moved right by 180, a lone page sized for the
  // whole area (a page turn would change the size), and columns on the inner side.
  it('F065_AC2_sizeRule', () => {
    expect(NOTE_MARGIN_PX).toBe(180)
    for (const direction of ['ltr', 'rtl'] as const) {
      const spreads = computeSpreads(SIZES, direction, 'spread')
      expect(layoutSpread(spreads[1]!, SIZES, AREA, SPREAD_LAYOUT)[0]?.width, 'margins off').toBe(469)
      const layouts = spreads.map((spread) => layoutBesideNotes(spread, SIZES, AREA, SPREAD_LAYOUT))
      for (const page of layouts.flat()) expect([page.width, page.height], `page ${page.page}`).toEqual([404, 606])

      const pair = layouts[1]!
      expect(pair.map((p) => p.x).sort((a, b) => a - b)).toEqual([204, 616])
      expect(noteBounds(pair, AREA.width)).toEqual({ left: 204, right: 1020 })
      // A lone page keeps the same room on both sides.
      expect(noteBounds(layouts[0]!, AREA.width)).toEqual({ left: 204, right: 1020 })

      const [first, second] = [...pair].sort((a, b) => a.x - b.x)
      expect(noteColumnLeft(first!, 'left', direction)).toBe(204 - 180)
      expect(noteColumnLeft(second!, 'right', direction)).toBe(1020)
      expect(noteColumnLeft(first!, 'center', direction), 'a wide page: the reading-end side').toBe(
        direction === 'ltr' ? 204 + 404 : 204 - 180
      )
    }
  })

  // Catches: an off-by-one at 1,220, one page or another zoom with margins, and margins outside Margin.
  it('F065_AC6_whenMarginsShow', () => {
    const base = { look: 'margin', on: true, zoom: 'fit-spread', mode: 'spread', areaWidth: 1224 } as const
    expect(NOTE_MARGINS_FROM_PX).toBe(1220)
    expect(noteMarginsState(base)).toBe('shown')
    expect(noteMarginsState({ ...base, areaWidth: 1220 })).toBe('shown')
    expect(noteMarginsState({ ...base, areaWidth: 1219 })).toBe('narrow')
    expect(noteMarginsState({ ...base, mode: 'single', areaWidth: 899 })).toBe('narrow')
    expect(noteMarginsState({ ...base, mode: 'single' })).toBe('narrow')
    for (const zoom of ['fit-width', 'percent'] as const) {
      expect(noteMarginsState({ ...base, zoom })).toBe('zoom')
      expect(noteMarginsState({ ...base, zoom, areaWidth: 1000 }), 'zoom is told first').toBe('zoom')
    }
    expect(noteMarginsState({ ...base, on: false })).toBe('off')
    // F-067: the old looks are no values any more; the rule itself stays until F-068.
    for (const look of ['other']) expect(noteMarginsState({ ...base, look: look as Look })).toBe('off')
  })
})
