// F-025: a transparent layer of link areas over one shown page. It is a sibling of the canvas,
// so F-005's canvas filter (Dark) never applies to it and the hover outline stays visible.
// The layer itself lets clicks through; only the link areas take them, so a click elsewhere on
// the page does nothing (AC-6). Areas are drawn in PDF order: the one listed last wins.
import { useRef } from 'react'
import { useStore } from 'zustand'
import { linkBox } from '../../lib/link-geometry'
import { canPeek, peekClick } from '../../lib/link-peek'
import type { PdfDocument, Size } from '../../pdf'
import { renderWindowStore } from '../../stores/render-window-store'
import { PeekPopup, peekController } from '../link-peek'
import { follow } from './follow-app'
import { linkTitle } from './follow-link'
import { usePageLinks } from './use-page-links'

const OTHER_LINK_TITLE = "Link that can't be opened"

const NONE_SHOWN: readonly number[] = []

/** The preview's button: it closes first, then jumps once (F-045). */
function goTo(target: number): void {
  peekController.close()
  follow({ kind: 'page', page: target })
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
  const shownPages = useStore(renderWindowStore, (state) => (state.doc === doc ? state.shown : NONE_SHOWN))
  // The link the pointer is on: its rest starts once per visit.
  const visited = useRef<number | null>(null)
  if (loaded === null || loaded.links.length === 0) return null
  return (
    <div data-testid="link-layer" className="pointer-events-none absolute inset-0">
      {loaded.links.map((link, i) => {
        const box = linkBox(link.rect, loaded.geometry, shown)
        const title = link.target.kind === 'other' ? OTHER_LINK_TITLE : linkTitle(link.target, labels)
        const target = link.target
        const peekable = canPeek(target, shownPages, doc.pageCount)
        const request = (element: Element) => ({
          doc,
          anchorPage: page,
          key: `${page}:${i}`,
          target: target.kind === 'page' ? target.page : 0,
          linkRect: () => element.getBoundingClientRect()
        })
        return (
          <div
            key={i}
            data-testid="page-link"
            data-target={link.target.kind}
            role="link"
            aria-label={title}
            // The browser's tooltip would cover the preview (F-045).
            title={peekable ? undefined : title}
            className="pointer-events-auto absolute cursor-pointer rounded-sm outline-2 outline-transparent hover:outline-accent-soft motion-safe:transition-colors motion-safe:duration-(--duration-fast) motion-safe:ease-soft"
            style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` }}
            onPointerMove={(event) => {
              if (!peekable || event.buttons !== 0 || visited.current === i) return
              visited.current = i
              peekController.arm(request(event.currentTarget))
            }}
            onPointerLeave={() => {
              visited.current = null
              peekController.leaveLink()
            }}
            onPointerDown={() => peekController.pointerDown()}
            onClick={(event) => {
              const action = peekClick(event, peekable)
              if (action === 'peek') peekController.openNow(request(event.currentTarget))
              if (action !== 'follow') return
              peekController.close()
              follow(target)
            }}
          />
        )
      })}
      <PeekPopup controller={peekController} doc={doc} anchorPage={page} onGoTo={goTo} />
    </div>
  )
}
