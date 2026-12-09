# Spec review: F-007 Highlight data (with `docs/releases/v0.2.md`)

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 2 nice)

Checked `git diff 3edea78..29af2e8` for F-007 and the release doc. The `patch` option and
`keepAside` are concrete (the `<key>.json.tmp` name in AC-6 matches `storage.ts`' `${target}.tmp`;
`StorageReadOnlyError` exists). The release doc's Input-map, `modalOpen`, Escape and Undo text is
consistent with the F-004, F-006 and F-022 rows.

### Findings
1. **Node and in-app fingerprints** (nice)
   - `writeHighlightsFile` computes the identity in Node. Same pdfjs-dist 6.5.438 and the shared
     options (`src/shared/pdfjs-options.mjs`), and the fingerprint comes from the file bytes, so
     they should match. No spec change; the plan should keep one check: F-007 AC-1 or AC-3's
     reopen (status `ok` for a helper-written file) fails loudly if they differ.
2. **Rects in absolute user space** (nice; resolves the round-1 rotation finding)
   - Accepted as worded. The plan must make `getPageGeometry` use the same `page.view` and
     `userUnit` handling as `getPageSizes` (`pdf-api.ts` passes `page.userUnit`), so size and
     origin agree.

### Fixed since the previous round
- 1 failed save can't reject: fixed (`rejectOnSaveFailure`, AC-6 failed-save case).
- 2 no F-000 keep-aside: fixed (`keepAside`).
- 3 store after first add on `changed`: fixed (store sets `ok`, AC-4).
- 4 `compareIdentity` and path: fixed. 5 changed-toast owner: fixed. 6 test helper: fixed.
- 7 E2: fixed (AC-7). 8 release-doc clarifications: fixed. 9 AC-6 split: fixed (AC-6, AC-7).
- 10 quit flush: fixed (`flushAll`). 11 stray release-doc line: fixed.

## Round 1 — 2026-11-21
Verdict: NEEDS CHANGES (3 blockers, 6 should, 2 nice)

Checked against the built code: `src/main/saved/saved-file.ts` and `saved-fields.ts` (F-023),
`src/main/storage/storage.ts` (F-000), `quit-after-flush.ts` and `index.ts` (F-026), `book-access.ts`
(F-001), `src/renderer/src/pdf/types.ts`; and the specs F-024, F-025, F-004, F-006, F-022.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | principle 3, §8.1, criteria 10 and 13, D4 |
| ACs Given / When / Then, observable | pass | AC-1..6 name files, return values, toast texts. AC-6 bundles four cases (see finding 9) |
| No vague words | pass | numbers and exact messages throughout |
| Error, empty, loading states | **fail** | The `changed` book after its first add has no defined state (finding 3); a failed save is described in a way the built module can't do (finding 1) |
| Edge cases | pass | long list in Edge cases: empty fingerprint, mapped drive, realpath failure, read-only + changed |
| Both reading directions | n/a | "Both reading directions: nothing here depends on the direction" |
| Saved data through F-000 / §8.1 | **fail** | Uses F-023's `createSavedFile` as specified, but two of its behaviours don't match the module (findings 1, 2) |
| Keys / mouse / wheel vs input map | n/a | no input here; release doc's Input map additions reviewed in finding 8 |
| Page numbers are PDF page numbers | pass | `Highlight.page`: "a PDF page number (D16), never a spread or a label" |
| Out of scope listed | pass | Scope "Out" |
| Test plan maps every AC | pass with note | every AC has a type and a fixture; see finding 6 on writing highlight files |
| Dependencies ready or done | pass | F-000, F-001, F-023, F-026 are `done` |
| Open questions empty | pass | "(none)" (the release doc has learner decisions; see "Open questions of the drafter") |

