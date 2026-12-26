// What a search says about itself (F-014, F-020), for the floating box, the result list and F-063's
// Search panel: the status, the scanned-page notes, the count text and the 300 ms spinner.
import { useEffect, useState } from 'react'
import { countLabel, searchNote, showsCount, statusFor, type SearchStatus } from '../../lib/search-labels'
import { normalizeQuery } from '../../lib/search-text'
import { useOpenBook } from '../../stores/open-book-store'
import { ocrSettingOf } from '../../stores/settings-store'
import { useSettings } from '../themes'
import { useSearch } from './index'

/** The spinner shows only once the search has been running this long. */
const SPINNER_AFTER_MS = 300

/** True once `running` has been true for 300 ms without a break. */
function useSpinner(running: boolean): boolean {
  const [elapsed, setElapsed] = useState(false)
  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => setElapsed(true), SPINNER_AFTER_MS)
    return () => {
      window.clearTimeout(timer)
      setElapsed(false)
    }
  }, [running])
  return running && elapsed
}

export function useSearchStatus(): {
  hasQuery: boolean
  status: SearchStatus
  scannedOnly: string | null
  notes: string[]
  showCount: boolean
  countText: string
  spinner: boolean
  /** No match to step to. */
  none: boolean
} {
  const open = useSearch((state) => state.open)
  const query = useSearch((state) => state.query)
  const count = useSearch((state) => state.matches.length)
  const current = useSearch((state) => state.current)
  const running = useSearch((state) => state.running)
  const scannedSkipped = useSearch((state) => state.scannedSkipped)
  const unread = useSearch((state) => state.unreadSkipped)
  const off = useSearch((state) => state.offSkipped)
  const failed = useSearch((state) => state.failedPages)
  const capped = useSearch((state) => state.capped)
  const stopped = useSearch((state) => state.stopped)
  const ocrMode = useSettings((state) => ocrSettingOf(state.settings))
  const pageCount = useOpenBook((state) => state.book?.pageCount ?? 0)
  const spinner = useSpinner(open && running)

  const hasQuery = normalizeQuery(query) !== null
  const status = statusFor({ query: hasQuery ? query : '', running, count, scannedSkipped, pageCount, stopped })
  const { scannedOnly, notes } = searchNote({ unread, off, failed, pageCount }, ocrMode)
  const showCount = showsCount(status, count)
  return {
    hasQuery,
    status,
    scannedOnly,
    notes,
    showCount,
    countText: showCount ? countLabel(current + 1, count, capped) : '',
    spinner,
    none: count === 0
  }
}
