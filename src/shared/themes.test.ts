import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LOOK,
  DEFAULT_THEME,
  LOOKS,
  LOOK_BACKGROUNDS,
  THEMES,
  isLook,
  isTheme,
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
    // Spec AC-2: Sepia's --bg is #F4ECD8; the constant is lower-case #rrggbb.
    expect(LOOK_BACKGROUNDS.classic.sepia).toBe('#f4ecd8')
    for (const theme of THEMES) expect(LOOK_BACKGROUNDS.classic[theme]).toMatch(/^#[0-9a-f]{6}$/)

    const css = readFileSync(resolve(__dirname, '..', 'renderer', 'src', 'styles.css'), 'utf8')
    const found = new Map<string, string>()
    for (const block of css.matchAll(/html\[data-theme='(\w+)'\]\s*\{([^}]*)\}/g)) {
      const bg = /--bg:\s*(#[0-9a-fA-F]{6})\s*;/.exec(block[2] ?? '')
      if (block[1] !== undefined && bg?.[1] !== undefined) found.set(block[1], bg[1].toLowerCase())
    }
    expect([...found.keys()].sort()).toEqual([...THEMES].sort())
    for (const theme of THEMES as readonly Theme[]) {
      expect(found.get(theme), `--bg of ${theme}`).toBe(LOOK_BACKGROUNDS.classic[theme].toLowerCase())
    }
  })
})

describe('looks (F-033)', () => {
  // Catches: windowBackground ignoring the look (always Classic), or ignoring the theme.
  it('F033_AC1_windowBackgroundFollowsLookAndTheme', () => {
    expect([...LOOKS]).toEqual(['classic', 'japanese'])
    expect(DEFAULT_LOOK).toBe('classic')
    for (const look of ['classic', 'japanese']) expect(isLook(look), look).toBe(true)
    for (const bad of ['zen', 'Japanese', 'CLASSIC', ' classic', '', null, undefined, 1, {}, ['japanese'], true]) {
      expect(isLook(bad), String(bad)).toBe(false)
    }

    // The spec's Japanese --bg values, and the F-005 Classic ones.
    expect(LOOK_BACKGROUNDS.japanese).toEqual({ light: '#f3efe4', sepia: '#f3e8e1', dark: '#121826' })
    expect(LOOK_BACKGROUNDS.classic).toEqual({ light: '#f7f5ff', sepia: '#f4ecd8', dark: '#17141f' })

    for (const look of LOOKS as readonly Look[]) {
      for (const theme of THEMES as readonly Theme[]) {
        expect(windowBackground({ look, theme }), `${look} ${theme}`).toBe(LOOK_BACKGROUNDS[look][theme])
      }
    }
    // Six distinct colours: a function that drops one of the two inputs can't pass.
    const all = new Set(LOOKS.flatMap((look) => THEMES.map((theme) => windowBackground({ look, theme }))))
    expect(all.size).toBe(6)

    // An invalid or missing look counts as Classic, an invalid or missing theme as Light.
    expect(windowBackground({ look: 'zen', theme: 'dark' })).toBe(LOOK_BACKGROUNDS.classic.dark)
    expect(windowBackground({ look: 5, theme: 'sepia' })).toBe(LOOK_BACKGROUNDS.classic.sepia)
    expect(windowBackground({ theme: 'sepia' })).toBe(LOOK_BACKGROUNDS.classic.sepia)
    expect(windowBackground({ look: 'japanese', theme: 'neon' })).toBe(LOOK_BACKGROUNDS.japanese.light)
    expect(windowBackground({ look: 'japanese' })).toBe(LOOK_BACKGROUNDS.japanese.light)
    expect(windowBackground({})).toBe(LOOK_BACKGROUNDS.classic.light)
  })

  // Catches: a Japanese --bg in styles.css that differs from the constant (a Classic frame or a
  // wrong-colour frame before first paint), or a Japanese block missing for one theme.
  it('F033_AC1_lookBackgroundsMatchStylesCss', () => {
    for (const look of LOOKS) for (const theme of THEMES) expect(LOOK_BACKGROUNDS[look][theme]).toMatch(/^#[0-9a-f]{6}$/)
    const css = readFileSync(resolve(__dirname, '..', 'renderer', 'src', 'styles.css'), 'utf8')
    const found = new Map<string, string>()
    for (const block of css.matchAll(/html\[data-theme='(\w+)'\]\s*\{([^}]*)\}/g)) {
      const bg = /--bg:\s*(#[0-9a-fA-F]{6})\s*;/.exec(block[2] ?? '')
      if (block[1] !== undefined && bg?.[1] !== undefined) found.set(`classic ${block[1]}`, bg[1].toLowerCase())
    }
    for (const block of css.matchAll(/html\[data-look='japanese'\]\[data-theme='(\w+)'\]\s*\{([^}]*)\}/g)) {
      const bg = /--bg:\s*(#[0-9a-fA-F]{6})\s*;/.exec(block[2] ?? '')
      if (block[1] !== undefined && bg?.[1] !== undefined) found.set(`japanese ${block[1]}`, bg[1].toLowerCase())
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
