// F-025: what a click on a link area does. Its effects are injected, so it runs in Node tests.
//   page  → the shared jump (F-037) makes the target the current page and records the origin
//   web   → main asks the reader, then opens the system browser (link:open-external)
//   other → a toast; nothing opens
import type { OpenExternalResult } from '../../../../shared/ipc'
import type { LinkTarget } from '../../pdf/types'
import type { JumpSource } from '../navigation/jump'

export const OTHER_LINK_MESSAGE =
  "This link can't be opened: Book Reader opens only web links (http and https)."

export interface FollowLinkDeps {
  currentPage(): number | null
  jumpToPage(page: number, source: JumpSource): boolean
  openExternal(url: string): Promise<OpenExternalResult>
  toast(message: string): void
  warn(message: string): void
}

const errorName = (error: unknown): string =>
  error instanceof Error && error.name !== '' ? error.name : 'unknown'

export function followLink(target: LinkTarget, source: 'link' | 'contents', deps: FollowLinkDeps): void {
  switch (target.kind) {
    case 'page': {
      const current = deps.currentPage()
      // A link to the page already shown changes nothing.
      if (current === null || current === target.page) return
      try {
        deps.jumpToPage(target.page, source)
      } catch (error) {
        deps.warn(`[link] couldn't go to the link's page: ${errorName(error)}`)
      }
      return
    }
    case 'web':
      // Main logs why it refused; the page only notes that it did (never the URL, D10).
      deps.openExternal(target.url).then(
        (result) => {
          if (result === 'rejected') deps.warn('[link] a web link was refused or could not be opened')
        },
        (error: unknown) => deps.warn(`[link] a web link could not be sent to main: ${errorName(error)}`)
      )
      return
    case 'other':
      deps.toast(OTHER_LINK_MESSAGE)
  }
}

/** The tooltip: 'Go to page <label>' (the label, or the number when labels is null), the URL, or '' for other. */
export function linkTitle(target: LinkTarget, labels: readonly string[] | null): string {
  switch (target.kind) {
    case 'page':
      return `Go to page ${labels?.[target.page - 1] ?? String(target.page)}`
    case 'web':
      return target.url
    case 'other':
      return ''
  }
}
