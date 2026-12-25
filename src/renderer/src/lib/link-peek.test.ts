// F-045: the pure rules of link peek: when a link can peek (AC-4), the picture's caps (AC-5) and
// where the card goes (AC-6).
import { describe, expect, it } from 'vitest'
import type { LinkTarget } from '../pdf/types'
import { canPeek, PEEK_CARD, peekPixels, peekPlacement, peekSize } from './link-peek'
import type { Rect } from './meaning-placement'
import { renderPixelSize } from './render-size'

const page = (n: number): LinkTarget => ({ kind: 'page', page: n })

describe('canPeek (F-045)', () => {
  // Catches: a preview for web or "other" links, for a page the book doesn't have, for a page already
  // on screen (only the first page of the spread checked), or a rule that says no to everything.
  it('F045_AC4_canPeekTable', () => {
    const table: Array<[string, LinkTarget, number[], number, boolean]> = [
      ['web link', { kind: 'web', url: 'https://example.com/' }, [1], 5, false],
      ['other link', { kind: 'other' }, [1], 5, false],
      ['above the page count', page(6), [1], 5, false],
      ['page 0', page(0), [1], 5, false],
      ['shown page, single', page(1), [1], 5, false],
      ['first page of the shown spread', page(2), [2, 3], 5, false],
      ['second page of the shown spread', page(3), [2, 3], 5, false],
      ['good target from a single page', page(3), [1], 5, true],
      ['good target from a spread', page(1), [2, 3], 5, true],
      ['the last page', page(5), [2, 3], 5, true]
    ]
    for (const [name, target, shown, count, expected] of table) {
      expect(canPeek(target, shown, count), name).toBe(expected)
    }
  })
})

describe('peekSize (F-045)', () => {
  // Catches: no width cap, no height cap (a tall page), the ratio lost, the 40 % of the window rule
  // missing, a device pixel ratio above 2 used as it is, a pixel cap smaller than the CSS box.
  it('F045_AC5_sizeCaps', () => {
    const cases: Array<[string, { width: number; height: number }, number, number, number, number]> = [
      // name, page, window width, dpr, expected css width, expected css height
      ['portrait, width is the limit', { width: 612, height: 792 }, 1600, 1, 360, 465.9],
      ['tall page, height is the limit', { width: 400, height: 1000 }, 1600, 1, 192, 480],
      ['landscape', { width: 792, height: 612 }, 1600, 1, 360, 278.2],
      ['narrow window: 40 % of 600', { width: 612, height: 792 }, 600, 1, 240, 310.6],
      ['dpr 3', { width: 360, height: 480 }, 1600, 3, 360, 480]
    ]
    for (const [name, size, windowWidth, dpr, width, height] of cases) {
      const got = peekSize(size, windowWidth)
      expect(Math.abs(got.cssWidth - width), `${name}: width ${got.cssWidth}`).toBeLessThanOrEqual(1)
      expect(Math.abs(got.cssHeight - height), `${name}: height ${got.cssHeight}`).toBeLessThanOrEqual(1)
      expect(got.cssWidth, name).toBeLessThanOrEqual(360.001)
      expect(got.cssHeight, name).toBeLessThanOrEqual(480.001)
      const d = Math.min(dpr, 2)
      const cap = peekPixels({ width: got.cssWidth, height: got.cssHeight }, dpr)
      expect(cap, `${name}: pixel cap`).toBe(Math.round(got.cssWidth * d) * Math.round(got.cssHeight * d))
    }
    // what the engine will really draw at dpr 3 stays inside 720 x 960
    const big = peekSize({ width: 360, height: 480 }, 1600)
    const cap = peekPixels({ width: big.cssWidth, height: big.cssHeight }, 3)
    const pixels = renderPixelSize(big.cssWidth, big.cssHeight, 3, cap)
    expect(pixels.width).toBeLessThanOrEqual(720)
    expect(pixels.height).toBeLessThanOrEqual(960)
    expect(pixels.width).toBeGreaterThan(700)
  })
})

