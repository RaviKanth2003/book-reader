# Stability triage (2026-11-27): what is needed for a stable v0.4
Question (learner): "The current features are good. Is the backlog necessary fixes? It's OK if I have a stable product."
Read: `ROADMAP.md` (Releases), `docs/releases/v0.4.md` (exit criteria, gate), `docs/releases/v0.5.md` (head), F-020 spec, every open line of `docs/backlog.md`, `gap-report-v0.4.md`, `advice-2026-11-27-v0.3.md`, `code-review-batch-7.md`, `code-review-batch-8.md`, `process-bottlenecks-2026-11-27.md`, the open lines of `docs/click-through.md`, `git log`. Nothing was run, built or edited.

## Short answer
**No, the backlog is almost all optional.** Of about 77 open lines, **2 are needed** for a stable product, 4 are test-steadiness work (already in the e2e chore), and the other 71 are polish or new features that can be parked. No open item loses data, crashes the app or breaks security.
What stands between today and "stable" is **proof**, not fixes: `main` has had no complete full e2e run since batch-7 merged, and the packaged exe has never been through the gate.

## 1. Must do for a stable product (2)
| # | Item | Why (evidence) |
|---|---|---|
| M1 | **Link-question freeze fix** (watchdog ~3 s, compare the dialog URL as a path, quiet-window guard) | The only known freeze. If the question view can't answer, every key is dropped and a transparent view covers the window until it is closed (`gap-report-v0.4.md` finding 2; `link-question.ts:93`, `:189`). Most likely in the packaged exe, which no automated test covers with a web link. |
| M2 | **OCR default Off** (the setting stays) | F-019 is on `main` and ships in the v0.4 exe. Today it uses a CPU core (~3 s a page, about 15 min for a 300-page scan) and then search says the book "can't be searched yet" (`advice-2026-11-27-v0.3.md` ADV-18). It reads as broken. Off makes the half-built feature inert. |

Checked and found clean (no action): highlights and notes survive a kill (criterion 10 test); a cross-page pair is never half saved (`highlights.ts` restore/update, gap report cross-feature check); the v0.3 IPC blockers stay fixed; the security baseline holds with the second webContents (gap report, "Security baseline after F-028"); export, library and open have no open bug line in the backlog.

## 2. Should do before calling it stable: the gate itself
These are checks, not code. Without them "stable" is a guess: the last two times a full run came after several merges it found 8 failures (D20) and 22 broken tests (F-027) (`process-bottlenecks` section 4).
1. **One complete full e2e run on `main`** after batch-9 and the e2e chore are merged, on a quiet machine (one run at a time, no team testing). It covers batch-7, batch-8, batch-9 and the chore at once. Target: 0 failures that reproduce alone.
2. **`check-ac` still passes after the e2e chore removed tests.** "Low-value" must not mean an AC lost its only test.
3. **Slow run** (`BOOK_READER_FULL=1`). The 200% memory test is a known, accepted failure (v0.2, v0.3, E6); anything else red is a blocker.
4. **`npm run package` + the `@package` tests** (E3, E4), then the advisor's packaged checks from `v0.4.md`: a cover of `javabook.pdf` within 3 s, Open with, one instance, and **a web link clicked in `release\win-unpacked\Book Reader.exe`** (Open and Cancel both work). This last one is the real proof of M1.
5. **Advisor click-through of the v0.3 and v0.4 lines** in `docs/click-through.md` (21 lines still open; v0.1b and v0.2 passed today). Only failures of the kind in section 1 get fixed before the release; looks go to the parked list.
6. Paperwork: `v0.4.md` `status: draft` → done with boxes ticked, ROADMAP line, agent-log entry, `npm run build` in main.

