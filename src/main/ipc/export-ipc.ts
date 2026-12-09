// `highlights:export` (F-017): the page sends a file name and the Markdown; main shows its own save
// dialog, then writes the file atomically. The page never chooses the folder.
//
//   page ─► preload exportHighlights ─► sender check ─► argument rules ─► save dialog ─► write
//            (ok: false becomes a rejection)  (other: refused)  (bad: one log line)   (cancel: saved false)
// Main answers with a value ({ ok, ... }) so a refusal doesn't print a "handler error" in main.
// The log gets the file name and reason codes only: never the Markdown, a note or a folder path (D10).
//
// ADV-13 `highlights:show-in-folder`: the saved toast's "Show in folder". The page never sends a
// path: each saved reply carries a `fileId`, and main shows only a file it wrote this session.
//   page ─► fileId ─► sender check ─► known id? ─► shell.showItemInFolder(the path main wrote)
//                     (other: false) (no: false, one log line)
import { ipcMain, type BrowserWindow, type SaveDialogOptions } from 'electron'
import { basename, dirname, join } from 'node:path'
import { IpcChannel, type ExportReason, type ExportReply } from '../../shared/ipc'
import { ExportWriteError, MAX_FILE_NAME, writeExportFile } from '../export/write-export-file'
import type { Log } from '../log'

export const MAX_MARKDOWN_CHARS = 50_000_000
/** ADV-13: how many saved files "Show in folder" remembers (the toast stack shows at most 3). */
export const MAX_SHOWN_FILES = 20

export type ExportArgsCheck = { ok: true } | { ok: false; field: 'fileName' | 'markdown'; reason: string }

export function checkExportArgs(fileName: unknown, markdown: unknown): ExportArgsCheck {
  if (typeof fileName !== 'string') return { ok: false, field: 'fileName', reason: 'not a string' }
  if (fileName === '') return { ok: false, field: 'fileName', reason: 'empty' }
  if (fileName.length > MAX_FILE_NAME) return { ok: false, field: 'fileName', reason: 'too long' }
  if (/[\\/]/.test(fileName)) return { ok: false, field: 'fileName', reason: 'has a path separator' }
  if (!fileName.endsWith('.md')) return { ok: false, field: 'fileName', reason: 'not .md' }
  if (typeof markdown !== 'string') return { ok: false, field: 'markdown', reason: 'not a string' }
  if (markdown.length > MAX_MARKDOWN_CHARS) return { ok: false, field: 'markdown', reason: 'too long' }
  return { ok: true }
}

/** The count from the Markdown's summary line (the third line); null if it isn't there. Reads nothing else. */
export function countFromMarkdown(markdown: string): number | null {
  const match = /^(\d{1,9}) highlights?, exported from Book Reader on /.exec(markdown.split('\n', 3)[2] ?? '')
  return match === null ? null : Number(match[1])
}

export interface ExportIpcDeps {
  log: Pick<Log, 'info' | 'warn'>
  showSaveDialog(win: BrowserWindow, options: SaveDialogOptions): Promise<{ canceled: boolean; filePath?: string }>
  /** The user's Documents folder, the first dialog's folder. */
  documentsPath: string
  /** ADV-13: opens Explorer with the file selected (shell.showItemInFolder). */
  showItemInFolder(path: string): void
}

/** Registers the handler for `win`'s page only. Returns the function that removes it. */
export function registerExportIpc(win: BrowserWindow, deps: ExportIpcDeps): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents
  /** The folder of the last saved export; in memory only. */
  let lastFolder: string | null = null
  let busy = false
  /** ADV-13: the files written this session, by the id their saved reply carried; in memory only. */
  const written = new Map<number, string>()
  let nextFileId = 1

  ipcMain.handle(
    IpcChannel.highlightsExport,
    async (event, fileName: unknown, markdown: unknown): Promise<ExportReply> => {
      if (!fromPage(event.sender)) return { ok: false, reason: 'other' }
      const check = checkExportArgs(fileName, markdown)
      if (!check.ok) {
        deps.log.warn(`[export] refused: ${check.field} (${check.reason})`)
        return { ok: false, reason: 'other' }
      }
      if (busy) return { ok: true, value: { saved: false } }
      busy = true
      try {
        const name = fileName as string
        const chosen = await deps.showSaveDialog(win, {
          defaultPath: join(lastFolder ?? deps.documentsPath, name),
          filters: [{ name: 'Markdown', extensions: ['md'] }]
        })
        if (chosen.canceled || chosen.filePath === undefined || chosen.filePath === '') {
          return { ok: true, value: { saved: false } }
        }
        try {
          await writeExportFile(chosen.filePath, markdown as string)
        } catch (error) {
          const reason: ExportReason = error instanceof ExportWriteError ? error.reason : 'other'
          deps.log.warn(`[export] failed: ${reason}`)
          return { ok: false, reason, fileName: basename(chosen.filePath) }
        }
        lastFolder = dirname(chosen.filePath)
        const savedName = basename(chosen.filePath)
        const count = countFromMarkdown(markdown as string)
        deps.log.info(`[export] saved ${count === null ? 'highlights' : `${count} ${count === 1 ? 'highlight' : 'highlights'}`} as "${savedName}"`)
        const fileId = nextFileId++
        written.set(fileId, chosen.filePath)
        for (const old of written.keys()) {
          if (written.size <= MAX_SHOWN_FILES) break
          written.delete(old)
        }
        return { ok: true, value: { saved: true, fileName: savedName, fileId } }
      } catch {
        deps.log.warn('[export] failed: other')
        return { ok: false, reason: 'other' }
      } finally {
        busy = false
      }
    }
  )
  ipcMain.handle(IpcChannel.highlightsShowInFolder, (event, fileId: unknown): boolean => {
    if (!fromPage(event.sender)) return false
    const path = typeof fileId === 'number' ? written.get(fileId) : undefined
    if (path === undefined) {
      deps.log.warn('[export] show in folder refused: not a file saved this session')
      return false
    }
    deps.showItemInFolder(path)
    return true
  })
  return () => {
    ipcMain.removeHandler(IpcChannel.highlightsExport)
    ipcMain.removeHandler(IpcChannel.highlightsShowInFolder)
  }
}
