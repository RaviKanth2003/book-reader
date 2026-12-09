// The default reading direction a book opens in (F-022): `settings.json → defaultDirection`.
// Main validates the field with it; the renderer applies it to books without their own hint.

export const DEFAULT_DIRECTIONS = ['ltr', 'rtl'] as const
export type DefaultDirection = (typeof DEFAULT_DIRECTIONS)[number]
export const DEFAULT_DIRECTION: DefaultDirection = 'ltr'

/** Exactly 'ltr' or 'rtl' (the `settings.json → defaultDirection` validator). */
export function isDefaultDirection(value: unknown): value is DefaultDirection {
  return typeof value === 'string' && (DEFAULT_DIRECTIONS as readonly string[]).includes(value)
}
