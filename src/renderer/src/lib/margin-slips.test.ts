// F-065: placing, pushing and folding the slips, and a slip's words.
import { describe, expect, it } from 'vitest'
import type { Highlight } from '../../../shared/ipc'
import { groupHighlights } from './highlight-groups'
import { foldName, placeSlips, slipWords, FOLD_HEIGHT_PX, MAX_PUSH_PX, SLIP_GAP_PX, type SlipInput, type SlipPlacement } from './margin-slips'

const PAGE = 606
const excerpt = (id: string, top: number, height = 32): SlipInput => ({ id, top, height, kind: 'excerpt' })
const note = (id: string, top: number, height = 32): SlipInput => ({ id, top, height, kind: 'note' })
const ids = (placed: SlipPlacement): string[] => placed.slips.map((s) => s.id)

/** What holds for every placement: each id once, in order, 8 px apart, on the page, near its line. */
function check(items: SlipInput[], placed: SlipPlacement, selected: string | null = null): void {
  const all = [...ids(placed), ...placed.folds.flatMap((f) => f.ids)]
  expect([...all].sort(), 'every id is in exactly one of slips and folds').toEqual(items.map((i) => i.id).sort())
  const order = items.map((i) => i.id)
  expect(ids(placed), 'slips in highlight order').toEqual(order.filter((id) => ids(placed).includes(id)))
  for (const f of placed.folds) expect(f.ids).toEqual(order.filter((id) => f.ids.includes(id)))
  if (selected !== null) expect(ids(placed), 'the selected one is never folded').toContain(selected)

  const boxes = [
    ...placed.slips.map((s) => ({ top: s.top, height: items.find((i) => i.id === s.id)!.height })),
    ...placed.folds.map((f) => ({ top: f.top, height: FOLD_HEIGHT_PX }))
  ].sort((a, b) => a.top - b.top)
  boxes.forEach((box, i) => {
    expect(box.top).toBeGreaterThanOrEqual(0)
    expect(box.top + box.height).toBeLessThanOrEqual(PAGE)
    if (i > 0) expect(box.top - (boxes[i - 1]!.top + boxes[i - 1]!.height)).toBeGreaterThanOrEqual(SLIP_GAP_PX)
  })
  for (const s of placed.slips) {
    const item = items.find((i) => i.id === s.id)!
    const wanted = Math.min(Math.max(item.top, 0), PAGE - item.height)
    if (s.id !== selected) expect(Math.abs(s.top - wanted), `${s.id} moved`).toBeLessThanOrEqual(MAX_PUSH_PX)
  }
}

