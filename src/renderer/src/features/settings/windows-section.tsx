// F-018 AC-5: the settings screen's "Windows" section. Adds or removes Book Reader's per-user
// "Open with" entries for PDFs (main runs reg.exe; the page only asks), and says where they stand.
import { LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { OpenWithStatus } from '../../../../shared/ipc'
import { Button } from '../../components/ui/button'
import { OPEN_WITH_ERROR, openWithView } from '../../lib/open-with-view'
import { noticesStore } from '../../stores/notices-store'

/** A change that takes longer than this shows a spinner (ui-design: spinners only over 300 ms). */
const SPINNER_DELAY_MS = 300

const DEFAULT_APP_HINT =
  'To make Book Reader your default PDF app: right-click a PDF, choose Open with › Choose another app › Book Reader, then Always.'

export function WindowsSection(): React.JSX.Element {
  const [status, setStatus] = useState<OpenWithStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [spinner, setSpinner] = useState(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    window.bookReader.openWithStatus().then(
      (next) => {
        if (mounted.current) setStatus(next)
      },
      () => {
        // Status unknown: show the plain "not in the list" state; a change would then report.
        if (mounted.current) setStatus({ available: true, state: 'not-registered' })
      }
    )
    return () => {
      mounted.current = false
    }
  }, [])

  const view = status === null ? null : openWithView(status)

  const change = async (action: 'register' | 'unregister'): Promise<void> => {
    if (busy) return
    setBusy(true)
    const timer = setTimeout(() => {
      if (mounted.current) setSpinner(true)
    }, SPINNER_DELAY_MS)
    try {
      const next =
        action === 'register' ? await window.bookReader.openWithRegister() : await window.bookReader.openWithUnregister()
      if (mounted.current) setStatus(next)
    } catch {
      noticesStore.getState().push('error', OPEN_WITH_ERROR)
      // Show where things really stand after the refusal (a failed add removed what it wrote).
      try {
        const fresh = await window.bookReader.openWithStatus()
        if (mounted.current) setStatus(fresh)
      } catch {
        // Keep the last known status.
      }
    } finally {
      clearTimeout(timer)
      if (mounted.current) {
        setBusy(false)
        setSpinner(false)
      }
    }
  }

  return (
    <section data-setting="windows" aria-labelledby="settings-windows" className="flex flex-col gap-2">
      <h3 id="settings-windows" className="m-0 mb-1 text-base font-extrabold text-text">
        Windows
      </h3>
      {view === null ? (
        <div data-part="text" aria-hidden="true" className="h-6 w-2/3 animate-pulse rounded-md bg-accent-soft motion-reduce:animate-none" />
      ) : (
        <>
          <p data-part="text" className="m-0 text-base text-text">{view.text}</p>
          {view.button !== null && (
            <div data-part="action">
              <Button
                variant="secondary"
                size="md"
                disabled={busy}
                aria-busy={spinner}
                onClick={() => {
                  if (view.button !== null) void change(view.button.action)
                }}
              >
                {spinner && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
                {view.button.label}
              </Button>
            </div>
          )}
        </>
      )}
      <p data-part="hint" className="m-0 text-xs text-muted">{DEFAULT_APP_HINT}</p>
    </section>
  )
}
