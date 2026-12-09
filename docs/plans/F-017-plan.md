# Plan: F-017 Export highlights

Date: 2026-11-26 (planner, Team B; tier simple) · Spec: `docs/features/F-017-export-highlights.md` (ready) · Release: `docs/releases/v0.4.md` (slot 2, after F-016)

## Spec problems
None blocks the build. The plan settles these itself; the learner acts only if they disagree:
1. **"Rejects with a reason code."** A rejected `ipcMain.handle` prints a console "handler error" in main (F-007 avoided this with `reply()`). Main answers with a value `{ ok: true, value } | { ok: false, reason }`; the preload turns `ok: false` into a rejection of an `Error` whose `name` is the reason code. The renderer and the AC-4 test see the spec's behaviour (a rejection); main's console stays clean.
2. **Reason codes from Windows errors.** `ENOENT`, `ENOTDIR`, `EACCES`, `EISDIR` -> `folder-not-writable`; `EBUSY`/`EPERM` that survive the rename retries -> `file-locked`; `ENOSPC` -> `disk-full`; anything else -> `other`. (`EPERM` on a read-only target also reads as "file-locked"; acceptable.)
3. **"The renderer test clock sets `exportedOn`."** No renderer clock exists. The e2e test fixes the page's date with Playwright's `page.clock.setFixedTime` (Playwright 1.65; timers keep running) and the export reads `new Date()`. No new hook. The test uses a midday local time so the local date is the same in any time zone.
4. **No book-open check in main.** AC-4 says "given a book open", but main has no notion of the open book and the call only validates its two arguments. Nothing to add; the sender check (`fromPage`) is the access rule.
5. **Line-start escape reading.** "Line start" means the start of an escaped string (a text, a note line, a label, the title); the `> ` and `*Color* — ` prefixes are added after escaping. `1\.` rule: `^(\d+)([.)])` becomes `$1\$2`.

Backlog: no item is tagged `→ F-017`. Nothing to handle or defer; no backlog edit.

## 1. Summary
After F-017 the highlights panel header has an "Export" icon button. It builds a Markdown file for the open book from the store (F-010 order, F-004 labels, F-016 colors and notes), asks main to show a Save dialog (default `<Documents or last folder>\<book> - highlights.md`), and main writes the file atomically (tmp then rename). A toast says how many highlights were saved or why the save failed. Everything is escaped so highlight text stays plain text; the book's text never reaches the logs. Nothing is stored in `%APPDATA%`.

## 2. Files
Create:
- `src/renderer/src/lib/highlights-markdown.ts` (+ `.test.ts`): `escapeMarkdown`, `highlightsToMarkdown`, `exportFileName`.
- `src/renderer/src/features/highlights/export.ts`: `exportHighlightsFlow` (gathers labels and geometries, builds, calls the API, shows toasts, ignores a second click while one export runs).
- `src/renderer/src/lib/export-messages.ts` (no test of its own; the e2e checks the sentences): `exportSavedMessage`, `exportFailedMessage`, `EXPORT_DISABLED_TOOLTIP`.
- `src/main/export/write-export-file.ts` (+ `.test.ts`): atomic write with an injected `StorageFs`, error-to-reason mapping.
- `src/main/ipc/export-ipc.ts` (+ `.test.ts`): argument checks, dialog, `lastFolder`, reply value, log lines.
- `e2e/highlights-export.spec.ts`; `e2e/helpers/export.ts` (open the panel, click Export, answer the dialog through the hook, read the file).

Change:
- `src/shared/ipc.ts`: channel `highlightsExport: 'highlights:export'`; types `ExportReason`, `ExportResult`, `ExportReply`; `exportHighlights` in `BookReaderApi`.
- `src/shared/e2e.ts`: `MainTestHook` gains `setNextSavePath` and `lastSaveDialog`.
- `src/preload/index.ts`: `exportHighlights(fileName, markdown)` (invoke, then reject on `ok: false`).
- `src/main/index.ts`: `registerExportIpc(win, { log, showSaveDialog, documentsPath })` in the window's cleanups; the two test hooks inside the `testMode` block (`nextSavePath`, `lastDialog` variables next to `folderDialogResult`).
- `src/renderer/src/features/highlights-panel/highlights-panel.tsx`: the Export IconButton left of Close (Download icon), disabled with the tooltip when `status !== 'ok'` or no highlights.
- `docs/click-through.md`: F-017 items (button look and placement in three themes, dialog opens in Documents, opened file reads well in a Markdown viewer).

