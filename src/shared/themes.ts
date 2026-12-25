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

export const LOOKS = ['classic', 'japanese', 'margin'] as const
export type Look = (typeof LOOKS)[number]
export const DEFAULT_LOOK: Look = 'classic'

/** Exactly one of the three look strings (the `settings.json → look` validator, F-033). */
export function isLook(value: unknown): value is Look {
  return typeof value === 'string' && (LOOKS as readonly string[]).includes(value)
}

/** Each look and theme's `--bg`, lower-case #rrggbb; styles.css must match (unit test). */
export const LOOK_BACKGROUNDS: Readonly<Record<Look, Readonly<Record<Theme, string>>>> = {
  classic: { light: '#f7f5ff', sepia: '#f4ecd8', dark: '#000000' },
  japanese: { light: '#f3efe4', sepia: '#f3e8e1', dark: '#000000' },
  margin: { light: '#d5d7d3', sepia: '#d8cdb4', dark: '#000000' }
}

export const EVENING_THEMES = ['off', 'sepia', 'dark'] as const
export type EveningTheme = (typeof EVENING_THEMES)[number]
export const DEFAULT_EVENING_THEME: EveningTheme = 'off'
export const DEFAULT_EVENING_FROM = '20:00'
export const DEFAULT_EVENING_TO = '07:00'

/** Exactly off, sepia or dark (the `settings.json -> eveningTheme` validator, F-043). */
export function isEveningTheme(value: unknown): value is EveningTheme {
  return typeof value === 'string' && (EVENING_THEMES as readonly string[]).includes(value)
}

/** A string "HH:MM", two digits each, 00:00..23:59. */
export function isClockTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

/** "20:30" -> 1230; assumes isClockTime. */
export function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

/** Local wall clock of a Date as minutes since midnight (0..1439). */
export function localMinutesOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes()
}

export interface EveningSettings {
  eveningTheme?: unknown
  eveningFrom?: unknown
  eveningTo?: unknown
}

/** Not off, from != to, and the time is in [from, to) (wraps midnight). Bad fields -> false. */
export function isEvening(settings: EveningSettings, minutesOfDay: number): boolean {
  if (!isEveningTheme(settings.eveningTheme) || settings.eveningTheme === 'off') return false
  if (!isClockTime(settings.eveningFrom) || !isClockTime(settings.eveningTo)) return false
  const from = minutesOf(settings.eveningFrom)
  const to = minutesOf(settings.eveningTo)
  if (from === to) return false
  return from < to ? minutesOfDay >= from && minutesOfDay < to : minutesOfDay >= from || minutesOfDay < to
}

/** The theme to show: daytime -> settings.theme; evening -> the override, else the evening theme. */
export function shownTheme(
  settings: EveningSettings & { theme?: unknown },
  minutesOfDay: number,
  override: Theme | null
): Theme {
  if (isEvening(settings, minutesOfDay) && isEveningTheme(settings.eveningTheme)) {
    if (override) return override
    if (settings.eveningTheme !== 'off') return settings.eveningTheme
  }
  return isTheme(settings.theme) ? settings.theme : DEFAULT_THEME
}

/** The window colour from saved settings and the clock; an invalid look or theme counts as its default. */
export function windowBackground(
  settings: { look?: unknown; theme?: unknown } & EveningSettings,
  minutesOfDay: number
): string {
  const look = isLook(settings.look) ? settings.look : DEFAULT_LOOK
  return LOOK_BACKGROUNDS[look][shownTheme(settings, minutesOfDay, null)]
}
