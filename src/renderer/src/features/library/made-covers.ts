// The covers the page made this session, kept in memory until their card shows them (F-011). Capped
// so cards scrolled far out of view don't hold bytes forever (F-012, backlog from F-011's review):
// a dropped cover is read from `covers\` or made again.

export const MAX_MADE_COVERS = 24

/** A copy with `bytes` at `path` as the newest entry; above `max`, the oldest are dropped. Pure. */
export function addMadeCover(
  made: Record<string, Uint8Array>,
  path: string,
  bytes: Uint8Array,
  max: number = MAX_MADE_COVERS
): Record<string, Uint8Array> {
  const next: Record<string, Uint8Array> = { ...made }
  if (path in next && Object.keys(next)[Object.keys(next).length - 1] !== path) {
    // Re-adding keeps its place (nothing is dropped, nothing duplicated).
    next[path] = bytes
    return next
  }
  next[path] = bytes
  const keys = Object.keys(next)
  for (const old of keys.slice(0, Math.max(0, keys.length - max))) delete next[old]
  return next
}
