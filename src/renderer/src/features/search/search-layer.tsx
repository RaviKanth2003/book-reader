// F-014: one shown page's search marks, between the highlight layer and the text layer. A soft
// fill for every match on the page, the current one stronger with a coral outline. A sibling of the
// canvas, so F-005's page filter never applies; lets every click through. Redrawn when the text
// layer is (re)built (`text-layer-ready`, a bubbling event TextLayer sends to the page box), and
// when the matches or the page size change. A move the reader asked for (Enter, F3, a button)
// scrolls a zoomed spread so the current match is fully visible.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Box } from '../../lib/link-geometry'
import { scrollDeltaToReveal } from '../../lib/reveal'
import { normalizeQuery } from '../../lib/search-text'
import { useSearch } from './index'
import { markBoxes } from './search-marks'

const NO_MARKS: Box[][] = []

/** The jump whose scroll was done already, so a page turn never scrolls to an old match. */
let revealedJump = -1

function union(boxes: readonly Box[]): Box {
  const left = Math.min(...boxes.map((b) => b.x))
  const top = Math.min(...boxes.map((b) => b.y))
  const right = Math.max(...boxes.map((b) => b.x + b.width))
  const bottom = Math.max(...boxes.map((b) => b.y + b.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

export function SearchLayer({ page, width, height }: { page: number; width: number; height: number }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const query = useSearch((state) => state.query)
  const matches = useSearch((state) => state.matches)
  const current = useSearch((state) => state.current)
  const jumpSeq = useSearch((state) => state.jumpSeq)
  const needle = useMemo(() => normalizeQuery(query), [query])

  // This page's matches are one run of the page-ordered list.
  const first = matches.findIndex((m) => m.page === page)
  let count = 0
  if (first !== -1) while (first + count < matches.length && matches[first + count].page === page) count += 1

  const [marks, setMarks] = useState<Box[][]>(NO_MARKS)
  useEffect(() => {
    const pageBox = ref.current?.parentElement
    if (pageBox === null || pageBox === undefined) return
    const draw = (): void => {
      // Marks need the text layer built (its end marker is the last thing TextLayer adds).
      const ready = pageBox.querySelector('.textLayer > .endOfContent') !== null
      setMarks(ready && needle !== null && count > 0 ? markBoxes(pageBox, needle, count) : NO_MARKS)
    }
    draw()
    pageBox.addEventListener('text-layer-ready', draw)
    return () => pageBox.removeEventListener('text-layer-ready', draw)
  }, [needle, count, width, height])

  const ordinal = first !== -1 && current >= first && current < first + count ? current - first : -1
  useEffect(() => {
    if (ordinal === -1 || jumpSeq === revealedJump) return
    const boxes = marks[ordinal]
    const pageBox = ref.current?.parentElement
    const view = ref.current?.closest<HTMLElement>('[data-testid="book-view"]')
    if (boxes === undefined || boxes.length === 0 || pageBox === null || pageBox === undefined || view === null || view === undefined) {
      return
    }
    revealedJump = jumpSeq
    const at = pageBox.getBoundingClientRect()
    const area = view.getBoundingClientRect()
    const box = union(boxes)
    const { dx, dy } = scrollDeltaToReveal(
      {
        x: at.left - area.left - view.clientLeft + view.scrollLeft + box.x,
        y: at.top - area.top - view.clientTop + view.scrollTop + box.y,
        width: box.width,
        height: box.height
      },
      { left: view.scrollLeft, top: view.scrollTop },
      { width: view.clientWidth, height: view.clientHeight }
    )
    if (dx !== 0 || dy !== 0) view.scrollBy({ left: dx, top: dy, behavior: 'instant' })
  }, [marks, ordinal, jumpSeq])

  return (
    <div ref={ref} data-testid="search-layer" className="pointer-events-none absolute inset-0">
      {marks.flatMap((lines, i) =>
        lines.map((box, j) => (
          <div
            key={`${i}:${j}`}
            data-testid="search-mark"
            data-current={i === ordinal}
            className="search-mark absolute"
            style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` }}
          />
        ))
      )}
    </div>
  )
}