## 3. Interfaces
```ts
// src/shared/ipc.ts
export type ExportReason = 'folder-not-writable' | 'file-locked' | 'disk-full' | 'other'
export type ExportResult = { saved: false } | { saved: true; fileName: string }
export type ExportReply = { ok: true; value: ExportResult } | { ok: false; reason: ExportReason }
// BookReaderApi
exportHighlights(fileName: string, markdown: string): Promise<ExportResult> // rejects: Error with name = ExportReason

// src/shared/e2e.ts (MainTestHook)
setNextSavePath(path: string | null): void      // answers the next save dialog; null = cancelled
lastSaveDialog(): { defaultPath: string } | null

// src/renderer/src/lib/highlights-markdown.ts
export function escapeMarkdown(text: string): string
export function highlightsToMarkdown(input: {
  title: string
  highlights: readonly Highlight[]          // valid items only
  labels: readonly string[] | null
  geometries: ReadonlyMap<number, PageGeometry>
  exportedOn: string                        // 'YYYY-MM-DD'
}): string
export function exportFileName(bookFileName: string): string   // `<name without .pdf> - highlights.md`, [<>:"/\\|?*\u0000-\u001f] -> '_', max 200 chars (.md kept)
export function localDateString(now: Date): string              // YYYY-MM-DD, local

// src/main/export/write-export-file.ts
export const MAX_FILE_NAME = 255
export class ExportWriteError extends Error { constructor(readonly reason: ExportReason) }
export function reasonOf(error: unknown): ExportReason
export function writeExportFile(path: string, text: string, fs?: StorageFs, sleep?: (ms: number) => Promise<void>): Promise<void>
//   writes `<path>.tmp` (writeFileDurable), rename retried with RENAME_RETRY_DELAYS_MS (EPERM/EBUSY), unlink the tmp on any failure, throws ExportWriteError. Never creates folders.

// src/main/ipc/export-ipc.ts
export const MAX_MARKDOWN_CHARS = 50_000_000
export function checkExportArgs(fileName: unknown, markdown: unknown): { ok: true } | { ok: false; field: 'fileName' | 'markdown'; reason: string }
//   fileName: non-empty string, no / or \, ends with .md; markdown: string, length <= MAX_MARKDOWN_CHARS
export function registerExportIpc(win: BrowserWindow, deps: ExportIpcDeps): () => void
```
Markdown layout follows the spec's example exactly: `# <title>`, blank, `<n> highlight(s), exported from Book Reader on <date>.`, then per page `## <rowLabel escaped>` and per highlight `> <escaped text>` (or `> *Area highlight*`), blank, `*<Color>*` plus ` — <note lines joined with "\\\n">` when a note exists, blank; a trailing single `\n`. Notes: each line escaped, empty line becomes a lone `\`, last line has no trailing `\`. Written as UTF-8 without BOM, `\n` only.

## 4. Steps
Each step leaves the project compiling.
1. **Pure Markdown** (`highlights-markdown.ts`): `escapeMarkdown`, `localDateString`, `exportFileName`, `highlightsToMarkdown` using `sortHighlights`, `rowLabel`, `displayColor`, `colorLabel`, `displayNote`. Check: unit tests. AC-1, AC-2, AC-3 (file name).
2. **Atomic write** (`write-export-file.ts`) with injected fs. Check: unit tests. AC-3.
3. **Contracts**: `ipc.ts` channel and types, `e2e.ts` hook types, preload `exportHighlights`. Check: typecheck. AC-4.
4. **Main IPC** (`export-ipc.ts`): sender check, `checkExportArgs` (rejection = one `warn` line `[export] refused: <field> (<reason>)`, no dialog), `showSaveDialog(win, { defaultPath: join(lastFolder ?? documents, fileName), filters })`, cancel -> `{ saved: false }` with no write, write, remember `dirname(path)` in memory only, log `[export] saved: <n?> ...`: the count is not known to main, so the log holds the file name only (`[export] saved "<file name>"`); a failure logs the reason code only. Never the markdown, the note, or any folder path. Check: unit tests with a fake dialog and fs. AC-3, AC-4.
5. **Wire main** (`index.ts`): register, `showSaveDialog` honouring `nextSavePath` in test mode (record `{ defaultPath }` first; `null` -> `{ canceled: true }`), the two hooks. Check: typecheck, lint.
6. **Flow + messages** (`export.ts`, `export-messages.ts`): requires `status === 'ok'` and at least one highlight; awaits `doc.getPageGeometry` for pages whose geometry is not yet known (`knownGeometry` first) and `loadPageLabels`; builds with `localDateString(new Date())`; success toast (`timeoutMs: 10_000`, tone success) / failure toast (danger, stays); cancel shows nothing. Check: typecheck.
7. **Button** in the panel header, disabled state and tooltip, busy state while the dialog is open. Check: e2e.
8. **e2e + click-through notes.** Check: the feature's spec, `highlights-panel.spec.ts`, then `typecheck`, `lint`, `test`, `check-ac -- F-017`.