describe('placeSlips', () => {
  // Catches: a push limit off by one, order deciding who folds instead of notes first, the selected
  // slip folded, one button for the whole page, a slip lost, and slips running off the page.
  it('F065_AC5_placePushFold', () => {
    expect([SLIP_GAP_PX, MAX_PUSH_PX, FOLD_HEIGHT_PX]).toEqual([8, 48, 36])
    expect(placeSlips([], null, PAGE)).toEqual({ slips: [], folds: [] })
    expect(placeSlips([excerpt('a', 100)], null, PAGE)).toEqual({ slips: [{ id: 'a', top: 100 }], folds: [] })
    expect(placeSlips([excerpt('a', -6)], null, PAGE).slips).toEqual([{ id: 'a', top: 0 }])
    expect(placeSlips([excerpt('a', 590)], null, PAGE).slips).toEqual([{ id: 'a', top: 574 }])

    expect(placeSlips([excerpt('a', 100, 40), excerpt('b', 100)], null, PAGE)).toEqual({
      slips: [{ id: 'a', top: 100 }, { id: 'b', top: 148 }],
      folds: []
    })
    const over = [excerpt('a', 100, 41), excerpt('b', 100)]
    const overPlaced = placeSlips(over, null, PAGE)
    check(over, overPlaced)
    expect(ids(overPlaced), 'a push of 49 folds').toEqual(['a'])

    const mixed = [excerpt('a', 100), excerpt('b', 101), note('c', 102)]
    const notesFirst = placeSlips(mixed, null, PAGE)
    check(mixed, notesFirst)
    expect(ids(notesFirst), 'a note takes room before an excerpt').toEqual(['a', 'c'])
    expect(notesFirst.folds.map((f) => f.ids)).toEqual([['b']])

    const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => excerpt(id, 100))
    const none = placeSlips(six, null, PAGE)
    check(six, none)
    expect(ids(none)).toEqual(['a', 'b'])
    expect(none.folds.map((f) => f.ids)).toEqual([['c', 'd', 'e', 'f']])
    const chosen = placeSlips(six, 'f', PAGE)
    check(six, chosen, 'f')

    const clusters = [...['a', 'b', 'c', 'd'].map((id) => excerpt(id, 100)), ...['e', 'f', 'g', 'h'].map((id) => excerpt(id, 400))]
    const two = placeSlips(clusters, null, PAGE)
    check(clusters, two)
    expect(two.folds.map((f) => f.ids), 'one button a cluster').toEqual([['c', 'd'], ['g', 'h']])

    const foot = ['a', 'b', 'c', 'd'].map((id) => excerpt(id, 560))
    const low = placeSlips(foot, 'd', PAGE)
    check(foot, low, 'd')
    expect(low.folds.length).toBe(1)

    // Many crowded slips still end, and still keep the rules.
    const many = Array.from({ length: 60 }, (_, i) => (i % 3 === 0 ? note : excerpt)(`h${i}`, i * 10, i % 3 === 0 ? 82 : 32))
    check(many, placeSlips(many, null, PAGE))
    check(many, placeSlips(many, 'h59', PAGE), 'h59')
  })

  // Catches: the edited slip pushed up by the slips under it (it may move any distance, as the
  // selected one does), nothing folded in its place, and slips above folded to make a "+n" fit.
  it('F066_AC2_pinnedEditorKeepsItsTop', () => {
    const editor = (top: number, height = 200) => ({ ...note('p', top, height), pinned: true })
    // Without the pin, c's push of 46 would fit and lift the editor by 10 px.
    const below = [editor(200), note('b', 408, 100), note('c', 460, 100)]
    const kept = placeSlips(below, 'p', PAGE)
    check(below, kept, 'p')
    expect(kept.slips[0], 'its top stays').toEqual({ id: 'p', top: 200 })
    expect(ids(kept)).toEqual(['p', 'b'])
    expect(kept.folds.map((f) => f.ids)).toEqual([['c']])

    const low = [editor(500)]
    expect(placeSlips(low, 'p', PAGE).slips, 'at the foot it moves up to end inside').toEqual([{ id: 'p', top: 406 }])

    const noRoom = [excerpt('a', 100), editor(400), excerpt('b', 590)]
    const lifted = placeSlips(noRoom, 'p', PAGE)
    check(noRoom, lifted, 'p')
    expect(ids(lifted), 'nothing above is folded for the button').toEqual(['a', 'p'])
    expect(lifted.folds.map((f) => f.ids)).toEqual([['b']])
    expect(lifted.slips[0]).toEqual({ id: 'a', top: 100 })
    expect(lifted.slips[1]!.top, 'lifted by no more than the button').toBeGreaterThanOrEqual(400 - FOLD_HEIGHT_PX - SLIP_GAP_PX)
  })

  it('F065_AC5_foldName', () => {
    expect(foldName(1)).toBe('1 more note')
    expect(foldName(3)).toBe('3 more notes')
  })
})

const item = (extra: Partial<Highlight>): Highlight => ({
  id: '00000000-0000-4000-8000-000000000001',
  createdAt: '2026-11-20T10:00:00.000Z',
  kind: 'text',
  page: 3,
  rects: [[72, 500, 300, 514]],
  text: 'The words kept.',
  ...extra
} as Highlight)
const words = (extra: Partial<Highlight>) => slipWords(groupHighlights([item(extra)])[0]!, 'xii')

describe('slipWords', () => {
  // Catches: an excerpt shown beside a note, an area with no heading, the number used instead of the
  // page label, and an empty slip for a highlight with no text.
  it('F065_AC3_slipWords', () => {
    expect(words({})).toEqual({ kind: 'excerpt', heading: null, text: 'The words kept.' })
    expect(words({ note: 'Mine.' })).toEqual({ kind: 'note', heading: null, text: 'Mine.' })
    const area = { kind: 'area', text: undefined } as Partial<Highlight>
    expect(words(area)).toMatchObject({ heading: 'Area · page xii', text: null })
    expect(words({ ...area, note: 'A map.' })).toEqual({ kind: 'note', heading: 'Area · page xii', text: 'A map.' })
    expect(words({ text: '' })).toMatchObject({ heading: 'Highlight · page xii', text: null })
  })
})
