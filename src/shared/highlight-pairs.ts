// F-029's pair rule: when two saved items are one cross-page highlight. Main (update, remove) and the
// renderer (panel rows, layer, export) both call it, so the two processes never disagree.
//
//   items ──► groupMembers (one pass: groupId → items) ──► isLinkedPair(members)?
//                                                           yes: one highlight, two parts (page order)
//                                                           no:  every item is its own single
//
// Callers pass only VALID items (main: the list `load` sends; the renderer only ever has those), so
// an invalid half is never counted or touched. Pure: no I/O.
import type { Highlight } from './ipc'

/** A lowercase UUID v4: the only shape a `groupId` (and a highlight `id`) may have. */
export const GROUP_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const groupIdOf = (item: Highlight): string | null => (typeof item.groupId === 'string' ? item.groupId : null)

/**
 * `parts`: every valid item carrying one `groupId`. True when there are exactly two, both carry the
 * same `groupId` matching GROUP_ID_PATTERN, both are kind 'text', and their pages are n and n+1
 * (in either list order).
 */
export function isLinkedPair(parts: readonly Highlight[]): parts is readonly [Highlight, Highlight] {
  if (parts.length !== 2) return false
  const [a, b] = parts as readonly [Highlight, Highlight]
  const group = groupIdOf(a)
  if (group === null || !GROUP_ID_PATTERN.test(group) || groupIdOf(b) !== group) return false
  if (a.kind !== 'text' || b.kind !== 'text') return false
  return Math.abs(a.page - b.page) === 1
}

/** One pass: each string `groupId` → the items carrying it, in list order. */
export function groupMembers(items: readonly Highlight[]): Map<string, Highlight[]> {
  const members = new Map<string, Highlight[]>()
  for (const item of items) {
    const group = groupIdOf(item)
    if (group === null) continue
    const list = members.get(group)
    if (list === undefined) members.set(group, [item])
    else list.push(item)
  }
  return members
}

/** The two parts of a linked pair in page order (the caller has checked `isLinkedPair`). */
export const inPageOrder = (pair: readonly [Highlight, Highlight]): [Highlight, Highlight] =>
  pair[0].page <= pair[1].page ? [pair[0], pair[1]] : [pair[1], pair[0]]

/**
 * The item alone, or its linked pair in page order. `members` (from `groupMembers(items)`) saves the
 * pass over `items` when the caller already has it.
 */
export function partsOf(
  item: Highlight,
  items: readonly Highlight[],
  members?: Map<string, Highlight[]>
): Highlight[] {
  const group = groupIdOf(item)
  if (group === null) return [item]
  const parts = members?.get(group) ?? items.filter((other) => groupIdOf(other) === group)
  if (!parts.includes(item) || !isLinkedPair(parts)) return [item]
  return inPageOrder(parts)
}
