import type { StorageNotice, StorageNoticeKind } from '../../shared/ipc'
import type { Outbox } from '../ipc/outbox'

/** Builds a notice with the exact F-000 message text. `file` is the name with `.json`. */
export function makeNotice(kind: 'recovered', file: string, keptAs: string): StorageNotice
export function makeNotice(kind: Exclude<StorageNoticeKind, 'recovered'>, file: string): StorageNotice
export function makeNotice(kind: StorageNoticeKind, file: string, keptAs?: string): StorageNotice {
  return { kind, file, message: messageFor(kind, file, keptAs ?? '') }
}

function messageFor(kind: StorageNoticeKind, file: string, keptAs: string): string {
  switch (kind) {
    case 'recovered':
      return `Couldn't read ${file}. It was kept as ${keptAs} and defaults are used.`
    case 'unreadable':
      return `Couldn't read ${file}. It was left unchanged; changes to it won't be saved.`
    case 'migration-failed':
      return `Couldn't update ${file} to the new format. It was left unchanged; changes to it won't be saved.`
    case 'read-only':
      return `${file} was made by a newer version of Book Reader. Update the app; changes to it won't be saved.`
    case 'save-failed':
      return `Couldn't save ${file}. Your last change may be lost.`
  }
}

/**
 * Returns the `notify` function storage calls: writes `[storage] <kind>: <message>` with `log`
 * (the console until F-023 adds a log file), then pushes the notice to the renderer's outbox.
 * It never throws: a notice that can't be delivered must not change what `load` or `save` do.
 * The outbox keeps an undelivered notice queued and sends it on the next attach.
 */
export function createNoticeSink(deps: {
  outbox: Outbox<StorageNotice>
  log: (line: string) => void
}): (notice: StorageNotice) => void {
  return (notice) => {
    try {
      deps.log(`[storage] ${notice.kind}: ${notice.message}`)
    } catch {
      // The log is a convenience; delivery to the page still matters.
    }
    try {
      deps.outbox.push(notice)
    } catch {
      // Nothing more to do here: the outbox keeps what it couldn't send.
    }
  }
}
