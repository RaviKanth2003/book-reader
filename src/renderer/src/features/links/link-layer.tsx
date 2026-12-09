// F-025: a transparent layer of link areas over one shown page. It is a sibling of the canvas,
// so F-005's canvas filter (Dark) never applies to it and the hover outline stays visible.
// The layer itself lets clicks through; only the link areas take them, so a click elsewhere on
// the page does nothing (AC-6). Areas are drawn in PDF order: the one listed last wins.
import { warn } from '../../app-log'
import { linkBox } from '../../lib/link-geometry'
import type { LinkTarget, PdfDocument, Size } from '../../pdf'
import { noticesStore } from '../../stores/notices-store'
import { openBookStore } from '../../stores/open-book-store'
import { followLink, linkTitle } from './follow-link'
import { usePageLinks } from './use-page-links'

const OTHER_LINK_TITLE = "Link that can't be opened"

function follow(target: LinkTarget): void {
  followLink(target, {
    currentPage: () => openBookStore.getState().book?.currentPage ?? null,
    setCurrentPage: (page) => openBookStore.getState().setCurrentPage(page),
    openExternal: (url) => window.bookReader.openExternal(url),
    toast: (message) => {
      noticesStore.getState().push('error', message)
    },
    warn
  })
}

export interface LinkLayerProps {
  doc: PdfDocument
  /** 1-based. */
  page: number
  /** The page box's size in CSS px. */
  shown: Size
  /** The book's page labels, or null when it has none. */
  labels: readonly string[] | null
}

export function LinkLayer({ doc, page, shown, labels }: LinkLayerProps): React.JSX.Element | null {
  const loaded = usePageLinks(doc, page)
  if (loaded === null || loaded.links.length === 0) return null
  return (
    <div data-testid="link-layer" className="pointer-events-none absolute inset-0">
      {loaded.links.map((link, i) => {
        const box = linkBox(link.rect, loaded.geometry, shown)
        const title = link.target.kind === 'other' ? OTHER_LINK_TITLE : linkTitle(link.target, labels)
        return (
          <div
            key={i}
            data-testid="page-link"
            data-target={link.target.kind}
            role="link"
            aria-label={title}
            title={title}
            className="pointer-events-auto absolute cursor-pointer rounded-sm outline-2 outline-transparent hover:outline-accent-soft motion-safe:transition-colors motion-safe:duration-(--duration-fast) motion-safe:ease-soft"
            style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` }}
            onClick={() => follow(link.target)}
          />
        )
      })}
    </div>
  )
}
