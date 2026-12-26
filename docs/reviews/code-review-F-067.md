# Code review: F-067 Margin for everyone

## Round 1 (2026-12-26)

**Verdict: APPROVED** (0 blocking, 1 non-blocking). Reviewed by reading `git diff main..HEAD` at `db09dcc`.

### Checks

| Check | Result | Source |
|---|---|---|
| typecheck, lint, check-pins, check-suites, check-ac (6 of 6) | pass | reported in the brief, not re-run |
| Unit tests | 1541 of 1541, before the last small fixes | reported, not re-run |
| Each stage's own e2e specs | pass | reported, not re-run |
| Regression suite, remaining related specs | not run since the last changes; run once before the merge | open |
| `F011_AC2_workingSetBelow1GBWhileAllCoversAreMade`, `F011_backlog_rescanKeepsTheCoverImageOfAnUnchangedBook` | failing, diagnosed separately; not reviewed here | open |
| Merge with `main` (`git merge-tree`) | no conflict markers | checked |
| Added e2e lines: skip, fixme, fail, only, retries | none | pattern search |

I ran no tests and tried no broken versions: reading settled the saved-data questions.

### AC coverage

The new tests are in `e2e/margin-for-everyone.spec.ts`; unit tests are next to the code.

| AC | Proven by | Judgement |
|---|---|---|
| AC-1 to AC-4 | `F067_AC1` to `F067_AC4` tests | AC-2 compares the settings file byte for byte at start, checks no copy is made, and checks every other field plus an unknown one after a save, for both old looks. AC-3 covers old and new backups and a newer `schemaVersion`. AC-4 covers refused patches |
| AC-5, AC-6 | the moved specs and the F-067 tests that `check-ac` counts | Whole tests removed are all named in the signed rows; files with fewer `expect` calls all have signed rows |

### App fixes read closely

- Pill height, scrubber width, View menu titles, `align-self`: correct.
- Library first focus (`ownFocus`): moves focus only while it is still where the Library put it, so it can't take focus from the reader.
- Record cover `onError`: remade once, then the plain cover; it can't loop.

### Findings

Blocking: none.

Non-blocking:

1. `src/renderer/src/features/navigation/navigation.tsx:218-219`: below 900 px the bar's gap is now 8 px, but the go-to box still uses `right-16` / `left-16` (8 + 44 + 12). It sits 4 px off the edge of the page numbers there, and the comment is out of date. Cosmetic.

## Late fix 00595d3 (2026-12-26)

**Verdict: APPROVED** (0 blocking, 1 non-blocking). `src/renderer/src/features/library/book-record.tsx`, judged by reading only; no test was run.

- **Revoking:** each URL is revoked by the `[url]` effect's cleanup, after the render that takes it off the `<img>`, and when the record closes. None is revoked while shown.
- **Old cover left for good:** no. A replaced file has a new stamp, so main answers null; the picture is cleared and the cover asked for again. The same happens when the read fails. A missing book gets its latest saved cover, or the plain one; one that comes back runs the effect again.
- **Late answers, two scans:** the earlier run's `alive` is false, so its answer is dropped before a URL is made. The last run always ends in a new picture or a cleared one.
- **`onError`:** still one remake per run of the effect, so at most one per scan; it can't loop. A remake cancelled by a scan is asked for again by the next run.
- **After closing:** no state is set by a late answer, and the store subscription is gone.

Non-blocking:

1. `book-record.tsx:93-95`: a URL made but never rendered (two covers arriving before one render, or the record closing in that gap) is never revoked. It holds one small WebP until the window closes. Rare and harmless; no fix needed.