### Findings
1. **A failed save can't reject through `createSavedFile.patch`** (blocker)
   - Where: release doc "Saved at once" and F-007 Data ("A failed save rejects (F-000 has sent
     `save-failed`), so the renderer never shows an unsaved highlight"); AC-1, AC-2.
   - Problem: the built `patch` (`saved-file.ts`) catches a failed save, logs it, **resolves**, and
     keeps the change in memory ("a failed save still keeps the memory change"). So (a) `add`
     can't learn that the save failed and would return a `Highlight` that isn't on disk, and (b) the
     unsaved highlight stays in main's memory and is written by the next patch, which contradicts
     "nothing is drawn" in Edge cases ("`highlights\` can't be written ... the add rejects"). The
     planner would have to change F-023's module or bypass it, and the spec doesn't say which.
   - Suggested change: name the mechanism. Smallest: F-007 adds to `SavedFile` an option or method
     that reports the save result, for example `patch(changes, { rejectOnSaveFailure: true })`
     which restores the previous memory and rejects when `storage.save` throws; F-023's default
     behaviour stays. Add it to Scope ("a small change to F-023's module") and to the unit tests
     of AC-1.

2. **"Renames the old file aside" has no F-000 call to use** (blocker)
   - Where: release doc "Fingerprint changed"; F-007 Data `add(...)`: "first renames the old file
     aside (F-000's per-file queue, the clash rule `-2`, `-3`)"; AC-4.
   - Problem: F-000's `Storage` has only `load` and `save`. Keeping a file aside exists only inside
     `load` for damaged files (`corruptFileName`, `renameWithRetry`, private). Nothing exposes a
     rename with a `.changed-` name, so the builder must invent an F-000 API. After the rename the
     storage's per-name state (`currentVersion`, `readOnly`) and the saved-file's in-memory data
     must also be reset to "no file, new identity", and the spec doesn't say how.
   - Suggested change: add to Scope and Data: "F-007 adds `storage.keepAside(name, label)` to
     F-000 (same retry and `-N` rules as the corrupt case, returns the new file name; the next
     `save(name)` creates a fresh file), and a fresh `createSavedFile` (or `load()`) for that key
     afterwards." Add a unit test row for it (name format `<key>.changed-<YYYYMMDD-HHmmss>.json`,
     `-2` clash).

