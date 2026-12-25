// F-038: the page scrubber's rules: chapters, indicator texts, px/page maths, marks, the keyboard
// step, the jump target and the keys the focused bar keeps. Pure: no DOM.
import type { HighlightColor } from '../../../shared/ipc'
import type { OutlineEntry } from '../pdf/types'
import type { NavKey } from './navigation'
import { formatIndicator } from './page-labels'
import type { ReadingDirection, Spread } from './spreads'

export interface Chapter {
  title: string
  page: number
  /** The last page of the chapter. */
  end: number
}
export interface MarkSource {
  kind: 'chapter' | 'highlight' | string
  page: number
  /** F-059: a highlight's colour. */
  color?: HighlightColor
}
export interface Mark {
  kind: string
  page: number
  /** CSS px from the track's left edge. */
  x: number
  color?: HighlightColor
}
export type PreviewKey = 'ArrowLeft' | 'ArrowRight' | 'Home' | 'End'

const SEPARATOR = ' · '
/** Share of the book one arrow key moves in a book without chapters. */
const STEP_SHARE = 0.05

const clampPage = (page: number, pageCount: number): number => Math.min(pageCount, Math.max(1, page))

/**
 * The page entries of the shallowest outline level that has at least 2 of them, in page order
 * (the first in document order wins a shared page). [] when no level has.
 */
export function chapterList(outline: OutlineEntry[], pageCount: number): Chapter[] {
  let level: readonly OutlineEntry[] = outline
  while (level.length > 0) {
    const found: { title: string; page: number }[] = []
    for (const { title, target } of level) {
      if (target.kind === 'page') found.push({ title, page: target.page })
    }
    if (found.length >= 2) {
      // Array sort is stable, so the first of one page stays first.
      const starts = found
        .sort((a, b) => a.page - b.page)
        .filter((entry, i, all) => i === 0 || entry.page !== all[i - 1].page)
      return starts.map((entry, i) => ({
        ...entry,
        end: i + 1 < starts.length ? starts[i + 1].page - 1 : pageCount
      }))
    }
    level = level.flatMap((entry) => entry.children)
  }
  return []
}

/** The chapter that holds `page`, or null before the first one. */
export function chapterAt(chapters: readonly Chapter[], page: number): Chapter | null {
  return chapters.findLast((chapter) => chapter.page <= page) ?? null
}

export function progressText(chapter: Chapter, lastShownPage: number): string {
  const left = chapter.end - lastShownPage
  if (left <= 0) return 'ends here'
  return left === 1 ? '1 page left' : `${left} pages left`
}

/** The indicator's parts: the chapter comes from the lowest page shown, pages left from the highest. */
export function chapterProgressParts(
  chapters: readonly Chapter[],
  spread: Spread,
  pageCount: number,
  labels: readonly string[] | null
): { title: string | null; progress: string | null; pages: string } {
  const pages = formatIndicator(spread, pageCount, labels)
  const chapter = chapterAt(chapters, Math.min(...spread.pages))
  if (chapter === null) return { title: null, progress: null, pages }
  return { title: chapter.title, progress: progressText(chapter, Math.max(...spread.pages)), pages }
}

export function chapterProgressText(
  chapters: readonly Chapter[],
  spread: Spread,
  pageCount: number,
  labels: readonly string[] | null
): string {
  const { title, progress, pages } = chapterProgressParts(chapters, spread, pageCount, labels)
  return [title, progress, pages].filter((part) => part !== null).join(SEPARATOR)
}

/** Hover/preview label of one page: chapter title (or null) and formatIndicator of that page. */
export function scrubberLabel(
  chapters: readonly Chapter[],
  page: number,
  pageCount: number,
  labels: readonly string[] | null
): { title: string | null; pages: string } {
  return {
    title: chapterAt(chapters, page)?.title ?? null,
    pages: formatIndicator({ pages: [page], slots: [] }, pageCount, labels)
  }
}

/** The page whose slot holds `x` (px from the track's left edge), clamped to the book. */
export function pageAtOffset(
  x: number,
  trackWidth: number,
  pageCount: number,
  direction: ReadingDirection
): number {
  if (trackWidth <= 0) return 1
  const fromStart = direction === 'rtl' ? trackWidth - x : x
  return clampPage(Math.floor((fromStart / trackWidth) * pageCount) + 1, pageCount)
}

/** The middle of the page's slot, in px from the track's left edge. */
export function offsetOfPage(
  page: number,
  trackWidth: number,
  pageCount: number,
  direction: ReadingDirection
): number {
  const fromStart = ((page - 0.5) / pageCount) * trackWidth
  return direction === 'rtl' ? trackWidth - fromStart : fromStart
}

/** One source per part of each row, in the rows' order, with the row's colour. */
export function highlightSources(
  rows: readonly { color: HighlightColor; parts: readonly { page: number }[] }[]
): MarkSource[] {
  return rows.flatMap(({ color, parts }) => parts.map(({ page }) => ({ kind: 'highlight', page, color })))
}

/** At most one mark of each kind per CSS pixel column: the lowest page's, then the first given. */
export function scrubberMarks(
  sources: readonly MarkSource[],
  trackWidth: number,
  pageCount: number,
  direction: ReadingDirection
): Mark[] {
  if (trackWidth <= 0) return []
  const columns = new Map<string, Mark>()
  for (const { kind, page, color } of sources) {
    const x = offsetOfPage(page, trackWidth, pageCount, direction)
    const column = `${kind}:${Math.floor(x)}`
    const kept = columns.get(column)
    if (kept === undefined || page < kept.page) columns.set(column, color === undefined ? { kind, page, x } : { kind, page, x, color })
  }
  return [...columns.values()]
}

/**
 * The keyboard preview: the next or previous chapter start in the reading direction (none that way:
 * stay); in a book without chapters, 5 % of the pages. Home and End are the first and last page.
 */
export function stepPreview(
  from: number,
  key: PreviewKey,
  chapters: readonly Chapter[],
  pageCount: number,
  direction: ReadingDirection
): number {
  if (key === 'Home') return 1
  if (key === 'End') return pageCount
  const forward = key === (direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight')
  if (chapters.length === 0) {
    const step = Math.max(1, Math.round(pageCount * STEP_SHARE))
    return clampPage(from + (forward ? step : -step), pageCount)
  }
  const next = forward
    ? chapters.find((chapter) => chapter.page > from)
    : chapters.findLast((chapter) => chapter.page < from)
  return next?.page ?? from
}

/** null = the page is already on screen: no jump, no history entry. */
export function scrubTarget(page: number, shownPages: readonly number[]): number | null {
  return shownPages.includes(page) ? null : page
}

/** The keys the focused bar keeps (no modifiers); null = leave it to the global handler. */
export function decideScrubberKey(
  e: NavKey,
  ctx: { modalOpen: boolean; hasPreview: boolean }
): PreviewKey | 'Enter' | 'Escape' | null {
  if (ctx.modalOpen || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey === true) return null
  switch (e.key) {
    case 'ArrowLeft':
    case 'ArrowRight':
    case 'Home':
    case 'End':
    case 'Enter':
      return e.key
    case 'Escape':
      return ctx.hasPreview ? 'Escape' : null
    default:
      return null
  }
}
