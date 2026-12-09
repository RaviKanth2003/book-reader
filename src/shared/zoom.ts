// The default zoom a book opens in (F-006): `settings.json → defaultZoom`. Main validates the
// field with it; the renderer resets the zoom to it whenever a book opens. A percent is never a
// default (remembering a zoom comes in F-012).

export const DEFAULT_ZOOMS = ['fit-spread', 'fit-width'] as const
export type DefaultZoom = (typeof DEFAULT_ZOOMS)[number]
export const DEFAULT_ZOOM: DefaultZoom = 'fit-spread'

/** Exactly one of the two strings (the `settings.json → defaultZoom` validator). */
export function isDefaultZoom(value: unknown): value is DefaultZoom {
  return typeof value === 'string' && (DEFAULT_ZOOMS as readonly string[]).includes(value)
}
