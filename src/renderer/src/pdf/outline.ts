// F-013: builds the table of contents from PDF.js's raw outline. Every item is `unknown` and read
// field by field (like F-025's links), so an odd or hostile PDF can only produce entries that are
// cut, untitled or without a target, never a crash. No PDF.js types here.
import { checkExternalUrl } from '../../../shared/external-url'
import type { EngineDocument } from './engine'
import { resolveDestination } from './page-links'
import type { OutlineEntry, OutlineTarget } from './types'

export const MAX_OUTLINE_ENTRIES = 5000
export const MAX_OUTLINE_DEPTH = 16
export const MAX_TITLE_CHARS = 300

/** Longest raw title looked at before cleaning (a hostile title can be megabytes long). */
const RAW_TITLE_LOOKED_AT = 10_000
/** Destinations resolved at the same time. */
const RESOLVE_BATCH = 100

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** Trimmed, whitespace runs collapsed, '' becomes "Untitled", cut to 300 characters plus an ellipsis. */
export function cleanTitle(raw: unknown): string {
  if (typeof raw !== 'string') return 'Untitled'
  const text = raw.slice(0, RAW_TITLE_LOOKED_AT).replace(/\s+/g, ' ').trim()
  if (text === '') return 'Untitled'
  const characters = Array.from(text)
  return characters.length > MAX_TITLE_CHARS ? `${characters.slice(0, MAX_TITLE_CHARS).join('')}…` : text
}

async function targetOf(
  item: Record<string, unknown>,
  pageCount: number,
  doc: Pick<EngineDocument, 'getDestination' | 'getPageIndex'>
): Promise<OutlineTarget> {
  const { dest } = item
  if (typeof dest === 'string' || Array.isArray(dest)) {
    try {
      const resolved = await resolveDestination(dest, pageCount, doc)
      return 'kind' in resolved && resolved.kind === 'page' ? { kind: 'page', page: resolved.page } : { kind: 'none' }
    } catch {
      return { kind: 'none' }
    }
  }
  const url = typeof item['url'] === 'string' ? item['url'] : item['unsafeUrl']
  if (typeof url === 'string') {
    const check = checkExternalUrl(url)
    if (check.ok) return { kind: 'web', url: check.url }
  }
  return { kind: 'none' }
}

interface Frame {
  items: ReadonlyArray<unknown>
  next: number
  prefix: string
  children: OutlineEntry[]
}

/** The most raw entries counted for the "left out" log line (a cyclic tree never ends). */
const MAX_COUNT_WALK = 100_000

/** Counts the entries in `items` and everything under them, at most the budget (iterative). */
function countAll(items: ReadonlyArray<unknown>, budget: { left: number }): number {
  let counted = 0
  const pending: Array<ReadonlyArray<unknown>> = [items]
  while (pending.length > 0 && budget.left > 0) {
    const level = pending.pop()!
    for (const item of level) {
      if (budget.left <= 0) break
      budget.left -= 1
      counted += 1
      const kids = isRecord(item) ? item['items'] : undefined
      if (Array.isArray(kids) && kids.length > 0) pending.push(kids)
    }
  }
  return counted
}

/**
 * The outline in document order: at most 5,000 entries and 16 levels (an iterative walk, so a
 * cycle or a deep tree can't overflow the stack). Ids are paths ("0", "0.1"). What is left out is
 * counted in one warn (counts only, never a title, D10).
 */
export async function buildOutline(
  raw: ReadonlyArray<unknown> | null,
  pageCount: number,
  doc: Pick<EngineDocument, 'getDestination' | 'getPageIndex'>,
  warn: (message: string) => void
): Promise<OutlineEntry[]> {
  const roots: OutlineEntry[] = []
  if (raw === null || !Array.isArray(raw)) return roots
  const walked: Array<{ item: Record<string, unknown>; entry: OutlineEntry }> = []
  let cutByCount = 0
  let cutByDepth = 0
  const budget = { left: MAX_COUNT_WALK }
  const stack: Frame[] = [{ items: raw, next: 0, prefix: '', children: roots }]
  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!
    if (frame.next >= frame.items.length) {
      stack.pop()
      continue
    }
    if (walked.length >= MAX_OUTLINE_ENTRIES) {
      // Count what is left at this level of each open frame without walking it.
      for (const open of stack) cutByCount += countAll(open.items.slice(open.next), budget)
      break
    }
    const index = frame.next++
    const item = frame.items[index]
    const entry: OutlineEntry = {
      id: `${frame.prefix}${index}`,
      title: cleanTitle(isRecord(item) ? item['title'] : undefined),
      target: { kind: 'none' },
      children: []
    }
    frame.children.push(entry)
    walked.push({ item: isRecord(item) ? item : {}, entry })
    const kids = isRecord(item) ? item['items'] : undefined
    if (Array.isArray(kids) && kids.length > 0) {
      if (stack.length >= MAX_OUTLINE_DEPTH) cutByDepth += countAll(kids, budget)
      else stack.push({ items: kids, next: 0, prefix: `${entry.id}.`, children: entry.children })
    }
  }

  for (let start = 0; start < walked.length; start += RESOLVE_BATCH) {
    const batch = walked.slice(start, start + RESOLVE_BATCH)
    const targets = await Promise.all(batch.map(({ item }) => targetOf(item, pageCount, doc)))
    batch.forEach(({ entry }, i) => {
      entry.target = targets[i]!
    })
  }

  if (cutByCount > 0 || cutByDepth > 0) {
    const more = budget.left <= 0 ? ' or more' : ''
    warn(`[pdf] outline: ${cutByCount + cutByDepth}${more} entries left out (${cutByCount} past the ${MAX_OUTLINE_ENTRIES} entry limit, ${cutByDepth} deeper than ${MAX_OUTLINE_DEPTH} levels)`)
  }
  return roots
}
