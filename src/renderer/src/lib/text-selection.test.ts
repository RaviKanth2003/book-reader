import { describe, expect, it } from 'vitest'
import type { Box } from './link-geometry'
import { MAX_HIGHLIGHT_TEXT, selectionText, splitByPage } from './text-selection'

describe('selectionText', () => {
  it('F008_AC1_selectionTextCollapsedAndCut', () => {
    expect(selectionText('  a \n\t b ')).toBe('a b')
    expect(selectionText('The quick  brown\r\n\r\nfox')).toBe('The quick brown fox')
    expect(selectionText('single')).toBe('single')

    // Whitespace only (or nothing) is blank.
    expect(selectionText(' \n\t  ')).toBe('')
    expect(selectionText('')).toBe('')

    // Cut to 2,000 characters.
    expect(MAX_HIGHLIGHT_TEXT).toBe(2000)
    const long = 'x'.repeat(2500)
    expect(selectionText(long)).toBe('x'.repeat(2000))
    expect(selectionText(long)).toHaveLength(2000)
    // Collapsing happens before the cut, so spaces never eat into the 2,000.
    expect(selectionText(`${' '.repeat(50)}${'y'.repeat(2100)}`)).toBe('y'.repeat(2000))
  })
})

describe('splitByPage', () => {
  const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height })
  // Two page boxes 20 px apart (a gap from x 450 to 470), 400 x 600 each.
  const LEFT = box(50, 20, 400, 600)
  const RIGHT = box(470, 20, 400, 600)
  const layouts = {
    ltr: { p2: LEFT, p3: RIGHT },
    rtl: { p2: RIGHT, p3: LEFT }
  }

  for (const [name, { p2, p3 }] of Object.entries(layouts)) {
    it(`F008_AC3_rectsMatchedToPagesByBox_${name}`, () => {
      // The page boxes are given in DOM order, which is the same for both directions.
      const pageBoxes = [
        { page: 2, box: p2 },
        { page: 3, box: p3 }
      ]
      const onPage2 = box(p2.x + 30, p2.y + 80, 200, 12)
      const onPage3 = box(p3.x + 10, p3.y + 40, 150, 12)
      const inTheGap = box(455, 100, 10, 12)
      const aboveEverything = box(100, 5, 50, 8)

      // The rects come in any order: the box they lie in decides, not their position in the list.
      const split = splitByPage([onPage3, inTheGap, onPage2, aboveEverything], pageBoxes)
      expect(split.get(2)).toEqual([box(30, 80, 200, 12)])
      expect(split.get(3)).toEqual([box(10, 40, 150, 12)])
    })

    it(`F008_AC3_rectsClippedToTheirPage_${name}`, () => {
      const pageBoxes = [
        { page: 2, box: p2 },
        { page: 3, box: p3 }
      ]
      // A rect that runs out of its page box into the gap is cut at the box edge.
      const outEdge = p2.x < p3.x ? box(p2.x + p2.width - 10, 100, 30, 12) : box(p2.x - 20, 100, 30, 12)
      const split = splitByPage([outEdge], pageBoxes)
      const kept = split.get(2)
      expect(kept).toHaveLength(1)
      expect(kept?.[0].width).toBeCloseTo(10, 6)
      expect(kept?.[0].height).toBeCloseTo(12, 6)
      expect(kept?.[0].y).toBeCloseTo(80, 6)
      // Nothing of it lies on the other page (it only touches the gap), so that page gets nothing.
      expect(split.get(3) ?? []).toEqual([])
    })
  }

  it('F008_AC3_rectsMatchedToPagesByBox_onePageOnly', () => {
    const split = splitByPage([box(60, 100, 100, 12)], [
      { page: 2, box: LEFT },
      { page: 3, box: RIGHT }
    ])
    expect(split.get(2)).toEqual([box(10, 80, 100, 12)])
    expect(split.get(3) ?? []).toEqual([])
    // No rects at all, or none inside any box: nothing is kept.
    expect([...splitByPage([], [{ page: 2, box: LEFT }]).values()].flat()).toEqual([])
    expect([...splitByPage([box(455, 100, 10, 12)], [{ page: 2, box: LEFT }]).values()].flat()).toEqual([])
  })
})

describe('splitByPage over a text page and an OCR page (F-020)', () => {
  const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height })
  const LEFT = box(50, 20, 400, 600)
  const RIGHT = box(470, 20, 400, 600)
  // Page 2 is a text page and page 3 a recognized scanned page: the rects come from different layers
  // (a .textLayer and an .ocrTextLayer), but only the page boxes decide where they go.
  for (const [name, p2, p3] of [
    ['ltr', LEFT, RIGHT],
    ['rtl', RIGHT, LEFT]
  ] as const) {
    it(`F020_AC5_splitByPageTextAndOcrParts_${name}`, () => {
      const pageBoxes = [
        { page: 2, box: p2 },
        { page: 3, box: p3 }
      ]
      const fromTextLayer = box(p2.x + 40, p2.y + 500, 300, 12)
      const fromOcrLayer = box(p3.x + 15, p3.y + 60, 120, 14)
      // OCR rect first in the list: list order is not page order
      const split = splitByPage([fromOcrLayer, fromTextLayer], pageBoxes)
      expect(split.get(2)).toEqual([box(40, 500, 300, 12)])
      expect(split.get(3)).toEqual([box(15, 60, 120, 14)])

      // each part is clipped to its own page box: an OCR rect that runs past the bottom of its page
      const spill = box(p3.x + 30, p3.y + p3.height - 6, 90, 20)
      const clipped = splitByPage([fromTextLayer, spill], pageBoxes)
      expect(clipped.get(2)).toEqual([box(40, 500, 300, 12)])
      expect(clipped.get(3)).toEqual([box(30, p3.height - 6, 90, 6)])
    })
  }
})
