import { describe, expect, it } from 'vitest'
import type { OcrLine } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
import type { Box } from './link-geometry'
import { ocrLayerNodes, ocrSearchItems, type OcrLayerNode } from './ocr-layout'
import { normalizeText } from './search-text'

// Words are given as the boxes they must be drawn in (px, relative to the page box, the page shown
// at half a PDF unit per px); each rotation gets the PDF rects that land on those boxes.
const SCALE = 0.5
const ORIGIN = { originX: 10, originY: 20 }
const PAGE_H = 800 // unrotated view-box height in PDF units (width 600)
const metrics = { ascent: 0.9, descent: 0.3 } // font box 1.2 x font size
const measure = (text: string, fontSize: number): number => text.length * fontSize * 0.5

interface Screen {
  text: string
  box: Box
}
const LINE1: Screen[] = [
  { text: 'The', box: { x: 30, y: 35, width: 60, height: 15 } },
  { text: 'quick', box: { x: 100, y: 32, width: 60, height: 16 } },
  { text: 'fox', box: { x: 160, y: 35, width: 40, height: 15 } } // touches "quick": a gap of 0
]
const LINE2: Screen[] = [
  { text: 'over', box: { x: 30, y: 80, width: 70, height: 20 } },
  { text: 'DOG', box: { x: 95, y: 79, width: 55, height: 21 } } // starts 5 px inside "over": a gap of -5
]

/** The PDF rect (absolute user space) that `linkBox` maps onto the screen box `b`. */
function pdfRect(b: Box, rotation: 0 | 90): [number, number, number, number] {
  const { originX, originY } = ORIGIN
  if (rotation === 90) {
    // shown turned clockwise: screen x runs along PDF y, screen y along PDF x
    return [
      originX + b.y / SCALE,
      originY + b.x / SCALE,
      originX + (b.y + b.height) / SCALE,
      originY + (b.x + b.width) / SCALE
    ]
  }
  return [
    originX + b.x / SCALE,
    originY + PAGE_H - (b.y + b.height) / SCALE,
    originX + (b.x + b.width) / SCALE,
    originY + PAGE_H - b.y / SCALE
  ]
}

function setup(rotation: 0 | 90) {
  const geometry: PageGeometry = { width: 600, height: PAGE_H, rotation, ...ORIGIN }
  const shown =
    rotation === 90
      ? { width: PAGE_H * SCALE, height: 600 * SCALE }
      : { width: 600 * SCALE, height: PAGE_H * SCALE }
  const toLine = (words: Screen[]): OcrLine => ({
    words: words.map((w) => ({ text: w.text, rect: pdfRect(w.box, rotation), conf: 90 }))
  })
  return { geometry, shown, lines: [toLine(LINE1), toLine(LINE2)] }
}

type Span = Extract<OcrLayerNode, { kind: 'word' | 'space' }>
const asSpan = (node: OcrLayerNode): Span => {
  if (node.kind === 'br') throw new Error('expected a word or a space, got a br')
  return node
}

