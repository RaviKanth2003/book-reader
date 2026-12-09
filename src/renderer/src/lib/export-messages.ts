// F-017: the export's toast sentences and the disabled button's tooltip.
import type { ExportReason } from '../../../shared/ipc'

export const EXPORT_LABEL = 'Export highlights to Markdown'
export const EXPORT_DISABLED_TOOLTIP = 'No highlights to export'
/** ADV-13: the saved toast's button. */
export const SHOW_IN_FOLDER_LABEL = 'Show in folder'

export function exportSavedMessage(count: number, fileName: string): string {
  return `Saved ${count} ${count === 1 ? 'highlight' : 'highlights'} to "${fileName}".`
}

const REASON_SENTENCES: Record<ExportReason, string> = {
  'folder-not-writable': "The folder couldn't be written to.",
  'file-locked': 'Another program is using the file.',
  'disk-full': 'The disk is full.',
  other: 'Something on this PC stopped the file from being written.'
}

export function exportFailedMessage(fileName: string, reason: ExportReason): string {
  return `Couldn't save "${fileName}". ${REASON_SENTENCES[reason]}`
}

const KNOWN_REASONS: readonly ExportReason[] = ['folder-not-writable', 'file-locked', 'disk-full', 'other']

function knownReason(value: string): ExportReason | null {
  return KNOWN_REASONS.find((reason) => reason === value) ?? null
}

/**
 * What a failed export carries across the preload: the Error's `name` is the reason and its
 * message is `reason` or `reason:chosen file name` (Windows file names have no colon). A name
 * that didn't survive the context bridge falls back to the message's prefix. Anything else (an
 * IPC error text) is reason `other` with no file name, never shown as a file name.
 */
export function parseExportError(name: unknown, message: unknown): { reason: ExportReason; fileName: string | null } {
  const text = typeof message === 'string' ? message : ''
  const prefix = text.split(':')[0] ?? ''
  const reason = (typeof name === 'string' ? knownReason(name) : null) ?? knownReason(prefix)
  if (reason === null) return { reason: 'other', fileName: null }
  const rest = text.startsWith(`${reason}:`) ? text.slice(reason.length + 1) : ''
  return { reason, fileName: rest === '' ? null : rest }
}
