import { describe, expect, it } from 'vitest'
import { buildShortcutCommand, psQuote, shortcutPlan } from './shortcut.mjs'

const PROJECT = 'C:\\Users\\me\\Downloads\\System Design Practise\\book-reader'
const DESKTOP = 'C:\\Users\\me\\OneDrive\\Desktop'

describe('shortcutPlan', () => {
  it('puts the shortcut on the desktop and starts electron.exe with the project folder', () => {
    expect(shortcutPlan(PROJECT, DESKTOP)).toEqual({
      shortcutPath: 'C:\\Users\\me\\OneDrive\\Desktop\\Book Reader.lnk',
      targetPath: `${PROJECT}\\node_modules\\electron\\dist\\electron.exe`,
      arguments: `"${PROJECT}"`,
      workingDirectory: PROJECT
    })
  })

  it('drops a trailing backslash so the quoted argument does not end in \\"', () => {
    const plan = shortcutPlan(`${PROJECT}\\`, `${DESKTOP}\\`)
    expect(plan.arguments).toBe(`"${PROJECT}"`)
    expect(plan.workingDirectory).toBe(PROJECT)
    expect(plan.shortcutPath).toBe(`${DESKTOP}\\Book Reader.lnk`)
  })
})

describe('psQuote', () => {
  it('wraps in single quotes and doubles single quotes', () => {
    expect(psQuote("C:\\O'Brien\\x")).toBe("'C:\\O''Brien\\x'")
  })

  it('doubles the typographic single quotes PowerShell also accepts (U+2018 to U+201B)', () => {
    expect(psQuote('Bob’s Books')).toBe("'Bob’’s Books'")
    expect(psQuote('x’+’y')).toBe("'x’’+’’y'")
    expect(psQuote("a‘b’c‚d‛e'f")).toBe(
      "'a‘‘b’’c‚‚d‛‛e''f'"
    )
  })

  it('leaves $, backticks and double quotes literal', () => {
    expect(psQuote('a $b `c "d"')).toBe('\'a $b `c "d"\'')
  })
})

describe('buildShortcutCommand', () => {
  const command = buildShortcutCommand(shortcutPlan(PROJECT, DESKTOP))

  it('uses the WScript.Shell COM object and saves the shortcut', () => {
    expect(command).toContain('(New-Object -ComObject WScript.Shell).CreateShortcut($path)')
    expect(command).toMatch(/\$s\.Save\(\)$/)
    expect(command).toContain("$ErrorActionPreference = 'Stop'")
  })

  it('quotes every path, keeping spaces inside one string', () => {
    expect(command).toContain(`$path = 'C:\\Users\\me\\OneDrive\\Desktop\\Book Reader.lnk'`)
    expect(command).toContain(
      `$s.TargetPath = '${PROJECT}\\node_modules\\electron\\dist\\electron.exe'`
    )
    expect(command).toContain(`$s.Arguments = '"${PROJECT}"'`)
    expect(command).toContain(`$s.WorkingDirectory = '${PROJECT}'`)
  })

  it('replaces an existing shortcut', () => {
    expect(command).toContain(
      'if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force }'
    )
  })

  it('escapes a single quote in a folder name', () => {
    const quoted = buildShortcutCommand(shortcutPlan("C:\\Bob's Books\\book-reader", DESKTOP))
    expect(quoted).toContain("$s.WorkingDirectory = 'C:\\Bob''s Books\\book-reader'")
    expect(quoted).toContain(`$s.Arguments = '"C:\\Bob''s Books\\book-reader"'`)
  })

  it('escapes a typographic apostrophe in a folder name', () => {
    const quoted = buildShortcutCommand(
      shortcutPlan('C:\\Bob\u2019s Books\\book-reader', 'C:\\x\u2019+\u2019y')
    )
    expect(quoted).toContain("$path = 'C:\\x\u2019\u2019+\u2019\u2019y\\Book Reader.lnk'")
    expect(quoted).toContain("$s.WorkingDirectory = 'C:\\Bob\u2019\u2019s Books\\book-reader'")
    expect(quoted).toContain(`$s.Arguments = '"C:\\Bob\u2019\u2019s Books\\book-reader"'`)
  })
})
