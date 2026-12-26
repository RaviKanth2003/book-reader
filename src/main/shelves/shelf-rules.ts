// F-057: the pure rules of the two stored lists of shelves.
//
//   settings.json   shelves:  [{ id, name }, …]   which shelves there are
//   books\<key>.json shelfIds: [id, …]            the shelves one book is on
//
// Both fields are valid as any array; each item is checked when it is read. A bad item (from a
// restored or hand-edited file) isn't shown, and every change leaves it in the file.
import type { Shelf } from '../../shared/ipc'
import { checkShelfName, cleanShelfName, MAX_SHELVES } from '../../shared/shelf-names'

export { checkShelfName, cleanShelfName, MAX_SHELF_NAME, MAX_SHELVES } from '../../shared/shelf-names'

/** Put the book on `on`, take it off `off`; both together move it. */
export interface ShelfChange {
  on?: string
  off?: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isShelfId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)

/** The `id` of a stored item, whatever else is wrong with the item; null when it has none. */
export function idOfItem(item: unknown): string | null {
  if (typeof item !== 'object' || item === null) return null
  const { id } = item as { id?: unknown }
  return isShelfId(id) ? id : null
}

/** A UUID id and a name that is already clean and allowed. */
export function isShelf(value: unknown): value is Shelf {
  if (idOfItem(value) === null) return false
  const { name } = value as { name?: unknown }
  return typeof name === 'string' && cleanShelfName(name) === name && checkShelfName(name, []) === null
}

/** The shelves that count: the first 30 valid items; an id counts once. */
export function liveShelves(stored: unknown): Shelf[] {
  if (!Array.isArray(stored)) return []
  const seen = new Set<string>()
  const live: Shelf[] = []
  for (const item of stored as unknown[]) {
    if (live.length >= MAX_SHELVES) break
    if (!isShelf(item) || seen.has(item.id)) continue
    seen.add(item.id)
    live.push({ id: item.id, name: item.name })
  }
  return live
}

/** The live shelves a book is on, each once, in the stored order. */
export function shelvesOf(stored: unknown, shelves: readonly Shelf[]): string[] {
  if (!Array.isArray(stored)) return []
  const live = new Set(shelves.map((shelf) => shelf.id))
  return [...new Set(stored as unknown[])].filter((id): id is string => typeof id === 'string' && live.has(id))
}

/**
 * The book's new stored list, or null when the change changes nothing (then nothing is written).
 * Items that aren't ids stay; an id outside `known` is stale and goes with a real change.
 */
export function changeShelfIds(
  stored: readonly unknown[],
  change: ShelfChange,
  known: ReadonlySet<string>
): unknown[] | null {
  const adds = change.on !== undefined && !stored.includes(change.on)
  const takes = change.off !== undefined && stored.includes(change.off)
  if (!adds && !takes) return null
  const seen = new Set<string>()
  const next = stored.filter((item) => {
    if (!isShelfId(item)) return true
    if (item === change.off || !known.has(item) || seen.has(item)) return false
    seen.add(item)
    return true
  })
  return adds ? [...next, change.on] : next
}
