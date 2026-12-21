// F-050: where each listed book's file is, as the Recent row checks it: at most 8 checks at a time,
// each cut off after 1 s. A path on a network share (it starts with `\\`) is never touched unless the
// exact same string is already in the Library's scan or in Recent (the reader chose it there).
export type Place = 'ok' | 'missing' | 'network'

export interface PlaceDeps {
  exists(path: string): Promise<boolean>
  isKnownPath(path: string): boolean
  timeoutMs?: number
  concurrency?: number
}

export const CHECK_TIMEOUT_MS = 1_000
export const CHECK_CONCURRENCY = 8

/** One check: true only when `exists` answers true within the cut-off; an error or a cut-off is false. */
function checkOne(path: string, exists: PlaceDeps['exists'], timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs)
    let started: Promise<boolean>
    try {
      started = exists(path)
    } catch {
      clearTimeout(timer)
      resolve(false)
      return
    }
    started.then(
      (found) => {
        clearTimeout(timer)
        resolve(found)
      },
      () => {
        clearTimeout(timer)
        resolve(false)
      }
    )
  })
}

export async function checkPlaces(paths: string[], deps: PlaceDeps): Promise<Map<string, Place>> {
  const timeoutMs = deps.timeoutMs ?? CHECK_TIMEOUT_MS
  const concurrency = deps.concurrency ?? CHECK_CONCURRENCY
  const places = new Map<string, Place>()
  const toCheck: string[] = []
  for (const path of new Set(paths)) {
    if (isShare(path) && !deps.isKnownPath(path)) places.set(path, 'network')
    else toCheck.push(path)
  }
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < toCheck.length) {
      const path = toCheck[next] as string
      next += 1
      places.set(path, (await checkOne(path, deps.exists, timeoutMs)) ? 'ok' : 'missing')
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, toCheck.length) }, worker))
  return places
}

/** A share: the first two characters are each `\` or `/` (Windows reads `//nas/x` as the same UNC share). */
function isShare(path: string): boolean {
  return /^[\\/]{2}/.test(path)
}
