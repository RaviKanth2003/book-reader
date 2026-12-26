// F-065: where the slips of one page stand in its margin, and what a slip says. Pure: no DOM.
//
//   place: level with the highlight's first line ─► push: 8 px apart, at most 48 px from the line
//          ─► fold: what doesn't fit goes into one "+n" button a cluster
//
// Who keeps its room: the selected slip, then notes, then excerpts, each in page order.
import type { HighlightRow } from './highlight-groups'

export const SLIP_GAP_PX = 8
export const MAX_PUSH_PX = 48
export const FOLD_HEIGHT_PX = 36

export interface SlipInput {
  id: string
  /** The wanted top in the page box (the first line's top less 6 px). */
  top: number
  height: number
  kind: 'note' | 'excerpt'
  /** F-066: the note editor. It keeps its top: it moves up only to end inside the page. */
  pinned?: boolean
}

export interface SlipPlacement {
  /** Top to bottom. */
  slips: Array<{ id: string; top: number }>
  /** `ids` top to bottom; at most one a cluster. */
  folds: Array<{ ids: string[]; top: number }>
}

/** One box of the margin: a slip, or a fold button. */
interface Item {
  wanted: number
  height: number
  /** False for the selected slip and for buttons: they may move any distance. */
  limited: boolean
  pinned?: boolean
}

/**
 * Tops for `items` in order: pushed down, then back up where the margin ends. With `holdPinned`, a
 * set that lifts the pinned item more than the margin's end asks for does not fit.
 */
function pack(items: readonly Item[], height: number, holdPinned = false): { tops: number[]; fits: boolean } {
  const tops: number[] = []
  let free = Number.NEGATIVE_INFINITY
  for (const item of items) {
    const top = Math.max(item.wanted, free)
    tops.push(top)
    free = top + item.height + SLIP_GAP_PX
  }
  const lowest = tops.map((top, i) => Math.min(top, height - items[i]!.height))
  let end = height
  for (let i = items.length - 1; i >= 0; i--) {
    tops[i] = Math.min(tops[i]!, end - items[i]!.height)
    end = tops[i]! - SLIP_GAP_PX
  }
  const fits = items.every(
    (item, i) =>
      tops[i]! >= 0 &&
      (!item.limited || Math.abs(tops[i]! - item.wanted) <= MAX_PUSH_PX) &&
      (!holdPinned || item.pinned !== true || tops[i]! >= lowest[i]!)
  )
  return { tops, fits }
}

/** The cluster number of each item: a run whose wanted boxes, each with its gap, touch one another. */
function clustersOf(items: readonly Item[]): number[] {
  let cluster = -1
  let end = Number.NEGATIVE_INFINITY
  return items.map((item) => {
    if (item.wanted > end) cluster += 1
    end = Math.max(end, item.wanted + item.height + SLIP_GAP_PX)
    return cluster
  })
}

/** An entry of the margin's order: a kept slip (its index), or the button of a cluster. */
type Entry = { slip: number } | { fold: number }

/** `items` in highlight order (top to bottom); `height` is the page box's height. */
export function placeSlips(items: readonly SlipInput[], selectedId: string | null, height: number): SlipPlacement {
  const boxes: Item[] = items.map((item) => ({
    wanted: Math.max(0, Math.min(item.top, height - item.height)),
    height: item.height,
    limited: item.id !== selectedId,
    pinned: item.pinned
  }))
  const clusters = clustersOf(boxes)

  const priority = (i: number): number => (items[i]!.id === selectedId ? 0 : items[i]!.kind === 'note' ? 1 : 2)
  const candidates = items.map((_, i) => i).sort((a, b) => priority(a) - priority(b) || a - b)
  let kept: number[] = []
  for (const i of candidates) {
    const next = [...kept, i].sort((a, b) => a - b)
    if (priority(i) === 0 || pack(next.map((k) => boxes[k]!), height, true).fits) kept = next
  }

  const foldedOf = (cluster: number): number[] =>
    items.map((_, i) => i).filter((i) => clusters[i] === cluster && !kept.includes(i))
  const packEntries = (entries: readonly Entry[]): { tops: number[]; fits: boolean } =>
    pack(
      entries.map((entry) =>
        'slip' in entry
          ? boxes[entry.slip]!
          : {
              wanted: Math.max(0, Math.min(boxes[foldedOf(entry.fold)[0]!]!.wanted, height - FOLD_HEIGHT_PX)),
              height: FOLD_HEIGHT_PX,
              limited: false
            }
      ),
      height
    )

  /** The kept slips with a button for every cluster that folds; or the cluster whose button has no place. */
  const withButtons = (): { entries: Entry[]; stuck: number | null } => {
    let entries: Entry[] = kept.map((slip) => ({ slip }))
    let stuck: number | null = null
    for (const cluster of new Set(clusters)) {
      const first = foldedOf(cluster)[0]
      if (first === undefined) continue
      // At the first folded slip's place in the order, then after each later kept slip of the cluster.
      const start = entries.filter((entry) => ('slip' in entry ? entry.slip < first : entry.fold < cluster)).length
      const places = [start]
      entries.forEach((entry, i) => {
        if (i >= start && 'slip' in entry && clusters[entry.slip] === cluster) places.push(i + 1)
      })
      const tries = places.map((at): Entry[] => [...entries.slice(0, at), { fold: cluster }, ...entries.slice(at)])
      const fitting = tries.find((entry) => packEntries(entry).fits)
      if (fitting === undefined) stuck ??= cluster
      entries = fitting ?? tries[tries.length - 1]!
    }
    return { entries, stuck }
  }

  for (;;) {
    const { entries, stuck } = withButtons()
    if (stuck !== null) {
      // Fold one more, from the stuck cluster if it has any left: its last excerpt, else its last note.
      const foldable = kept.filter((i) => priority(i) !== 0)
      const own = foldable.filter((i) => clusters[i] === stuck)
      const from = own.length > 0 ? own : foldable
      const last = from.filter((i) => priority(i) === 2).at(-1) ?? from.at(-1)
      if (last !== undefined) {
        kept = kept.filter((i) => i !== last)
        continue
      }
    }
    const { tops } = packEntries(entries)
    const placement: SlipPlacement = { slips: [], folds: [] }
    entries.forEach((entry, i) => {
      if ('slip' in entry) placement.slips.push({ id: items[entry.slip]!.id, top: tops[i]! })
      else placement.folds.push({ ids: foldedOf(entry.fold).map((k) => items[k]!.id), top: tops[i]! })
    })
    return placement
  }
}

/** The fold button's name. */
export function foldName(count: number): string {
  return count === 1 ? '1 more note' : `${count} more notes`
}

/** What a slip says. `label` is the page label; a heading stands for words that aren't there. */
export function slipWords(
  row: HighlightRow,
  label: string
): { kind: 'note' | 'excerpt'; heading: string | null; text: string | null } {
  const excerpt = row.text?.replace(/\s+/g, ' ').trim() ?? ''
  const text = row.note ?? (excerpt === '' ? null : excerpt)
  const heading =
    row.kind === 'area' ? `Area · page ${label}` : text === null ? `Highlight · page ${label}` : null
  return { kind: row.note === null ? 'excerpt' : 'note', heading, text }
}
