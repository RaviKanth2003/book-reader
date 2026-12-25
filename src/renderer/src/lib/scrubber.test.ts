// F-038: the page scrubber's rules (chapters, texts, px/page maths, marks, keys, jump target).
import { describe, expect, it } from 'vitest'
import type { OutlineEntry, OutlineTarget } from '../pdf/types'
import {
  chapterAt,
  chapterList,
  chapterProgressText,
  decideScrubberKey,
  highlightSources,
  offsetOfPage,
  pageAtOffset,
  progressText,
  scrubberMarks,
  scrubTarget,
  stepPreview,
  type Chapter
} from './scrubber'
import type { Spread } from './spreads'

const to = (page: number): OutlineTarget => ({ kind: 'page', page })
const WEB: OutlineTarget = { kind: 'web', url: 'https://example.com/' }
const NONE: OutlineTarget = { kind: 'none' }

let ids = 0
const e = (title: string, target: OutlineTarget, children: OutlineEntry[] = []): OutlineEntry => ({
  id: String(ids++),
  title,
  target,
  children
})

/** outline.pdf's outline (scripts/lib/fixture-spec.mjs). */
const OUTLINE: OutlineEntry[] = [
  e('Preface', to(2)),
  e('Part One', to(4), [e('Chapter 1 Lantern', to(4)), e('Chapter 2 Orchid', to(6), [e('Section 2.1', to(7))])]),
  e('Broken entry', NONE),
  e('Website', WEB),
  e('Part Two', to(8))
]
const CHAPTERS: Chapter[] = [
  { title: 'Preface', page: 2, end: 3 },
  { title: 'Part One', page: 4, end: 7 },
  { title: 'Part Two', page: 8, end: 8 }
]
const LABELS = ['Cover', 'i', 'ii', '1', '2', '3', '4', '5']
const spread = (...pages: number[]): Spread => ({
  pages,
  slots: pages.map((page) => ({ page, side: 'center' as const }))
})

describe('F-038 chapters', () => {
  // Catches: the deepest or first level taken; web/none entries counted or their children dropped;
  // no page sort; the last same-page entry winning; progress from the first page of the spread.
  it('F038_AC1_chaptersAndProgressText', () => {
    expect(chapterList(OUTLINE, 8)).toEqual(CHAPTERS)

    // One root "Contents" entry: the level below.
    expect(chapterList([e('Contents', to(1), [e('A', to(2)), e('B', to(5))])], 9)).toEqual([
      { title: 'A', page: 2, end: 4 },
      { title: 'B', page: 5, end: 9 }
    ])
    // Children of skipped entries are still looked at, and a level is collected across parents.
    expect(
      chapterList([e('X', NONE, [e('A', to(2))]), e('Y', WEB, [e('B', to(6))])], 7)
    ).toEqual([
      { title: 'A', page: 2, end: 5 },
      { title: 'B', page: 6, end: 7 }
    ])
    // Out of page order, two on one page: sorted, first in document order wins.
    expect(chapterList([e('Z', to(6)), e('A', to(2)), e('Second on 6', to(6))], 10)).toEqual([
      { title: 'A', page: 2, end: 5 },
      { title: 'Z', page: 6, end: 10 }
    ])
    // No level with at least 2 page entries.
    expect(chapterList([], 8)).toEqual([])
    expect(chapterList([e('Only', to(1), [e('Child', to(2))])], 8)).toEqual([])
    expect(chapterList([e('Web', WEB), e('Broken', NONE), e('One', to(3))], 8)).toEqual([])

    expect(chapterAt(CHAPTERS, 1)).toBeNull()
    expect([2, 3, 4, 7, 8].map((page) => chapterAt(CHAPTERS, page)?.title)).toEqual([
      'Preface',
      'Preface',
      'Part One',
      'Part One',
      'Part Two'
    ])

    const partOne = CHAPTERS[1]!
    expect(progressText(partOne, 5)).toBe('2 pages left')
    expect(progressText(partOne, 6)).toBe('1 page left')
    expect(progressText(partOne, 7)).toBe('ends here')
    expect(progressText(partOne, 8)).toBe('ends here')

    const text = (pages: number[], chapters = CHAPTERS): string =>
      chapterProgressText(chapters, spread(...pages), 8, LABELS)
    expect(text([4, 5])).toBe('Part One · 2 pages left · 1–2 (4–5 of 8)')
    expect(text([6, 7])).toBe('Part One · ends here · 3–4 (6–7 of 8)')
    expect(text([2, 3])).toBe('Preface · ends here · i–ii (2–3 of 8)')
    expect(text([1])).toBe('Cover (1 of 8)')
    expect(text([4])).toBe('Part One · 3 pages left · 1 (4 of 8)')
    expect(text([6])).toBe('Part One · 1 page left · 3 (6 of 8)')
    // No chapters: formatIndicator's text alone.
    expect(text([4, 5], [])).toBe('1–2 (4–5 of 8)')
    // A right-to-left spread lists the pages in reading order; an unordered list must still give
    // the lowest page's chapter and count from the highest page.
    expect(chapterProgressText(CHAPTERS, spread(5, 4), 8, null)).toBe('Part One · 2 pages left · 5–4 of 8')
    // A spread across a chapter start: the lowest page decides the chapter, in both listed orders.
    // Catches spread.pages[0] (or the highest page) deciding.
    for (const pages of [[3, 4], [4, 3]]) {
      expect(chapterProgressText(CHAPTERS, spread(...pages), 8, null), `spread ${pages.join()}`).toBe(
        `Preface · ends here · ${pages.join('–')} of 8`
      )
    }
    expect(text([7, 8])).toMatch(/^Part One · /)
  })
})

