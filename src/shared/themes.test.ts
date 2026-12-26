import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LOOK,
  DEFAULT_THEME,
  LOOKS,
  LOOK_BACKGROUNDS,
  THEMES,
  isClockTime,
  isEvening,
  isEveningTheme,
  isLook,
  isTheme,
  localMinutesOfDay,
  minutesOf,
  shownTheme,
  windowBackground,
  type Look,
  type Theme
} from './themes'

describe('themes (F-005)', () => {
  it('F005_AC2_themeValidator', () => {
    expect([...THEMES]).toEqual(['light', 'sepia', 'dark'])
    expect(DEFAULT_THEME).toBe('light')
    for (const theme of ['light', 'sepia', 'dark']) expect(isTheme(theme), theme).toBe(true)
    for (const bad of ['purple', 'Dark', 'LIGHT', ' light', '', null, undefined, 1, {}, ['dark'], true]) {
      expect(isTheme(bad), String(bad)).toBe(false)
    }
  })

  it('F005_AC2_backgroundsMatchStylesCss', () => {
    // F-067: the window shows Margin's --bg (Sepia #D8CDB4); the constant is lower-case #rrggbb.
    expect(LOOK_BACKGROUNDS.margin.sepia).toBe('#d8cdb4')
    for (const theme of THEMES) expect(LOOK_BACKGROUNDS.margin[theme]).toMatch(/^#[0-9a-f]{6}$/)

    const css = readFileSync(resolve(__dirname, '..', 'renderer', 'src', 'styles.css'), 'utf8')
    const found = new Map<string, string>()
    for (const block of css.matchAll(/html\[data-look='margin'\]\[data-theme='(\w+)'\]\s*\{([^}]*)\}/g)) {
      const bg = /--bg:\s*(#[0-9a-fA-F]{6})\s*;/.exec(block[2] ?? '')
      if (block[1] !== undefined && bg?.[1] !== undefined) found.set(block[1], bg[1].toLowerCase())
    }
    expect([...found.keys()].sort()).toEqual([...THEMES].sort())
    for (const theme of THEMES as readonly Theme[]) {
      expect(found.get(theme), `--bg of ${theme}`).toBe(LOOK_BACKGROUNDS.margin[theme].toLowerCase())
    }
  })
})

describe('looks (F-033)', () => {
  // Catches: windowBackground ignoring the look (always Classic), or ignoring the theme.
  it('F033_AC1_windowBackgroundFollowsLookAndTheme', () => {
    // F-067: Margin is the only look left; the two old strings are invalid values now.
    expect([...LOOKS]).toEqual(['margin'])
    expect(DEFAULT_LOOK).toBe('margin')
    expect(isLook('margin')).toBe(true)
    for (const bad of ['zen', 'classic', 'japanese', 'Japanese', 'CLASSIC', ' margin', '', null, undefined, 1, {}, ['margin'], true]) {
      expect(isLook(bad), String(bad)).toBe(false)
    }

    // F-058's --bg values, and no row for a look that is gone.
    expect(LOOK_BACKGROUNDS).toEqual({ margin: { light: '#d5d7d3', sepia: '#d8cdb4', dark: '#000000' } })

    for (const look of LOOKS as readonly Look[]) {
      for (const theme of THEMES as readonly Theme[]) {
        expect(windowBackground({ look, theme }, 12 * 60), `${look} ${theme}`).toBe(LOOK_BACKGROUNDS[look][theme])
      }
    }
    // Three distinct colours: a function that drops the theme can't pass.
    const all = new Set(LOOKS.flatMap((look) => THEMES.map((theme) => windowBackground({ look, theme }, 12 * 60))))
    expect(all.size).toBe(3)

    // An invalid or missing look counts as Margin, an invalid or missing theme as Light.
    expect(windowBackground({ look: 'zen', theme: 'dark' }, 12 * 60)).toBe(LOOK_BACKGROUNDS.margin.dark)
    expect(windowBackground({ look: 5, theme: 'sepia' }, 12 * 60)).toBe(LOOK_BACKGROUNDS.margin.sepia)
    expect(windowBackground({ theme: 'sepia' }, 12 * 60)).toBe(LOOK_BACKGROUNDS.margin.sepia)
    expect(windowBackground({ look: 'margin', theme: 'neon' }, 12 * 60)).toBe(LOOK_BACKGROUNDS.margin.light)
    expect(windowBackground({ look: 'margin' }, 12 * 60)).toBe(LOOK_BACKGROUNDS.margin.light)
    expect(windowBackground({}, 12 * 60)).toBe(LOOK_BACKGROUNDS.margin.light)
  })

  // Catches: an old look still valid (it would be read, saved or patched again), a default that is
  // not Margin, and a window that starts in an old look's colour because the file still names it.
  it('F067_AC1_marginIsTheOnlyLook', () => {
    expect([...LOOKS]).toEqual(['margin'])
    expect(DEFAULT_LOOK).toBe('margin')
    for (const old of ['classic', 'japanese', 'Classic', 'MARGIN', '', null, undefined, 1]) {
      expect(isLook(old), String(old)).toBe(false)
    }
    const table: Record<Theme, string> = { light: '#d5d7d3', sepia: '#d8cdb4', dark: '#000000' }
    for (const saved of [{}, { look: 'classic' }, { look: 'japanese' }, { look: null }, { look: 5 }]) {
      const label = JSON.stringify(saved)
      for (const theme of THEMES as readonly Theme[]) {
        expect(windowBackground({ ...saved, theme }, 12 * 60), `${label} ${theme}`).toBe(table[theme])
      }
      const night = { ...saved, theme: 'light', eveningTheme: 'sepia', eveningFrom: '20:00', eveningTo: '07:00' }
      expect(windowBackground(night, 21 * 60), `${label} in the evening`).toBe(table.sepia)
      expect(windowBackground(night, 12 * 60), `${label} by day`).toBe(table.light)
    }
  })

  // Catches: a Margin value that isLook refuses (the saved choice reads back as Classic), a wrong
  // first-paint colour for a theme, and an evening theme ignored inside Margin.
  it('F058_AC1_marginLookValueAndBackgrounds', () => {
    expect([...LOOKS]).toEqual(['margin'])
    expect(DEFAULT_LOOK).toBe('margin')
    expect(isLook('margin')).toBe(true)
    for (const bad of ['Margin', 'MARGIN', ' margin', 'Margin (preview)']) expect(isLook(bad), bad).toBe(false)
    const table: Record<Theme, string> = { light: '#d5d7d3', sepia: '#d8cdb4', dark: '#000000' }
    for (const theme of THEMES as readonly Theme[]) {
      expect(windowBackground({ look: 'margin', theme }, 12 * 60), theme).toBe(table[theme])
    }
    const night = { look: 'margin', theme: 'light', eveningTheme: 'sepia', eveningFrom: '20:00', eveningTo: '07:00' }
    expect(windowBackground(night, 21 * 60)).toBe(table.sepia)
    expect(windowBackground(night, 12 * 60)).toBe(table.light)
    expect(windowBackground({ look: 'Margin', theme: 'sepia' }, 12 * 60)).toBe(LOOK_BACKGROUNDS.margin.sepia)
  })

  // Catches: a Margin --bg in styles.css that differs from the constant (a wrong-colour frame
  // before first paint), or a Margin block missing for one theme.
  it('F033_AC1_lookBackgroundsMatchStylesCss', () => {
    for (const look of LOOKS) for (const theme of THEMES) expect(LOOK_BACKGROUNDS[look][theme]).toMatch(/^#[0-9a-f]{6}$/)
    const css = readFileSync(resolve(__dirname, '..', 'renderer', 'src', 'styles.css'), 'utf8')
    const found = new Map<string, string>()
    for (const block of css.matchAll(/html\[data-look='(margin)'\]\[data-theme='(\w+)'\]\s*\{([^}]*)\}/g)) {
      const bg = /--bg:\s*(#[0-9a-fA-F]{6})\s*;/.exec(block[3] ?? '')
      if (bg?.[1] !== undefined) found.set(`${block[1]} ${block[2]}`, bg[1].toLowerCase())
    }
    expect([...found.keys()].sort()).toEqual(
      LOOKS.flatMap((look) => THEMES.map((theme) => `${look} ${theme}`)).sort()
    )
    for (const look of LOOKS as readonly Look[]) {
      for (const theme of THEMES as readonly Theme[]) {
        expect(found.get(`${look} ${theme}`), `--bg of ${look} ${theme}`).toBe(LOOK_BACKGROUNDS[look][theme])
      }
    }
  })
})

const at = (time: string): number => minutesOf(time)
const evening = (theme: Theme, eveningTheme: string, from: string, to: string) => ({
  theme,
  eveningTheme,
  eveningFrom: from,
  eveningTo: to
})

describe('evening theme (F-043)', () => {
  // Catches: an end minute that is inside the range, a start minute that is outside, a wrap
  // handled with && (nothing is ever evening past midnight), a range that ignores Off, equal
  // times treated as "always", an override used in the daytime, and an override ignored in the evening.
  it('F043_AC1_shownThemeTable', () => {
    const rows: Array<[Theme, string, string, string, string, Theme | null, Theme]> = [
      ['light', 'off', '20:00', '07:00', '23:00', null, 'light'],
      ['light', 'dark', '20:00', '07:00', '19:59', null, 'light'],
      ['light', 'dark', '20:00', '07:00', '20:00', null, 'dark'],
      ['light', 'dark', '20:00', '07:00', '00:00', null, 'dark'],
      ['light', 'dark', '20:00', '07:00', '06:59', null, 'dark'],
      ['light', 'dark', '20:00', '07:00', '07:00', null, 'light'],
      ['sepia', 'dark', '13:00', '15:00', '14:00', null, 'dark'],
      ['sepia', 'dark', '13:00', '15:00', '15:00', null, 'sepia'],
      ['light', 'dark', '20:00', '20:00', '20:00', null, 'light'],
      ['light', 'dark', '20:00', '07:00', '22:00', 'sepia', 'sepia'],
      ['light', 'dark', '20:00', '07:00', '12:00', 'sepia', 'light']
    ]
    for (const [theme, eveningTheme, from, to, time, override, shown] of rows) {
      expect(
        shownTheme(evening(theme, eveningTheme, from, to), at(time), override),
        `${theme} ${eveningTheme} ${from}-${to} at ${time}, override ${String(override)}`
      ).toBe(shown)
    }

    // The edges of isEvening, in a wrapping and a same-day range, and Off / equal times.
    const night = evening('light', 'sepia', '20:00', '07:00')
    expect(isEvening(night, at('20:00'))).toBe(true)
    expect(isEvening(night, at('19:59'))).toBe(false)
    expect(isEvening(night, at('06:59'))).toBe(true)
    expect(isEvening(night, at('07:00'))).toBe(false)
    expect(isEvening(night, at('23:59'))).toBe(true)
    const noon = evening('light', 'dark', '13:00', '15:00')
    expect(isEvening(noon, at('12:59'))).toBe(false)
    expect(isEvening(noon, at('13:00'))).toBe(true)
    expect(isEvening(noon, at('14:59'))).toBe(true)
    expect(isEvening(noon, at('15:00'))).toBe(false)
    expect(isEvening(evening('light', 'off', '20:00', '07:00'), at('23:00'))).toBe(false)
    expect(isEvening(evening('light', 'dark', '08:00', '08:00'), at('08:00'))).toBe(false)
    expect(isEvening(evening('light', 'dark', '08:00', '08:00'), at('12:00'))).toBe(false)

    // The evening theme itself is what shows (Sepia, not a hard-coded Dark); the override wins only in the evening.
    expect(shownTheme(night, at('21:00'), null)).toBe('sepia')
    expect(shownTheme(night, at('21:00'), 'light')).toBe('light')
    expect(shownTheme(night, at('21:00'), 'dark')).toBe('dark')
    // The time conversion.
    expect(minutesOf('00:00')).toBe(0)
    expect(minutesOf('20:30')).toBe(1230)
    expect(minutesOf('23:59')).toBe(1439)
  })

  // Catches: a window colour that ignores the time (always the daytime theme, a flash of Light
  // at an evening start), one that ignores the look, one that uses the evening theme with Off,
  // and a localMinutesOfDay that reads UTC.
  it('F043_AC4_windowBackgroundByTime', () => {
    for (const look of LOOKS as readonly Look[]) {
      const saved = { look, theme: 'light', eveningTheme: 'dark', eveningFrom: '20:00', eveningTo: '07:00' }
      expect(windowBackground(saved, at('21:00')), `${look} at 21:00`).toBe(LOOK_BACKGROUNDS[look].dark)
      expect(windowBackground(saved, at('12:00')), `${look} at 12:00`).toBe(LOOK_BACKGROUNDS[look].light)
      expect(windowBackground(saved, at('06:59')), `${look} at 06:59`).toBe(LOOK_BACKGROUNDS[look].dark)
      expect(windowBackground(saved, at('07:00')), `${look} at 07:00`).toBe(LOOK_BACKGROUNDS[look].light)
      expect(windowBackground({ ...saved, eveningTheme: 'sepia' }, at('21:00'))).toBe(LOOK_BACKGROUNDS[look].sepia)
      expect(windowBackground({ ...saved, eveningTheme: 'off' }, at('21:00')), `${look} Off`).toBe(
        LOOK_BACKGROUNDS[look].light
      )
    }
    // Fields missing (an older settings object): evening Off.
    expect(windowBackground({ look: 'margin', theme: 'sepia' }, at('21:00'))).toBe(LOOK_BACKGROUNDS.margin.sepia)

    // localMinutesOfDay reads the local wall clock of a Date.
    expect(localMinutesOfDay(new Date(2026, 11, 20, 21, 5, 59))).toBe(21 * 60 + 5)
    expect(localMinutesOfDay(new Date(2026, 0, 1, 0, 0, 0))).toBe(0)
    expect(localMinutesOfDay(new Date(2026, 5, 1, 23, 59, 59))).toBe(1439)
  })

  // Catches: validators that accept any string or any number, a one-digit hour, seconds, and
  // padding; an evening-theme validator that accepts Light.
  it('F043_AC6_validators', () => {
    for (const good of ['off', 'sepia', 'dark']) expect(isEveningTheme(good), good).toBe(true)
    for (const bad of ['light', 'purple', 'Dark', 'OFF', '', ' dark', null, undefined, 1, {}, ['dark'], true]) {
      expect(isEveningTheme(bad), String(bad)).toBe(false)
    }
    for (const good of ['00:00', '23:59', '07:00', '20:00', '12:34']) expect(isClockTime(good), good).toBe(true)
    for (const bad of ['24:00', '25:99', '12:60', '7:00', '07:0', '07:00:00', ' 07:00', '07:00 ', '0700', '07-00', '', 'ab:cd', 700, null, undefined, {}, ['07:00']]) {
      expect(isClockTime(bad), String(bad)).toBe(false)
    }
  })
})

describe('black Dark (F-052)', () => {
  // Catches: a constant left at the tinted colour, a --bg in styles.css that differs from it, and a
  // window colour that stays Light when the evening theme shows Dark.
  it('F052_AC2_windowBackgroundBlack', () => {
    const css = readFileSync(resolve(__dirname, '..', 'renderer', 'src', 'styles.css'), 'utf8')
    for (const look of LOOKS as readonly Look[]) {
      const block = new RegExp(`html\\[data-look='${look}'\\]\\[data-theme='dark'\\]\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''
      expect(LOOK_BACKGROUNDS[look].dark, `${look}: LOOK_BACKGROUNDS`).toBe('#000000')
      expect(/--bg:\s*(#[0-9a-fA-F]{6})\s*;/.exec(block)?.[1], `${look}: --bg`).toBe('#000000')
      const saved = { look, theme: 'light', eveningTheme: 'dark', eveningFrom: '20:00', eveningTo: '07:00' }
      expect(windowBackground(saved, at('21:00')), `${look} at 21:00`).toBe('#000000')
    }
  })
})