describe('peekPlacement (F-045)', () => {
  const rect = (left: number, top: number, width = 120, height = 16): Rect => ({
    left,
    top,
    right: left + width,
    bottom: top + height
  })
  /** The card's box around the placed picture. */
  const cardOf = (p: ReturnType<typeof peekPlacement>): Rect => ({
    left: p.left,
    top: p.top,
    right: p.left + Math.max(PEEK_CARD.minWidth, p.picture.width + PEEK_CARD.extraWidth),
    bottom: p.top + p.picture.height + PEEK_CARD.extraHeight
  })
  const overlaps = (a: Rect, b: Rect): boolean =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

  function check(
    name: string,
    link: Rect,
    picture: { width: number; height: number },
    win: { width: number; height: number },
    direction: 'ltr' | 'rtl'
  ): ReturnType<typeof peekPlacement> {
    const placed = peekPlacement(link, picture, win, direction)
    const card = cardOf(placed)
    const at = `${name} ${direction} ${JSON.stringify(placed)}`
    expect(card.left, at).toBeGreaterThanOrEqual(8 - 0.5)
    expect(card.top, at).toBeGreaterThanOrEqual(8 - 0.5)
    expect(card.right, at).toBeLessThanOrEqual(win.width - 8 + 0.5)
    expect(card.bottom, at).toBeLessThanOrEqual(win.height - 8 + 0.5)
    expect(overlaps(card, link), `covers the link: ${at}`).toBe(false)
    expect(placed.picture.width, at).toBeGreaterThan(0)
    expect(placed.picture.width, at).toBeLessThanOrEqual(picture.width + 0.5)
    expect(placed.picture.height, at).toBeLessThanOrEqual(picture.height + 0.5)
    // the page's ratio survives shrinking (within a pixel of rounding)
    expect(
      Math.abs(placed.picture.width - (placed.picture.height * picture.width) / picture.height),
      `ratio: ${at}`
    ).toBeLessThanOrEqual(1.5)
    return placed
  }

  // Catches: a card that leaves the window at an edge or corner, that covers its link, that is placed
  // without the card's padding and caption, that ignores the reading direction for the side places,
  // or that shrinks the picture when a side still holds it.
  it('F045_AC6_placementTable', () => {
    const small = { width: 640, height: 480 }
    const picture = { width: 256, height: 331 } // what peekSize gives a Letter page in 640 px
    const spots: Array<[string, Rect]> = [
      ['top left', rect(0, 0)],
      ['top', rect(260, 2)],
      ['top right', rect(520, 0)],
      ['left', rect(0, 232)],
      ['centre', rect(260, 232)],
      ['right', rect(520, 232)],
      ['bottom left', rect(0, 464)],
      ['bottom', rect(260, 462)],
      ['bottom right', rect(520, 464)],
      ['a wide link across the middle', rect(20, 232, 600)]
    ]
    for (const direction of ['ltr', 'rtl'] as const) {
      for (const [name, link] of spots) check(name, link, picture, small, direction)
    }

    const full = { width: 360, height: 466 }
    for (const direction of ['ltr', 'rtl'] as const) {
      const below = check('room below', rect(700, 40), full, { width: 1600, height: 900 }, direction)
      expect(below.side).toBe('below')
      expect(below.picture).toEqual(full)
      const above = check('room above only', rect(700, 800), full, { width: 1600, height: 900 }, direction)
      expect(above.side).toBe('above')
      expect(above.picture).toEqual(full)
      // neither above nor below holds 522 px: beside the link, on the reading-end side first
      const beside = check('beside', rect(700, 290), full, { width: 1600, height: 600 }, direction)
      expect(beside.side).toBe(direction === 'ltr' ? 'right' : 'left')
      expect(beside.picture).toEqual(full)
    }
  })
})