3. **Store state after the first add on a `changed` book is undefined** (blocker)
   - Where: F-007 Data "Renderer store"; release doc "Layers" and F-008 ("drawn from the store
     only when `status` is `ok`"); F-008 Edge cases ("a new highlight works and starts the fresh
     list"); F-010 AC-4.
   - Problem: after `add` succeeds on a `changed` book, nothing says `status` becomes `ok`,
     `hiddenCount` becomes 0, or what `highlights` holds. If `status` stays `changed`, F-008's layer
     draws nothing and F-010 keeps showing "This file has changed ..." beside a saved highlight.
     F-008 and F-010 would each have to guess.
   - Suggested change: in the store text: "When `add` resolves on a `changed` book, the store sets
     `status: 'ok'`, `hiddenCount: 0`, `highlights: [the new one]`." Add it to AC-4's last clause
     (`getHighlights()` after the add) and make `highlights:add` return type unchanged.

4. **`compareIdentity` and the path** (should)
   - Where: Edge cases "A stored `book.path` whose key differs from the file's name ... treated as
     `changed`"; Data `compareIdentity`; the release doc ("`fingerprint`, `pageCount` and
     `fileSize` together are the §8.1 fingerprint").
   - Problem: the comparison is described as the triple only, but this edge case needs the path
     key too. Also unsaid: whether `book.path` is stored as opened or normalized (AC-1 says "equal
     to the open file's path").
   - Suggested change: one line: "`compareIdentity` compares the three fingerprint fields, and
     `bookKey(stored.path)` must equal the file's key; `book.path` is stored as opened."

5. **Who shows AC-4's toast** (should)
   - Where: AC-4; UI ("appears once per open of a changed book").
   - Problem: storage notices (AC-6) come from main through F-000's sink, but the `changed` message
     is not a storage notice. It could come from main (`app:notice`) or from the renderer on the
     `changed` result. "Once per open" also depends on that choice (F-026's reopen vs F-001's open).
   - Suggested change: "The renderer shows it when the `highlights:load` result is `changed`
     (it has the file name and `hiddenCount`); `1` old highlight uses the singular." (singular form
     is a nice).

6. **Test helper to write a valid highlights file** (should)
   - Where: Test plan intro ("using the exported `bookKey`"); AC-2, AC-5, AC-6; F-010's test plan.
   - Problem: a file the test writes must hold the book's real `fingerprint`, `pageCount`,
     `fileSize`, or the book loads as `changed`. The test hooks listed give `getHighlights()` and
     `highlightsDir()` but no way to read the identity before the first add. Four specs depend on it.
   - Suggested change: add a test-only helper in `e2e/` (for example `writeHighlightsFile(app,
     bookPath, highlights)` that opens the book once through the hook and reads `fingerprint` from
     `getOpenBook()`), and name it in Data and Test plan.

7. **E2 (no highlight text in the logs) is only partly covered** (should)
   - Where: release doc exit table E2 → "F-007 AC-6".
   - Problem: AC-6's log check follows damaged/invalid-item scenarios that never log highlight text
     anyway; the places text could leak are `add`/`remove` log lines and refusals (AC-1, AC-5).
     E2 is the drafter's open question; if accepted, this AC doesn't prove it.
   - Suggested change: in AC-1 or AC-5 add a distinctive text ("zebra-quartz-7") and move the
     `main.log` search there (after add, remove, a refused add).

8. **Release doc: Input map and layout rows** (should)
   - Where: "Input map additions" and "Shared rules".
   - Problem: (a) `Ctrl+Shift+H` isn't in the list of keys that keep their meaning in a text input
     (go-to-page); say it works or does nothing there. (b) F-006's rule says "While a dialog or
     panel is open: page keys ... do nothing" (`modalOpen`), but F-010's panel must leave `→`, the
     wheel and `Ctrl+G` working; the release doc should say F-010's panel does **not** set
     `modalOpen`. (c) The Input map additions go into F-004's table "as updated by F-006 and F-022"
     but F-004's table is replaced by F-006's at its Gate 2; if v0.2 runs while F-006 is `done`, the
     target is F-006's table. Say "the Input map table in `CLAUDE.md`'s sense: wherever it lives
     after F-006 Gate 2". (d) The released rows `Delete`/`Backspace`/`H` don't clash with any F-004,
     F-006, F-022 row (checked): `Ctrl+,` and `Ctrl+O` stay as they are.
   - Suggested change: add the three one-line clarifications.

9. **AC-6 bundles four behaviours** (nice)
   - Where: AC-6 (damaged, newer version, invalid item, logs).
   - Problem: hard to trace; the spec is at 6 ACs so one split is allowed.
   - Suggested change: split into AC-6 (damaged and newer version) and AC-7 (invalid item and logs).

10. **Quit flush needs a dynamic list** (nice)
    - Where: Data "Quit: every loaded highlights file joins F-026's `will-quit` flush".
    - Problem: `index.ts` passes a fixed `flushes: { 'settings.json': ..., 'session.json': ... }`.
      Highlights files are loaded lazily, so the builder must build the record at quit time.
    - Suggested change: add "the highlights module exposes `flushAll(): Record<string, Promise<void>>`
      that `index.ts` spreads into `quitAfterFlush`."

11. **Release doc tidy** (nice)
    - Where: "Decisions for the learner" ends with a stray line `"Relocate book…" for moved files
      (backlog); highlights across books (F-011, F-017)` that belongs under "Not in this release".

### Cross-spec issue found while checking the release doc (counted under F-008)
No spec provides a page's `/Rotate` value or its unrotated size to the renderer (see
`spec-review-F-008.md` finding 1). `Highlight.rects` are in "the page's unrotated space"; the only
page data `pdf/` offers is `getPageSizes()` after rotation.

### Open questions of the drafter
- Exit criteria E1–E3: only E2 touches this spec (finding 7). No F-007 AC depends on E1 or E3.
- Bookmarks in v0.2: no AC depends on it (the file would take a second field, no bump).
- Undo for delete: if the learner chooses undo, F-007 gains `highlights:restore` and its AC (limit
  and read-only checks apply to a restore too); nothing in the current ACs breaks.

### Fixed since the previous round
- First round.
