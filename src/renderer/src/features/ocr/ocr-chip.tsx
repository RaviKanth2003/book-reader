// The OCR status chip (F-019): "Reading scanned pages · 12 of 240" at the bottom-left of the
// reading area while the queue reads pages. Only once the engine has started (so a failed start
// never shows it), and only when there is something to read. At 640 px only the icon and "12/240".
// Not a live region: reading pages announces nothing.
import { ScanText } from 'lucide-react'
import { useOcrStatus } from './index'

const TOOLTIP =
  'Book Reader is reading the text on scanned pages so you can search and highlight it. You can turn this off in Settings.'

const failedNote = (failed: number): string =>
  failed === 1 ? " 1 page couldn't be read." : ` ${failed} pages couldn't be read.`

export function OcrChip(): React.JSX.Element | null {
  const running = useOcrStatus((status) => status.running)
  const done = useOcrStatus((status) => status.done)
  const total = useOcrStatus((status) => status.total)
  const failed = useOcrStatus((status) => status.failed)
  const off = useOcrStatus((status) => status.off)
  const engineStarted = useOcrStatus((status) => status.engineStarted)
  if (!running || off || !engineStarted || total === 0) return null
  const tooltip = failed > 0 ? TOOLTIP + failedNote(failed) : TOOLTIP
  return (
    <div data-ocr-chip="" className="pointer-events-none absolute bottom-0 left-4 z-10 flex h-12 items-center">
      <div
        data-testid="ocr-chip"
        data-ui="float"
        title={tooltip}
        className="pointer-events-auto flex items-center gap-1.5 rounded-pill bg-surface-raised px-3 py-1 text-xs text-muted tabular-nums shadow-page"
      >
        {/* A gentle opacity pulse; still under reduced motion. */}
        <ScanText aria-hidden="true" className="size-3.5 shrink-0 motion-safe:animate-pulse" />
        <span className="max-[640px]:hidden">
          Reading scanned pages · {done} of {total}
        </span>
        <span className="hidden max-[640px]:inline">
          {done}/{total}
        </span>
      </div>
    </div>
  )
}
