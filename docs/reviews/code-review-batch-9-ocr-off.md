# Code review: batch-9 OCR defaults to Off (chore) + engine-gate wiring test

## Round 1 — 2026-11-28
Verdict: APPROVED (0 blocking, 3 non-blocking)

Scope: `git diff main..HEAD` on `chore/backlog-batch-9-wip` (a8beb5b, 11655d2, 2b84daa, da621e6,
37abd1d; main merged at 246df13). Requirement = the learner's decision (2026-11-27): OCR (F-019)
defaults to Off with no end date; the setting stays in Settings.

### Checks
| Check | Result |
|---|---|
| typecheck / lint | pass (run by the builder after 37abd1d; not re-run, per brief) |
| unit | pass, 1097 (builder's run) |
| e2e | ocr, settings, saved-files specs: 18 passed (builder's run). `packaged.spec.ts` changed but runs only at the release gate |
| failing test first | a8beb5b fails on `ocrSettingOf({})` = 'auto' and the saved-ipc default view; 11655d2 fails on `createEngineLifecycle is not a function`. Both made to pass later |

### Requirement coverage
| Requirement | Implemented | Test(s) | Notes |
|---|---|---|---|
| Fresh install → Off | `src/main/saved/app-files.ts:59` default `'off'`; renderer fallback `settings-store.ts:36` | `saved-ipc.test.ts:107,112,124,133`; `F023_AC3_twoQuickPatchesSurviveRestart`, first-launch view in `saved-files.spec.ts:48`; `F019_AC2_ocrIsOffUntilChosen` | |
| Saved file without the key → Off | `saved-fields.ts:39-43` (missing key gets the field default) | `saved-ipc.test.ts:107` (stored file has `testA`, no `ocr`) | |
| Saved `'auto'` stays `'auto'` | `isValid` unchanged (`app-files.ts:60`); no migration, no schemaVersion bump | `F019_AC2_ocrIsOffUntilChosen` (renderer); every OCR e2e seeds `ocr: 'auto'` in a file and recognition runs | Correct per CLAUDE.md: a changed default, not a changed meaning or type |
| OCR e2e turn it on themselves | `e2e/ocr.spec.ts:71-76` seeds `{ schemaVersion: 1, ocr: 'auto' }` only when no settings file exists, so restarts keep the test's own choice; `packaged.spec.ts:178` seeds it too | ocr.spec (all) | Seed folders are cleaned up in `afterEach` (`folders`) |
| F-019 spec says default Off | `docs/features/F-019-ocr.md:55,145` | | |
| IPC validation | `src/shared/ipc.ts` change is a comment only; main still rejects anything but `'auto' \| 'off'` (`app-files.ts:60`, `saved-fields.ts:84`) | existing F-022/F-023 tests | An invalid stored value now falls back to `'off'` (safer) |
| Engine-gate wiring tested | `createEngineLifecycle` (`ocr-queue.ts:117-130`); `features/ocr/index.ts:124,132,163` use it for every stop and worker start | `F019_AC2_stopThroughLifecycleHoldsTheNextWorker` | Removing `gate.track` in the lifecycle now fails a test |

### Tests changed: weakened?
- `saved-ipc.test.ts` (4 lines) and `saved-files.spec.ts` (3 lines): only `ocr: 'auto'` → `'off'` in the default view; each follows from the new default. Not weakened.
- `engine.test.ts`: renamed only (F019_AC2 ids added), bodies unchanged.
- `ocr.spec.ts`: the launch helper seeds `'auto'`; assertions unchanged. See finding 2 for the one setup change.

### Findings
1. **Existing installs keep OCR on: defaults were written to disk** (non-blocking, for the learner)
   - Where: `src/main/saved/saved-file.ts:82` (every save writes `{ ...unknown, ...data }`, defaults merged in)
   - Problem: before this change, any settings save (theme, zoom, direction, color, library folder) wrote `ocr: 'auto'` into `settings.json`, even if the reader never touched the OCR control. Such a file can't be told apart from a real choice, so, as required ("a saved 'auto' stays 'auto'"), it stays on. The learner's own install very likely has it and will keep reading scanned pages after the merge.
   - Suggested fix: no code change (a migration would break the requirement). Tell the learner to set Settings → "Read text on scanned pages" → Off once.
2. **AC-2 e2e no longer switches Automatically → Off before the book opens** (non-blocking)
   - Where: `e2e/ocr.spec.ts:181` (`launch(userDataDir, false)`), step at 185-193
   - Problem: the first `chooseSetting(..., 'Off')` now clicks an already-checked radio, so the "Off set in Settings before a book opens" transition isn't exercised; the step now proves "fresh install, nothing read" instead (useful for the new default). Mid-run Off, Automatically, and the saved `'off'` after restart (line 218) are still asserted.
   - Suggested fix: backlog: keep this step as is and add the seeded-'auto' variant (choose Off before opening) if that transition is wanted covered.
3. **Click-through text still expects the chip by default** (non-blocking)
   - Where: `docs/click-through.md:99`
   - Problem: it says opening `scanned.pdf` shows the "Reading text" chip; with Off as the default it won't.
   - Suggested fix: start that step with Settings → Automatically.

### Fixed since the previous round
- First round.
