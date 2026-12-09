# Code review: F-017 Export highlights

## Round 2 — 2026-11-26
Verdict: APPROVED (0 blocking, 0 non-blocking)

### Checks
Results from the run after the builder's last change (not re-run here; the diff raised no doubt).

| Check | Result |
|---|---|
| build / typecheck / lint / unit / e2e (export + panel specs) / check-ac F-017 / check-pins | pass (reported by the workflow's check run after `aa52b23`) |
| Builder commits touch no test file | yes: `aa52b23` changes only `src/main/ipc/export-ipc.ts`; the test change is the tester's `9bc2ab6` |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | unchanged since round 1 | |
| AC-2 | yes | unchanged since round 1 | |
| AC-3 | yes | unchanged since round 1 | |
| AC-4 | yes | `F017_AC4_argumentChecks` (unit), `F017_AC4_badArgsAndLog` (e2e, now asserts the count `1` on the line with the file name) | Log line: `[export] saved 1 highlight as "<file name>"` |

### Findings
None. Notes on the fix:
- `countFromMarkdown` (`src/main/ipc/export-ipc.ts:30-33`) reads only the third line and captures
  digits only (`\d{1,9}`), so nothing from the Markdown but a number can reach the log (D10 kept).
  The renderer always writes that line (`highlights-markdown.ts:62`) and the title line is the
  book's file name, which can't hold a line break, so the count is found for every real export;
  a missing line falls back to `saved highlights as ...`, never a crash.
- The tightened e2e assertion fails on the round-1 code (its line held no number) and passes now.

### Fixed since the previous round
- 1. `main.log` doesn't hold the highlight count (blocking): fixed.
- 2.-4. (non-blocking): open, go to the backlog by default (2 needs a learner decision on the spec).

## Round 1 — 2026-11-26
Verdict: CHANGES REQUESTED (1 blocking, 3 non-blocking)

### Checks
Results from the run after the builder's last change (not re-run here; nothing in the diff raised a doubt that needed a re-run).

| Check | Result |
|---|---|
| build | pass |
| typecheck | pass |
| lint | pass |
| unit (`npm test`) | pass (121 files, 952 tests) |
| e2e `highlights-export.spec.ts` + `highlights-panel.spec.ts` | pass (29 tests) |
| check-ac F-017 | pass (all 4 ACs have a test) |
| check-pins | pass |
| Builder commits touch no test file | yes: `ec48e07` and `1fe50a9` change only `src/` and the spec's status line |

### AC coverage
| AC | Implemented | Test(s) | Notes |
|---|---|---|---|
| AC-1 | yes | `F017_AC1_markdownGolden` (unit), `F017_AC1_exportFile` (e2e) | Golden string, Documents default, second export in the first's folder, toast, `## Page 13` for DeepWork |
| AC-2 | yes | `F017_AC2_escapingAndNotes` (unit) | Escape set matches the spec's list; `1\.` rule; multi-line and empty-line notes; Hebrew unchanged. See non-blocking 1 for a gap in the spec's own rule |
| AC-3 | yes | `F017_AC3_fileNameRule`, `F017_AC3_atomicWrite`, `F017_AC3_failureReasons` (unit), `F017_AC3_disabledCancelFailure` (e2e) | tmp + rename with retries; tmp removed on failure; disabled + tooltip for empty and `changed` |
| AC-4 | partly | `F017_AC4_argumentChecks` (unit), `F017_AC4_badArgsAndLog` (e2e) | Argument checks, no dialog, one log line per refusal, no text/note/folder in the log: all fine. **The count is not logged** (finding 1) |

### Findings
1. **`main.log` doesn't hold the highlight count** (blocking)
   - Where: `src/main/ipc/export-ipc.ts:73` (`deps.log.info(\`[export] saved "${savedName}"\`)`); test `e2e/highlights-export.spec.ts:252` checks only the file name.
   - Problem: AC-4 says "after an export ... `main.log` holds the count and the file name". The plan (step 4) dropped the count because main isn't told it, but this was not raised as a spec problem for the learner; the code and the spec disagree, and the e2e test asserts a weaker version of the AC.
   - Suggested fix: log the count with the file name, e.g. main reads it from the Markdown's summary line (`<n> highlight(s), exported from Book Reader on ...`, the third line, which the renderer always writes) and logs `[export] saved <n> highlights to "<file name>"`; or the renderer logs the count through its app log next to main's line. Never log anything else from the Markdown.
   - Failing test first: **yes**. The tester tightens `F017_AC4_badArgsAndLog` (and the unit `F017_AC4_argumentChecks` valid-call case if useful) to assert the log line holds the count `1` and the file name.

2. **Indented note lines can still become markup** (non-blocking; spec gap)
   - Where: `src/renderer/src/lib/highlights-markdown.ts:15-16` (`/^[#+=-]/`, `/^(\d+)([.)])/`).
   - Problem: CommonMark lets an ATX heading, a list item and a setext underline start after up to three spaces and interrupt a paragraph, so a note line such as `  # idea`, `  - point` or `  ---` leaves the note (heading, list, or turns the note into a heading). The code follows the spec's rule ("line-start"), so this is a gap in the spec, not a builder error.
   - Suggested fix: for the learner to decide: apply the line-start rules after leading spaces (`^( *)`), or trim leading spaces of each note line.

3. **Failure toast names the proposed file, not the chosen one** (non-blocking)
   - Where: `src/renderer/src/features/highlights/export.ts:95`.
   - Problem: if the reader renames the file in the dialog and the write fails, the toast names the default name. Main could return the chosen base name with the reason.

4. **A note ending with a line break leaves a stray `\`** (non-blocking)
   - Where: `src/renderer/src/lib/highlights-markdown.ts:43-48`.
   - Problem: a note `"text\n"` gives `text\` followed by a blank line; a backslash at the end of a paragraph shows as a literal `\`. Dropping trailing empty note lines would avoid it.

### Fixed since the previous round
- First round.
