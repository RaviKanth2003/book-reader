// F-031: the settings screen's "Your data" section. "Back up…" asks main to write every saved file
// into one JSON file; "Restore…" asks main to check a chosen backup, then (after the confirm)
// restart with it. Main shows the file dialogs: the page never sees or sends a path. Mounted only
// while Settings is open, so the result line clears when the dialog closes.
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { DataRestorePickResult } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import {
  backupCountsText,
  backupFailedMessage,
  backupFailedNoNameMessage,
  backupSavedMessage,
  backupTooBigMessage,
  invalidBackupMessage,
  newerBackupMessage,
  restoreConfirmFailedMessage,
  restoreConfirmText
} from '../../lib/data-messages'
import { parseExportError } from '../../lib/export-messages'

/** A call that takes longer than this shows a spinner (ui-design: spinners only over 300 ms). */
const SPINNER_DELAY_MS = 300

const HELP = 'Save all your highlights, notes, reading positions and settings into one file, or put them back from one.'

type Action = 'backup' | 'restore'
type Result = { status: 'success' | 'error'; text: string }
type Checked = Extract<DataRestorePickResult, { status: 'ok' }>

export function DataSection(): React.JSX.Element {
  const [busy, setBusy] = useState<Action | null>(null)
  const [spinner, setSpinner] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [checked, setChecked] = useState<Checked | null>(null)
  const [confirming, setConfirming] = useState(false)
  const confirmRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  /** Runs one call with both buttons disabled and, after 300 ms, a spinner on the pressed one. */
  async function run(action: Action, call: () => Promise<void>): Promise<void> {
    if (busy !== null) return
    setBusy(action)
    setResult(null)
    const timer = setTimeout(() => {
      if (mounted.current) setSpinner(true)
    }, SPINNER_DELAY_MS)
    try {
      await call()
    } finally {
      clearTimeout(timer)
      if (mounted.current) {
        setBusy(null)
        setSpinner(false)
      }
    }
  }

  const show = (status: Result['status'], text: string): void => {
    if (mounted.current) setResult({ status, text })
  }

  const backUp = (): Promise<void> =>
    run('backup', async () => {
      try {
        const answer = await window.bookReader.dataBackup()
        if (answer.status === 'saved') show('success', backupSavedMessage(answer))
        else if (answer.status === 'too-big') show('error', backupTooBigMessage())
      } catch (error) {
        const failure =
          error instanceof Error ? parseExportError(error.name, error.message) : parseExportError(null, null)
        show(
          'error',
          failure.fileName === null
            ? backupFailedNoNameMessage(failure.reason)
            : backupFailedMessage(failure.fileName, failure.reason)
        )
      }
    })

  const pick = (): Promise<void> =>
    run('restore', async () => {
      let answer: DataRestorePickResult
      try {
        answer = await window.bookReader.dataRestorePick()
      } catch {
        show('error', backupFailedNoNameMessage('other'))
        return
      }
      if (answer.status === 'ok') {
        if (mounted.current) setChecked(answer)
      } else if (answer.status === 'invalid') show('error', invalidBackupMessage(answer.fileName, answer.reason))
      else if (answer.status === 'newer') show('error', newerBackupMessage(answer.fileName))
    })

  /** The confirm was dismissed (Cancel, Escape): main forgets the checked backup too. */
  const dismiss = (): void => {
    setChecked(null)
    void window.bookReader.dataRestoreCancel().catch(() => undefined)
  }

  const confirm = async (): Promise<void> => {
    if (checked === null || confirming) return
    setConfirming(true)
    try {
      // Main writes the pending restore and restarts the app; nothing more happens on this page.
      await window.bookReader.dataRestoreConfirm()
    } catch {
      if (mounted.current) {
        show('error', restoreConfirmFailedMessage(checked.fileName))
        setChecked(null)
        setConfirming(false)
      }
    }
  }

  const disabled = busy !== null || confirming

  return (
    <div data-setting="data" role="group" aria-labelledby="settings-data" className="flex flex-col gap-2">
      <h3 id="settings-data" className="m-0 mb-1 text-base font-extrabold text-text">
        Your data
      </h3>
      <p data-part="help" className="m-0 text-sm text-muted">{HELP}</p>
      <div data-part="actions" className="flex flex-wrap gap-2">
        <Button variant="secondary" size="md" disabled={disabled} aria-busy={busy === 'backup' && spinner} onClick={() => void backUp()}>
          {busy === 'backup' && spinner && (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
          )}
          Back up…
        </Button>
        <Button variant="secondary" size="md" disabled={disabled} aria-busy={busy === 'restore' && spinner} onClick={() => void pick()}>
          {busy === 'restore' && spinner && (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
          )}
          Restore…
        </Button>
      </div>
      {result !== null && (
        <p
          data-testid="data-result"
          data-status={result.status}
          role="status"
          className="m-0 flex items-start gap-2 text-sm text-text"
        >
          {result.status === 'success' ? (
            <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
          ) : (
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
          )}
          <span>{result.text}</span>
        </p>
      )}
      <Dialog
        ref={confirmRef}
        open={checked !== null}
        initialFocusRef={cancelRef}
        data-testid="restore-confirm"
        aria-labelledby="restore-confirm-title"
        aria-describedby="restore-confirm-text"
        // The confirm sits inside the Settings dialog: its close must not reach Settings' onClose.
        onClose={(event) => {
          event.stopPropagation()
          if (!confirming && checked !== null) dismiss()
        }}
        onCancel={(event) => {
          event.stopPropagation()
          // Escape cancels the confirm only, and not while the restart is under way.
          if (confirming) event.preventDefault()
        }}
        className="w-[min(28rem,calc(100vw-2rem))]"
      >
        <h3 id="restore-confirm-title" className="m-0 mb-3 text-lg font-extrabold text-text">
          Restore from a backup
        </h3>
        {checked !== null && (
          <>
            <p id="restore-confirm-text" className="m-0 mb-2 text-base text-text">
              {restoreConfirmText(checked.createdAt)}
            </p>
            <p className="m-0 text-sm text-muted">{backupCountsText(checked.bookCount, checked.highlightCount)}</p>
          </>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button ref={cancelRef} variant="secondary" size="md" disabled={confirming} onClick={dismiss}>
            Cancel
          </Button>
          <Button variant="primary" size="md" disabled={confirming} aria-busy={confirming} onClick={() => void confirm()}>
            {confirming && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
            Restore and restart
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
