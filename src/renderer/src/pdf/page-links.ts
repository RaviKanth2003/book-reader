// F-025: turns PDF.js link annotations into PageLinks. Every annotation is `unknown` and read
// field by field (plan R1), so an odd or hostile PDF can only produce links that are left out
// or classified `other`, never a crash or a URL main would refuse.
import { checkExternalUrl } from '../../../shared/external-url'
import { errorName, type EngineDocument } from './engine'
import type { LinkTarget, PageLink } from './types'

/** The page a link sits on, as resolution needs it. */
export interface LinkPage {
  readonly pageNumber: number
  readonly pageCount: number
}

/** Why a destination couldn't be resolved: an error's name or 'not found'. Never the destination itself (D10). */
interface Unresolvable {
  unresolvable: string
}

type Resolution = LinkTarget | Unresolvable | null

const NOT_FOUND: Unresolvable = { unresolvable: 'not found' }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const present = (value: unknown): boolean => value !== undefined && value !== null

/** The four named actions that move relative to the link's page. */
const NAMED_PAGE_ACTIONS = new Set(['NextPage', 'PrevPage', 'FirstPage', 'LastPage'])

/** Annotation fields that mean "a link that does something we don't follow". */
const OTHER_ACTION_FIELDS = ['action', 'actions', 'attachment', 'setOCGState', 'resetForm', 'newWindow']

/**
 * F-008 (plan spec problem 1): the rect in absolute PDF user space, unrotated, with x1 < x2 and
 * y1 < y2; null unless it is 4 finite numbers with a non-zero area. Links and highlights share this
 * frame; drawing (lib/link-geometry linkBox) subtracts the view box's origin.
 */
export function linkRect(raw: unknown): PageLink['rect'] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null
  const values: unknown[] = raw
  if (!values.every((v): v is number => typeof v === 'number' && Number.isFinite(v))) return null
  const [a, b, c, d] = values as number[]
  const x1 = Math.min(a, c)
  const x2 = Math.max(a, c)
  const y1 = Math.min(b, d)
  const y2 = Math.max(b, d)
  if (x1 === x2 || y1 === y2) return null
  return [x1, y1, x2, y2]
}

/** An explicit destination array's page: a `{num, gen}` reference or a 0-based index. */
async function resolveExplicit(
  dest: ReadonlyArray<unknown>,
  page: LinkPage,
  doc: Pick<EngineDocument, 'getPageIndex'>
): Promise<Resolution> {
  const first = dest[0]
  let index: number
  if (typeof first === 'number') {
    index = first
  } else if (isRecord(first) && Number.isInteger(first['num']) && Number.isInteger(first['gen'])) {
    try {
      index = await doc.getPageIndex({ num: first['num'] as number, gen: first['gen'] as number })
    } catch (error) {
      return { unresolvable: errorName(error) }
    }
  } else {
    return NOT_FOUND
  }
  if (!Number.isInteger(index) || index < 0 || index >= page.pageCount) return NOT_FOUND
  return { kind: 'page', page: index + 1 }
}

/**
 * F-013: a destination (a name or an explicit array) as a page target. Used for links and for
 * outline entries; anything else is not found. The `unresolvable` reason is an error name or
 * 'not found', never the destination itself (D10).
 */
export async function resolveDestination(
  dest: unknown,
  pageCount: number,
  doc: Pick<EngineDocument, 'getDestination' | 'getPageIndex'>
): Promise<LinkTarget | { unresolvable: string }> {
  const page: LinkPage = { pageNumber: 1, pageCount }
  if (typeof dest === 'string') {
    let explicit: ReadonlyArray<unknown> | null
    try {
      explicit = await doc.getDestination(dest)
    } catch (error) {
      return { unresolvable: errorName(error) }
    }
    return Array.isArray(explicit) ? ((await resolveExplicit(explicit, page, doc)) ?? NOT_FOUND) : NOT_FOUND
  }
  if (Array.isArray(dest)) return (await resolveExplicit(dest, page, doc)) ?? NOT_FOUND
  return NOT_FOUND
}

/** The target of one annotation; null when it isn't a link that does anything (left out silently). */
async function resolveTarget(
  annotation: Record<string, unknown>,
  page: LinkPage,
  doc: Pick<EngineDocument, 'getDestination' | 'getPageIndex'>
): Promise<Resolution> {
  const { dest, action } = annotation
  if (typeof dest === 'string' || Array.isArray(dest)) return resolveDestination(dest, page.pageCount, doc)
  if (present(dest)) return NOT_FOUND

  if (typeof action === 'string' && NAMED_PAGE_ACTIONS.has(action)) {
    const target =
      action === 'NextPage'
        ? page.pageNumber + 1
        : action === 'PrevPage'
          ? page.pageNumber - 1
          : action === 'FirstPage'
            ? 1
            : page.pageCount
    return { kind: 'page', page: Math.min(Math.max(target, 1), page.pageCount) }
  }

  // PDF.js puts a valid URI in `url` (mailto: included) and the raw one, or a Launch/GoToR file
  // name, in `unsafeUrl`.
  const url = typeof annotation['url'] === 'string' ? annotation['url'] : annotation['unsafeUrl']
  if (typeof url === 'string') {
    const check = checkExternalUrl(url)
    return check.ok ? { kind: 'web', url: check.url } : { kind: 'other' }
  }

  if (OTHER_ACTION_FIELDS.some((field) => present(annotation[field]))) return { kind: 'other' }
  return null
}

/**
 * The page's links in PDF order. A link whose destination can't be resolved is left out with one
 * warn (page number and reason only, D10); an annotation that isn't a link with an action is left
 * out silently.
 */
export async function resolvePageLinks(
  annotations: ReadonlyArray<unknown>,
  page: LinkPage,
  doc: Pick<EngineDocument, 'getDestination' | 'getPageIndex'>,
  warn: (message: string) => void
): Promise<PageLink[]> {
  const resolved = await Promise.all(
    annotations.map(async (annotation): Promise<PageLink | null> => {
      if (!isRecord(annotation) || annotation['subtype'] !== 'Link') return null
      const rect = linkRect(annotation['rect'])
      if (rect === null) return null
      const target = await resolveTarget(annotation, page, doc)
      if (target === null) return null
      if ('unresolvable' in target) {
        warn(`[pdf] page ${page.pageNumber}: a link's destination couldn't be resolved: ${target.unresolvable}`)
        return null
      }
      return { rect, target }
    })
  )
  return resolved.filter((link): link is PageLink => link !== null)
}