describe('F-038 bar maths', () => {
  // Catches: p/n instead of (p − 0.5)/n; rtl not mirrored; marks merged across kinds, not merged in
  // one column, the highest page kept, or marks at width 0.
  it('F038_AC3_marksAndOffsetsMirror', () => {
    expect(offsetOfPage(1, 800, 8, 'ltr')).toBeCloseTo(50, 6)
    expect(offsetOfPage(4, 800, 8, 'ltr')).toBeCloseTo(350, 6)
    expect(offsetOfPage(8, 800, 8, 'ltr')).toBeCloseTo(750, 6)
    expect(offsetOfPage(1, 800, 8, 'rtl')).toBeCloseTo(750, 6)
    expect(offsetOfPage(4, 800, 8, 'rtl')).toBeCloseTo(450, 6)
    expect(offsetOfPage(8, 800, 8, 'rtl')).toBeCloseTo(50, 6)

    const byKindPage = <T extends { kind: string; page: number }>(marks: T[]): T[] =>
      [...marks].sort((a, b) => a.kind.localeCompare(b.kind) || a.page - b.page)

    // 1000 pages on 100 px: pages 1..10 share column 0, page 15 is in column 1.
    const marks = byKindPage(
      scrubberMarks(
        [
          { kind: 'highlight', page: 7 },
          { kind: 'highlight', page: 3 },
          { kind: 'highlight', page: 9 },
          { kind: 'chapter', page: 5 },
          { kind: 'highlight', page: 15 }
        ],
        100,
        1000,
        'ltr'
      )
    )
    expect(marks.map((m) => [m.kind, m.page])).toEqual([
      ['chapter', 5],
      ['highlight', 3],
      ['highlight', 15]
    ])
    expect(marks[1]!.x).toBeCloseTo(0.25, 6)
    expect(marks[2]!.x).toBeCloseTo(1.45, 6)

    const mirrored = byKindPage(
      scrubberMarks(
        [
          { kind: 'chapter', page: 2 },
          { kind: 'highlight', page: 5 }
        ],
        800,
        8,
        'rtl'
      )
    )
    expect(mirrored.map((m) => [m.kind, m.page])).toEqual([
      ['chapter', 2],
      ['highlight', 5]
    ])
    expect(mirrored[0]!.x).toBeCloseTo(650, 6)
    expect(mirrored[1]!.x).toBeCloseTo(350, 6)

    expect(scrubberMarks([{ kind: 'chapter', page: 2 }], 0, 8, 'ltr')).toEqual([])
  })

  // Catches: rtl not mirrored, no clamp outside the track, NaN at zero width, or a jump (and a
  // history entry) for a page already on screen.
  it('F038_AC4_pageAtOffsetAndTarget', () => {
    const at = (x: number, direction: 'ltr' | 'rtl'): number => pageAtOffset(x, 1000, 10, direction)
    expect([0, 50, 99, 101, 450, 999].map((x) => at(x, 'ltr'))).toEqual([1, 1, 1, 2, 5, 10])
    expect([999, 950, 850, 550, 50, 0].map((x) => at(x, 'rtl'))).toEqual([1, 1, 2, 5, 10, 10])
    expect([-40, 1000, 1500].map((x) => at(x, 'ltr'))).toEqual([1, 10, 10])
    expect([-40, 1000, 1500].map((x) => at(x, 'rtl'))).toEqual([10, 1, 1])
    expect(pageAtOffset(50, 0, 10, 'ltr')).toBe(1)
    expect(pageAtOffset(50, 0, 10, 'rtl')).toBe(1)

    expect(scrubTarget(4, [4, 5])).toBeNull()
    expect(scrubTarget(5, [4, 5])).toBeNull()
    expect(scrubTarget(5, [5, 4])).toBeNull()
    expect(scrubTarget(6, [4, 5])).toBe(6)
    expect(scrubTarget(3, [4, 5])).toBe(3)
  })

  // Catches: arrows not mirrored in rtl, wrapping past the last chapter, a floor instead of round
  // for the 5% step, Home/End mirrored, or a key taken with a modifier, a modal or no preview.
  it('F038_AC5_stepPreviewAndKeys', () => {
    const ltr = (from: number, key: 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'): number =>
      stepPreview(from, key, CHAPTERS, 8, 'ltr')
    const rtl = (from: number, key: 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'): number =>
      stepPreview(from, key, CHAPTERS, 8, 'rtl')

    expect([ltr(1, 'ArrowRight'), ltr(2, 'ArrowRight'), ltr(5, 'ArrowRight')]).toEqual([2, 4, 8])
    expect([ltr(8, 'ArrowLeft'), ltr(5, 'ArrowLeft'), ltr(4, 'ArrowLeft')]).toEqual([4, 4, 2])
    expect([rtl(2, 'ArrowLeft'), rtl(5, 'ArrowRight')]).toEqual([4, 4])
    // No further chapter start in that direction: the preview stays.
    expect([ltr(8, 'ArrowRight'), ltr(2, 'ArrowLeft'), ltr(1, 'ArrowLeft')]).toEqual([8, 2, 1])
    expect([ltr(5, 'Home'), ltr(5, 'End'), rtl(5, 'Home'), rtl(5, 'End')]).toEqual([1, 8, 1, 8])

    // No chapters: 5% of 239 pages is 12, at least 1, clamped.
    const none = (from: number, key: 'ArrowLeft' | 'ArrowRight', pages: number, d: 'ltr' | 'rtl' = 'ltr'): number =>
      stepPreview(from, key, [], pages, d)
    expect([none(1, 'ArrowRight', 239), none(13, 'ArrowLeft', 239)]).toEqual([13, 1])
    expect([none(5, 'ArrowLeft', 239), none(235, 'ArrowRight', 239)]).toEqual([1, 239])
    expect([none(1, 'ArrowLeft', 239, 'rtl'), none(13, 'ArrowRight', 239, 'rtl')]).toEqual([13, 1])
    expect(none(1, 'ArrowRight', 50)).toBe(4) // 2.5 rounds to 3
    expect(none(3, 'ArrowRight', 8)).toBe(4) // round(0.4) = 0: at least 1

    const key = (name: string, mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) => ({
      key: name,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
      repeat: false,
      ...mods
    })
    const free = { modalOpen: false, hasPreview: true }
    for (const name of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', 'Escape']) {
      expect(decideScrubberKey(key(name), free), name).toBe(name)
      expect(decideScrubberKey(key(name), { modalOpen: true, hasPreview: true }), `${name}, modal`).toBeNull()
      for (const mod of ['ctrlKey', 'altKey', 'shiftKey', 'metaKey'] as const) {
        expect(decideScrubberKey(key(name, { [mod]: true }), free), `${mod}+${name}`).toBeNull()
      }
    }
    expect(decideScrubberKey(key('Escape'), { modalOpen: false, hasPreview: false })).toBeNull()
    expect(decideScrubberKey(key('Enter'), { modalOpen: false, hasPreview: false })).toBe('Enter')
    for (const name of ['PageDown', 'PageUp', ' ', 'ArrowUp', 'ArrowDown', 'Tab', 'h', 's']) {
      expect(decideScrubberKey(key(name), free), name).toBeNull()
    }
  })
})

describe('F-039 bookmark marks', () => {
  // Catches: a bookmark source not mirrored in RTL, or one that displaces or merges with the chapter
  // and highlight marks in the same pixel column. (scrubberMarks is already generic: this guards it.)
  it('F039_AC8_bookmarkMarksBothDirections', () => {
    const others = [
      { kind: 'chapter', page: 2 },
      { kind: 'highlight', page: 6 }
    ]
    const bookmarks = [1, 6].map((page) => ({ kind: 'bookmark', page }))
    for (const direction of ['ltr', 'rtl'] as const) {
      const marks = scrubberMarks([...others, ...bookmarks], 800, 8, direction)
      const found = marks.filter((m) => m.kind === 'bookmark')
      expect(found.map((m) => m.page), direction).toEqual([1, 6])
      expect(found.map((m) => m.x), direction).toEqual(direction === 'ltr' ? [50, 550] : [750, 250])
      expect(marks.filter((m) => m.kind !== 'bookmark'), direction).toEqual(scrubberMarks(others, 800, 8, direction))
    }
  })
})

describe('F-059: highlight marks in colour', () => {
  // Catches: the colour dropped on the way to the mark, the last or newest highlight of a page
  // winning, a pair coloured on its first page only, the later page winning a shared column, and
  // chapter or bookmark marks given a colour.
  it('F059_AC3_marksColourPerColumnAndOrder', () => {
    const kept = (sources: Parameters<typeof scrubberMarks>[0], width = 800, pages = 8) =>
      scrubberMarks(sources, width, pages, 'ltr')
        .map((m) => ({ ...m, x: Math.round(m.x) }))
        .sort((a, b) => a.kind.localeCompare(b.kind) || a.page - b.page)

    expect(kept([{ kind: 'highlight', page: 2, color: 'sky' } as const])).toStrictEqual([
      { kind: 'highlight', page: 2, x: 150, color: 'sky' }
    ])

    // Rows in F-047's order: two on page 2 (yellow first), then a pair that runs from page 3 to 4.
    const sources = highlightSources([
      { color: 'sunny', parts: [{ page: 2 }] },
      { color: 'pink', parts: [{ page: 2 }] },
      { color: 'mint', parts: [{ page: 3 }, { page: 4 }] }
    ])
    expect(
      kept([{ kind: 'chapter', page: 2 }, ...sources, { kind: 'bookmark', page: 5 }])
    ).toStrictEqual([
      { kind: 'bookmark', page: 5, x: 450 },
      { kind: 'chapter', page: 2, x: 150 },
      { kind: 'highlight', page: 2, x: 150, color: 'sunny' },
      { kind: 'highlight', page: 3, x: 250, color: 'mint' },
      { kind: 'highlight', page: 4, x: 350, color: 'mint' }
    ])

    // 1000 pages on 100 px: pages 3 and 7 share a column; the lower page's colour wins.
    const column = kept(
      [
        { kind: 'highlight', page: 7, color: 'pink' },
        { kind: 'highlight', page: 3, color: 'lavender' }
      ] as const,
      100,
      1000
    )
    expect(column.map((m) => [m.page, m.color])).toEqual([[3, 'lavender']])
  })
})
