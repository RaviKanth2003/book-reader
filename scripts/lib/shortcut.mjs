// Pure helpers for scripts/create-shortcut.mjs (C-003): the shortcut's paths and the PowerShell
// command that writes it. No I/O here, so they can be unit-tested without touching the desktop.
import { win32 } from 'node:path'

export const SHORTCUT_NAME = 'Book Reader.lnk'

/** Asks Windows for the desktop folder (it may be moved, for example into OneDrive). */
export const DESKTOP_FOLDER_COMMAND =
  "[Console]::OutputEncoding = [Text.Encoding]::UTF8; [Environment]::GetFolderPath('Desktop')"

/**
 * Where the shortcut goes and what it starts.
 * @param {string} projectDir the book-reader folder (with or without a trailing backslash)
 * @param {string} desktopDir the user's desktop folder
 */
export function shortcutPlan(projectDir, desktopDir) {
  // resolve() drops a trailing backslash: `"C:\x\"` would make Windows read `\"` as a literal quote.
  const project = win32.resolve(projectDir)
  return {
    shortcutPath: win32.join(win32.resolve(desktopDir), SHORTCUT_NAME),
    // electron.exe is a GUI program, so the shortcut opens no console window.
    targetPath: win32.join(project, 'node_modules', 'electron', 'dist', 'electron.exe'),
    // Same as `electron .` run in the project folder. Double quotes keep a path with spaces
    // (like "System Design Practise") as one argument.
    arguments: `"${project}"`,
    workingDirectory: project
  }
}

/**
 * Every character PowerShell accepts as a single quote: the ASCII ' and the typographic
 * ‘ ’ ‚ ‛ (U+2018 to U+201B). Any of them ends a single-quoted string, so all must be escaped.
 */
const PS_SINGLE_QUOTES = /['‘’‚‛]/g

/**
 * A PowerShell single-quoted string literal: nothing inside is expanded ($, `, " are literal);
 * each single-quote character (ASCII or typographic) is written twice, which PowerShell reads
 * back as one.
 * @param {string} value
 */
export function psQuote(value) {
  return `'${value.replace(PS_SINGLE_QUOTES, '$&$&')}'`
}

/**
 * The PowerShell command (for `powershell.exe -NoProfile -Command`) that writes the shortcut
 * through the Windows Script Host COM object. An existing shortcut is deleted first, so running
 * it twice replaces the shortcut instead of keeping old settings.
 * @param {ReturnType<typeof shortcutPlan>} plan
 */
export function buildShortcutCommand(plan) {
  return [
    "$ErrorActionPreference = 'Stop'",
    `$path = ${psQuote(plan.shortcutPath)}`,
    'if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force }',
    '$s = (New-Object -ComObject WScript.Shell).CreateShortcut($path)',
    `$s.TargetPath = ${psQuote(plan.targetPath)}`,
    `$s.Arguments = ${psQuote(plan.arguments)}`,
    `$s.WorkingDirectory = ${psQuote(plan.workingDirectory)}`,
    `$s.IconLocation = ${psQuote(`${plan.targetPath},0`)}`,
    "$s.Description = 'Book Reader'",
    '$s.WindowStyle = 1',
    '$s.Save()'
  ].join('; ')
}
