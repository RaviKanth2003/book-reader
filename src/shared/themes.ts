// The three reading themes (F-005). Main uses the backgrounds for the window before the page
// paints; the renderer sets `data-theme` on <html>. `styles.css` must match LOOK_BACKGROUNDS
// (a unit test compares them).

export const THEMES = ['light', 'sepia', 'dark'] as const
export type Theme = (typeof THEMES)[number]
export const DEFAULT_THEME: Theme = 'light'

/** Exactly one of the three theme strings (the `settings.json → theme` validator). */
export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value)
}

export const LOOKS = ['classic', 'japanese'] as const
export type Look = (typeof LOOKS)[number]
export const DEFAULT_LOOK: Look = 'classic'

/** Exactly one of the two look strings (the `settings.json → look` validator, F-033). */
export function isLook(value: unknown): value is Look {
  return typeof value === 'string' && (LOOKS as readonly string[]).includes(value)
}

/** Each look and theme's `--bg`, lower-case #rrggbb; styles.css must match (unit test). */
export const LOOK_BACKGROUNDS: Readonly<Record<Look, Readonly<Record<Theme, string>>>> = {
  classic: { light: '#f7f5ff', sepia: '#f4ecd8', dark: '#17141f' },
  japanese: { light: '#f3efe4', sepia: '#f3e8e1', dark: '#121826' }
}

/** The window colour from saved settings; an invalid look or theme counts as its default. */
export function windowBackground(settings: { look?: unknown; theme?: unknown }): string {
  const look = isLook(settings.look) ? settings.look : DEFAULT_LOOK
  const theme = isTheme(settings.theme) ? settings.theme : DEFAULT_THEME
  return LOOK_BACKGROUNDS[look][theme]
}
