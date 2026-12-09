// The `saved:get` / `saved:patch` pair (v0.1b saved-data contract, F-023). The renderer sees and
// writes only each file's renderer fields; main checks every argument before anything changes.
import { ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import {
  IpcChannel,
  type SavedFileName,
  type SavedPatchSyncResult,
  type SavedResult
} from '../../shared/ipc'
import type { Log } from '../log'
import type { SavedFile } from '../saved/saved-file'
import { checkPatch, pickFields } from '../saved/saved-fields'

export interface SavedIpcDeps {
  files: { settings: SavedFile<object>; session: SavedFile<object> }
  log: Pick<Log, 'warn'>
  /** An extra per-value rule; returns a rejection reason or null. F-026 adds the lastBook path check. */
  checkValue?(file: SavedFileName, field: string, value: unknown): string | null
  /** F-012: called with the accepted changes right after they are applied in memory (both patch channels). */
  afterPatch?(file: SavedFileName, changes: Record<string, unknown>): void
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'unknown')

const isFileName = (value: unknown): value is SavedFileName =>
  value === 'settings' || value === 'session'

/** A field name the page sent, safe for a log line: a plain identifier, or nothing. */
const loggable = (field: string | null): string =>
  field !== null && /^[A-Za-z0-9_]{1,64}$/.test(field) ? ` "${field}"` : ''

function view(file: SavedFile<object>, result: SavedResult<object>): SavedResult<Record<string, unknown>> {
  return { data: pickFields(result.data, file.rendererFields), readOnly: result.readOnly }
}

/** Unknown file → throws an Error. Else the file's renderer view: its renderer fields only. */
export function savedGet(deps: SavedIpcDeps, file: unknown): SavedResult<Record<string, unknown>> {
  if (!isFileName(file)) throw new Error('saved:get: unknown file.')
  const saved = deps.files[file]
  return view(saved, saved.get())
}

/**
 * The checks every renderer patch passes (both channels): throws, after one log line naming the
 * file, the field and the reason (never the value), on an unknown file, a non-object, a field the
 * renderer may not write (`window`), an unknown field, an invalid value, or a value `checkValue`
 * refuses. Otherwise returns the file and the checked changes. Synchronous; changes nothing.
 */
function checkRendererPatch(
  deps: SavedIpcDeps,
  file: unknown,
  changes: unknown,
  channel: string
): { saved: SavedFile<object>; changes: Record<string, unknown> } {
  if (!isFileName(file)) {
    deps.log.warn('[saved] refused a change: unknown file.')
    throw new Error(`${channel}: unknown file.`)
  }
  const saved = deps.files[file]
  const refuse = (field: string | null, reason: string): Error => {
    deps.log.warn(`[saved] refused a change to ${file}.json:${loggable(field)} (${reason}).`)
    return new Error(`${channel}: the change to ${file}.json was refused (${reason}).`)
  }

  const check = checkPatch(changes, saved.fields, saved.rendererFields)
  if (!check.ok) throw refuse(check.field, check.reason)
  for (const [field, value] of Object.entries(check.changes)) {
    const reason = deps.checkValue?.(file, field, value) ?? null
    if (reason !== null) throw refuse(field, reason)
  }
  return { saved, changes: check.changes }
}

/** Runs F-012's hook; a throw never fails the patch (one warn line, the error's name only). */
function runAfterPatch(deps: SavedIpcDeps, file: unknown, changes: Record<string, unknown>): void {
  try {
    deps.afterPatch?.(file as SavedFileName, changes)
  } catch (error) {
    deps.log.warn(`[saved] an after-patch step failed: ${errorName(error)}`)
  }
}

/**
 * Rejects (see checkRendererPatch) and nothing changes, or: an empty object returns the current
 * view without saving; otherwise patches the file and returns its new view once it is saved.
 */
export async function savedPatch(
  deps: SavedIpcDeps,
  file: unknown,
  changes: unknown
): Promise<SavedResult<Record<string, unknown>>> {
  const checked = checkRendererPatch(deps, file, changes, 'saved:patch')
  const { saved } = checked
  if (Object.keys(checked.changes).length === 0) return view(saved, saved.get())
  // patch() changes memory before its first await, so the hook sees the new data at once.
  const saving = saved.patch(checked.changes)
  runAfterPatch(deps, file, checked.changes)
  return view(saved, await saving)
}

/**
 * F-026: `saved:patch-sync`, the page's last save while it unloads. The same checks as savedPatch
 * (a refusal → `{ ok: false, error: <the error's name> }`, nothing changes). Otherwise applies the
 * change before returning: memory changes and the save is queued at once, so `will-quit`'s
 * flush() writes it; it doesn't wait for the disk. Never throws (the page is blocked until it
 * gets an answer).
 */
export function savedPatchSync(deps: SavedIpcDeps, file: unknown, changes: unknown): SavedPatchSyncResult {
  let checked: ReturnType<typeof checkRendererPatch>
  try {
    checked = checkRendererPatch(deps, file, changes, 'saved:patch-sync')
  } catch (error) {
    return { ok: false, error: errorName(error) }
  }
  if (Object.keys(checked.changes).length === 0) return { ok: true }
  // patch() changes memory and starts the save synchronously; its promise only reports the disk.
  checked.saved.patch(checked.changes).catch((error: unknown) => {
    deps.log.warn(`[saved] couldn't save a change: ${errorName(error)}`)
  })
  runAfterPatch(deps, file, checked.changes)
  return { ok: true }
}

/**
 * Registers the handlers (`saved:get`, `saved:patch`, `saved:patch-sync`) for `win`'s page only
 * (any other sender is refused, as in book-ipc). Returns the function that removes them.
 */
export function registerSavedIpc(win: BrowserWindow, deps: SavedIpcDeps): () => void {
  const contents = win.webContents
  const fromPage = (sender: unknown): boolean => !contents.isDestroyed() && sender === contents

  ipcMain.handle(IpcChannel.savedGet, (event, file: unknown) => {
    if (!fromPage(event.sender)) throw new Error('saved:get: not from the app window.')
    return savedGet(deps, file)
  })
  ipcMain.handle(IpcChannel.savedPatch, (event, file: unknown, changes: unknown) => {
    if (!fromPage(event.sender)) return Promise.reject(new Error('saved:patch: not from the app window.'))
    return savedPatch(deps, file, changes)
  })
  // A sync sender waits until returnValue is set, so every path sets it.
  const onPatchSync = (event: IpcMainEvent, file: unknown, changes: unknown): void => {
    const result: SavedPatchSyncResult = fromPage(event.sender)
      ? savedPatchSync(deps, file, changes)
      : { ok: false, error: 'Error' }
    event.returnValue = result
  }
  ipcMain.on(IpcChannel.savedPatchSync, onPatchSync)
  return () => {
    ipcMain.removeHandler(IpcChannel.savedGet)
    ipcMain.removeHandler(IpcChannel.savedPatch)
    ipcMain.removeListener(IpcChannel.savedPatchSync, onPatchSync)
  }
}