## 5. Tests
Unit (Vitest):
| Test | File | Asserts |
|---|---|---|
| `F017_AC1_markdownGolden` | `src/renderer/src/lib/highlights-markdown.test.ts` | Golden string for 3 highlights (Sunny text + two-line note, Mint area, Sky text) with labels `xii`/`1`/`9`; headings without labels read `## Page 13`; "1 highlight" singular; F-010 order; ends with one `\n`; no BOM, no `\r`; a split highlight gives two quotes |
| `F017_AC2_escapingAndNotes` | same | Table: text starting `# `, `> `, `- `, `1. `, `|`, `+`, `=`; containing `*`, `_`, `` ` ``, `[x](y)`, `<script>`, `&`, `~`, `\`; `1\.` not `\1.`; label and title with markup are escaped in `##`/`#`; three-line note with an empty middle line stays in one note (`line\`, `\`, `line`); Hebrew text from `fixture-spec.mjs` (rtl) unchanged |
| `F017_AC3_fileNameRule` | same | Invalid characters -> `_`; `.pdf` removed; at most 200 chars; always ends `.md` |
| `F017_AC3_atomicWrite` | `src/main/export/write-export-file.test.ts` | Failing write and failing rename leave no `.tmp` and keep an existing file's old content; success replaces it with the full content; EPERM retried then succeeds; folder missing is not created |
| `F017_AC3_failureReasons` | same | `reasonOf` for ENOENT, EACCES, EBUSY (after retries), ENOSPC, unknown |
| `F017_AC4_argumentChecks` | `src/main/ipc/export-ipc.test.ts` | Non-string/empty file name, `a/b.md`, `a\b.md`, `a.txt`, non-string markdown, 50,000,001 chars: refused, dialog stub never called, one log line with field and reason, no markdown in it; a valid call reaches the dialog; a foreign sender is refused |

e2e (`e2e/highlights-export.spec.ts`, the feature's own spec; run with `highlights-panel.spec.ts`):
| Test | Fixture | Asserts |
|---|---|---|
| `F017_AC1_exportFile` | Effective Java (2017, Addison-Wesley).pdf, then DeepWork.pdf | Highlights written before launch with `writeHighlightsFile`; date fixed with `page.clock.setFixedTime`; click Export; `lastSaveDialog().defaultPath` is `<Documents>\Effective Java (2017, Addison-Wesley) - highlights.md`; file equals the expected text byte for byte; toast text; second export's default folder is the first's folder; DeepWork headings read `## Page 13` |
| `F017_AC3_disabledCancelFailure` | DeepWork.pdf, copy of java precisely.pdf | No highlights: button disabled with "No highlights to export"; `changed` book: disabled; cancel (`setNextSavePath(null)`): no file, no toast; path in a missing folder: failure toast with the exact sentence, no file and no `.tmp` left |
| `F017_AC4_badArgsAndLog` | DeepWork.pdf | Bad arguments through the preload (`window.bookReader.exportHighlights`) reject, `lastSaveDialog()` unchanged; a highlight `zebra-quartz-7` with a note exported; `main.log` holds the file name and neither `zebra-quartz-7`, the note, nor the chosen folder path |

Total: 9 tests (6 unit, 3 e2e). Both reading directions: the export is direction-independent (spec edge case), so no direction loop; no visual theme test (the click-through covers the button's look).

## 6. Dependencies
None. (Playwright's `page.clock` ships with the pinned 1.65.)

## 7. Risks and unknowns
- **Very large export (spec edge case):** 40 million characters through one IPC call, plus building it in one pass. Measured in the spike below; if it is too slow or memory-heavy the cap or approach needs a learner decision.
- **Geometries for the sort:** pages not yet read need `getPageGeometry`; with 5,000 highlights on many pages this reads many pages. The flow reads them a few at a time (same limit as `use-panel-rows.ts`, `MAX_REQUESTS`) and the button stays busy meanwhile.
- **Save dialog in e2e:** the real dialog is never shown; `showSaveDialog` is the only place that looks at `nextSavePath`, and it exists only when `testMode` is true (the normal app has no such branch reachable: the hook variables are set only inside the `testMode` block).
- **`.tmp` next to a user file:** `<path>.tmp` could overwrite a user's own `x.md.tmp`; accepted (same rule as F-000).
- **Escaping vs readability:** the spec fixes the character list; the golden test pins it so a change is visible.
