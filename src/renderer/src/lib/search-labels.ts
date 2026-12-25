// F-014: the sentences of the search box (F-020: the scanned-page notes). Pure.
import type { OcrSetting } from '../../../shared/ipc'

const num = (n: number): string => n.toLocaleString('en-US')

/** "1 of 1", "3 of 1,000+", "0 of 12". */
export function countLabel(current: number, count: number, capped: boolean): string {
  return `${num(current)} of ${num(count)}${capped ? '+' : ''}`
}

export const STOPPED_SENTENCE = "Search stopped: couldn't read this book's text."

/** F-049: the list button's name; with the panel closed it says how many matches there are. */
export function listButtonLabel(open: boolean, count: number): string {
  if (open) return 'Hide results list'
  if (count === 0) return 'Show results list'
  return `Show results list (${num(count)} ${count === 1 ? 'match' : 'matches'})`
}

/** F-020: a search's skipped and failed pages, and the book's page count. */
export interface SearchCounts {
  /** Scanned pages OCR hasn't read yet. */
  unread: number
  /** Scanned pages skipped because `ocr` is 'off'. */
  off: number
  failed: number
  pageCount: number
}

const SCANNED_ONLY_OFF = 'This book has only scanned pages. Turn on "Read text on scanned pages" in Settings to search it.'
const SCANNED_ONLY_UNREAD = 'This book has only scanned pages, and none has been read yet. Search again in a moment.'

/**
 * F-020: the scanned-only sentence (every page skipped as scanned; the `ocr` setting picks which),
 * or the note lines: not read yet, then off, then F-014's "couldn't be searched".
 */
export function searchNote(counts: SearchCounts, ocrMode: OcrSetting): { scannedOnly: string | null; notes: string[] } {
  const { unread, off, failed, pageCount } = counts
  if (pageCount > 0 && unread + off === pageCount) {
    return { scannedOnly: ocrMode === 'off' ? SCANNED_ONLY_OFF : SCANNED_ONLY_UNREAD, notes: [] }
  }
  const notes: string[] = []
  if (unread > 0) {
    notes.push(
      unread === 1
        ? "1 scanned page hasn't been read yet, so it wasn't searched."
        : `${num(unread)} scanned pages haven't been read yet, so they weren't searched.`
    )
  }
  if (off > 0) {
    notes.push(
      off === 1
        ? "1 scanned page wasn't searched because reading text on scanned pages is off. Turn it on in Settings."
        : `${num(off)} scanned pages weren't searched because reading text on scanned pages is off. Turn it on in Settings.`
    )
  }
  if (failed > 0) {
    notes.push(`${num(failed)} ${failed === 1 ? 'page' : 'pages'} couldn't be searched.`)
  }
  return { scannedOnly: null, notes }
}

export type SearchStatus = 'idle' | 'running' | 'matches' | 'none' | 'scanned-only' | 'stopped'

/** The i-of-n count shows while running and with matches, also when stopped with matches kept (the step buttons still work). */
export function showsCount(status: SearchStatus, count: number): boolean {
  return status === 'running' || status === 'matches' || (status === 'stopped' && count > 0)
}

export function statusFor(s: {
  query: string
  running: boolean
  count: number
  scannedSkipped: number
  pageCount: number
  stopped: boolean
}): SearchStatus {
  if (s.query === '') return 'idle'
  if (s.stopped) return 'stopped'
  if (s.running) return 'running'
  if (s.count > 0) return 'matches'
  if (s.scannedSkipped > 0 && s.scannedSkipped === s.pageCount) return 'scanned-only'
  return 'none'
}