describe('OCR text layer layout (F-020)', () => {
  for (const rotation of [0, 90] as const) {
    it(`F020_AC1_ocrLayerLayout_rotation${String(rotation)}`, () => {
      const { geometry, shown, lines } = setup(rotation)
      const nodes = ocrLayerNodes({ lines }, geometry, shown, metrics, measure)

      // order: word, space, word, ..., br (one br after every line, the last one too)
      expect(nodes.map((n) => n.kind)).toEqual([
        'word', 'space', 'word', 'space', 'word', 'br',
        'word', 'space', 'word', 'br'
      ])
      expect(nodes.filter((n) => n.kind !== 'br').map((n) => asSpan(n).text)).toEqual([
        'The', ' ', 'quick', ' ', 'fox',
        'over', ' ', 'DOG'
      ])

      const close = (box: Box, want: Box, what: string) => {
        expect(box.x, `${what}: x`).toBeCloseTo(want.x, 3)
        expect(box.y, `${what}: y`).toBeCloseTo(want.y, 3)
        expect(box.width, `${what}: width`).toBeCloseTo(want.width, 3)
        expect(box.height, `${what}: height`).toBeCloseTo(want.height, 3)
      }

      // Line 1: the band runs from the highest word top (32) to the lowest bottom (50), so every
      // span on the line is 18 high at top 32. Font size = 18 / (0.9 + 0.3) = 15 and
      // top = 32 - (15 - 18) / 2 = 33.5.
      const band1 = { y: 32, height: 18 }
      const [the, sp1, quick, sp2, fox] = nodes.slice(0, 5).map(asSpan)
      close(the.box, { x: 30, ...band1, width: 60 }, 'The')
      close(quick.box, { x: 100, ...band1, width: 60 }, 'quick')
      close(fox.box, { x: 160, ...band1, width: 40 }, 'fox')
      for (const node of [the, sp1, quick, sp2, fox]) {
        expect(node.fontSize, `"${node.text}": font size`).toBeCloseTo(15, 3)
        expect(node.top, `"${node.text}": top`).toBeCloseTo(33.5, 3)
      }
      expect(the.left).toBeCloseTo(30, 3)
      expect(quick.left).toBeCloseTo(100, 3)
      expect(fox.left).toBeCloseTo(160, 3)
      // scaleX = box width / measured width: "The" 3 * 7.5, "quick" 5 * 7.5, "fox" 3 * 7.5
      expect(the.scaleX).toBeCloseTo(60 / 22.5, 3)
      expect(quick.scaleX).toBeCloseTo(60 / 37.5, 3)
      expect(fox.scaleX).toBeCloseTo(40 / 22.5, 3)
      // the first space spans the 10 px gap between "The" and "quick" (" " measures 7.5)
      close(sp1.box, { x: 90, ...band1, width: 10 }, 'space 1')
      expect(sp1.left).toBeCloseTo(90, 3)
      expect(sp1.scaleX).toBeCloseTo(10 / 7.5, 3)
      // a gap of 0 gives a space of width 0 and scaleX 0 (not NaN, not Infinity)
      expect(sp2.box.width).toBeCloseTo(0, 3)
      expect(sp2.scaleX).toBe(0)

      // Line 2: band 79..100 (height 21), font size 21 / 1.2 = 17.5, top = 79 - (17.5 - 21) / 2.
      const band2 = { y: 79, height: 21 }
      const [over, sp3, dog] = nodes.slice(6, 9).map(asSpan)
      close(over.box, { x: 30, ...band2, width: 70 }, 'over')
      close(dog.box, { x: 95, ...band2, width: 55 }, 'DOG')
      for (const node of [over, sp3, dog]) {
        expect(node.fontSize, `"${node.text}": font size`).toBeCloseTo(17.5, 3)
        expect(node.top, `"${node.text}": top`).toBeCloseTo(80.75, 3)
      }
      expect(over.scaleX).toBeCloseTo(70 / 35, 3)
      expect(dog.scaleX).toBeCloseTo(55 / 26.25, 3)
      // words that overlap leave a space of width 0 (never negative)
      expect(sp3.box.width).toBe(0)
      expect(sp3.scaleX).toBe(0)
    })
  }

  // Text running down (turn 90) or up (turn 270) the shown page: covers fromTextFrame,
  // originFromTextFrame and the rotate value of those two turns.
  const turned: Array<{ turn: 90 | 270; words: Screen[]; want: Array<{ text: string; left: number; top: number; box: Box }> }> = [
    {
      turn: 90,
      words: [
        { text: 'A', box: { x: 100, y: 50, width: 20, height: 60 } },
        { text: 'B', box: { x: 100, y: 120, width: 20, height: 40 } }
      ],
      want: [
        { text: 'A', left: 300 - 181.6667, top: 50, box: { x: 100, y: 50, width: 20, height: 60 } },
        { text: ' ', left: 300 - 181.6667, top: 110, box: { x: 100, y: 110, width: 20, height: 10 } },
        { text: 'B', left: 300 - 181.6667, top: 120, box: { x: 100, y: 120, width: 20, height: 40 } }
      ]
    },
    {
      turn: 270,
      words: [
        { text: 'A', box: { x: 100, y: 120, width: 20, height: 40 } },
        { text: 'B', box: { x: 100, y: 50, width: 20, height: 60 } }
      ],
      want: [
        { text: 'A', left: 101.6667, top: 160, box: { x: 100, y: 120, width: 20, height: 40 } },
        { text: ' ', left: 101.6667, top: 120, box: { x: 100, y: 110, width: 20, height: 10 } },
        { text: 'B', left: 101.6667, top: 110, box: { x: 100, y: 50, width: 20, height: 60 } }
      ]
    }
  ]
  for (const { turn, words, want } of turned) {
    it(`F020_AC1_ocrLayerLayout_textTurn${String(turn)}`, () => {
      const geometry: PageGeometry = { width: 600, height: PAGE_H, rotation: 0, ...ORIGIN }
      const shown = { width: 600 * SCALE, height: PAGE_H * SCALE }
      const line: OcrLine = { words: words.map((w) => ({ text: w.text, rect: pdfRect(w.box, 0), conf: 90 })) }
      const spans = ocrLayerNodes({ lines: [line] }, geometry, shown, metrics, measure)
        .filter((n) => n.kind !== 'br')
        .map(asSpan)
      expect(spans).toHaveLength(want.length)
      spans.forEach((span, i) => {
        const w = want[i]
        expect(span.text).toBe(w.text)
        expect(span.rotate, `${w.text}: rotate`).toBe(turn)
        expect(span.left, `${w.text}: left`).toBeCloseTo(w.left, 3)
        expect(span.top, `${w.text}: top`).toBeCloseTo(w.top, 3)
        expect(span.box.x, `${w.text}: box x`).toBeCloseTo(w.box.x, 3)
        expect(span.box.y, `${w.text}: box y`).toBeCloseTo(w.box.y, 3)
        expect(span.box.width, `${w.text}: box width`).toBeCloseTo(w.box.width, 3)
        expect(span.box.height, `${w.text}: box height`).toBeCloseTo(w.box.height, 3)
      })
    })
  }

  it('F020_AC1_ocrLayerLayout_noLinesNoNodes', () => {
    const { geometry, shown } = setup(0)
    expect(ocrLayerNodes({ lines: [] }, geometry, shown, metrics, measure)).toEqual([])
  })

  it('F020_AC3_ocrWordsToSearchItems', () => {
    const word = (text: string, x: number) => ({
      text,
      rect: [x, 100, x + 40, 120] as [number, number, number, number],
      conf: 90
    })
    const lines: OcrLine[] = [
      { words: [word('Two', 10), word('lines', 60)] },
      { words: [word('of', 10), word('TEXT', 60)] }
    ]
    const items = ocrSearchItems({ lines })
    // the layer's text nodes, in order: word, ' ', word (the last word of a line ends it), ...
    expect(items).toEqual([
      { str: 'Two', hasEOL: false },
      { str: ' ', hasEOL: false },
      { str: 'lines', hasEOL: true },
      { str: 'of', hasEOL: false },
      { str: ' ', hasEOL: false },
      { str: 'TEXT', hasEOL: true }
    ])

    // the same list derived from the layer's nodes the way markBoxes reads the DOM: text nodes in
    // order, a br ends the item before it
    const geometry: PageGeometry = { width: 600, height: 800, rotation: 0, originX: 0, originY: 0 }
    const nodes = ocrLayerNodes({ lines }, geometry, { width: 300, height: 400 }, metrics, measure)
    const derived: Array<{ str: string; hasEOL: boolean }> = []
    for (const node of nodes) {
      if (node.kind === 'br') derived[derived.length - 1].hasEOL = true
      else derived.push({ str: node.text, hasEOL: false })
    }
    expect(items).toEqual(derived)

    // what search sees: words and lines each joined by one space, lowercased
    expect(normalizeText(items).text).toBe('two lines of text ')
  })
})