Not needed for the gate: another gap-analyst run (v0.4's ran today and its findings 1, 3 and 5 are already applied in 7c63d4a; 2, 6 and 7 are in batch-9; 4 belongs to F-020).

## 3. Nice to have: park (71 lines)
**F-020 verdict: park it. It is not needed for a stable product.** It is a new feature (size M, tier hard) that changes the highlighter's tool rule, the text layer and search, which are the three most used and most tested parts of the app. Building it now trades stability for a feature. With F-020 parked:
- **OCR default = Off, and it stays Off** until F-020 ships (F-020's spec already says the default returns to `'auto'` then, and a saved Off is kept). Scanned pages keep working as in v0.2: area highlights, and the honest "scanned pages weren't searched" note.
- Optional, tiny: one line under the setting saying that turning it on gives nothing visible yet. Not required.
- v0.5 stays open on the roadmap with F-019 done and F-020 `ready`; nothing is lost by waiting.

| Group | Lines | Reason to park |
|---|---|---|
| New feature ideas (backlog "Features" plus the spec "Out" lines: bookmarks, fullscreen, per-book zoom, library sort, panel filters, export formats, installer, ...) | 51 | New scope. None fixes a fault. F-015 page-flip animation (roadmap "Later") is the same. |
| Memory and rendering known limits (200% zoom memory, 400% zoom ~2.5 GB / tiled rendering, canvas pool, memory margin, working-set measurement, OffscreenCanvas worker, covers of thousands of books) | 7 | Measured and accepted by the learner as known limits (v0.2, v0.3, E6). Normal reading stays under 1 GB. Write them in the release notes; don't fix them now. |
| Look and wording (ADV-14 Export button look, success-toast stacking and the area pill over text, Missing-card message, export uses the book title, covers dropped on rescan, stale stretched page for a moment above fit) | 6 | Cosmetic or wording. No data at risk; each has a workaround or lasts under a second. |
| ADV-13 "Show in folder" | 1 | A new button plus a new main-process call (`shell.showItemInFolder`). New surface, not a fix. |
| Code tidying and test-only extras (shared dialog component, `default_app.asar` in the package, duplicate length check, restore log wording, test rename, OCR worker-gate test, ui-design skill wording) | 7 | No behaviour change for the reader. The OCR gate test matters less once OCR is Off by default. |

Also parked, not in the backlog: a damaged Recent state file shows a toast while only browsing the Library (`gap-report-v0.4.md`, "Also noticed"). Annoying, loses nothing.
If one parked idea is ever picked up first for trust reasons, make it **"Relocate book..."** or **backup of `%APPDATA%\BookReader`**: they are the only two that protect the reader's highlights against a moved file or a dead disk. Until then the release notes can say "copy that folder to back up".

Test steadiness (4 lines: flaky `F001_AC4` drop toast, `F008_AC1` disposed frame, `F010_AC4` shimmer timing, Tesseract console noise): not product faults, all "passed alone". They belong to the e2e chore, and only because a gate you can't trust is not a gate. OCR Off by default removes most of the Tesseract noise by itself.

## 4. Batch-9, item by item
| Item | Verdict |
|---|---|
| Link-question freeze fix | **Must (M1)** |
| OCR default Off | **Must (M2)** |
| Tesseract console-message noise | Keep only if still seen after M2; it helps the gate run stay green |
| Missing-card message | Could be dropped (wording) |
| Export uses book title | Could be dropped (consistency; changes F-017's spec) |
| ADV-14 Export button look | Could be dropped (look) |
| Toast stacking | Could be dropped (look) |
| ADV-13 Show in folder | **Drop first**: a new feature with a security-sensitive call |
| OCR worker-gate test | Could be dropped (test-only, feature now Off) |
| Small review leftovers | Could be dropped (log wording, names) |

Practical rule, since the batch is already running: don't stop it to cut items. But if review or verify asks for a fix round on anything other than M1 and M2, **cut that item out of the batch instead of fixing it**, and merge the rest. Batches 5 to 8 all needed a fix round (`process-bottlenecks` B7, B8); the eight optional items are where that cost would come from.

## 5. Recommended path to "stable v0.4 shipped"
1. **Freeze scope now.** No new backlog items into any lane, F-020 not started, the advisor's new look findings go to the parked list without a batch.
2. **Finish batch-9** with the cut rule above; M1 and M2 must land with their failing-first tests. Merge, `npm run build` in main.
3. **Finish and merge the e2e chore**; run `check-ac` to prove no AC lost its test.
4. **Gate run on `main`, quiet machine** (warn the learner first: the packaged tests show windows): full e2e, slow run, `npm run package` + `@package`.
5. **Advisor at the gate**: packaged checks (incl. the web link) and the v0.3 + v0.4 click-through lines.
6. **Fix only what fits section 1** (data loss, freeze, crash, security, a core flow broken). One small fix batch at most, then re-run only the failed specs plus one last full run.
7. **Close v0.4**: release doc and ROADMAP to done, known limits listed (200% and 400% zoom memory, OCR off until a later version, unsigned exe), agent-log entry. Mark the rest of the backlog "parked after v0.4".

**Rough effort:** if the first full run is green, about 2 to 3 hours of agent time (batch-9 remainder ~30 to 45 min, chore merge ~20 min, gate runs ~30 min, advisor ~20 to 30 min, paperwork ~15 min) and about 15 minutes of learner time (accept the cut rule, approve the close). Plan for one fix round after the first full run (+1 to 2 hours): it is the first complete run since three batches merged. Compare: F-020 alone would add a hard feature, a spec re-check, a second gate and likely a day.

## Decisions for the learner
| # | Decision | Recommendation |
|---|---|---|
| 1 | Park F-020 and everything in section 3 until after v0.4 ships? | Yes |
| 2 | OCR stays Off by default until F-020 exists? | Yes (already decided; this confirms it has no end date) |
| 3 | Batch-9 cut rule: items other than M1/M2 are cut, not fixed, if they need a fix round? | Yes |
| 4 | At the gate, only section-1 faults block; looks are parked? | Yes |
