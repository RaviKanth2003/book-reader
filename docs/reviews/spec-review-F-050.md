# Spec review: F-050 Notebook, step 1

## Round 1 — 2026-12-20
Verdict: READY FOR APPROVAL (0 blockers, 6 should, 4 nice); one question needs the learner (Question 1, D5 wording)

Key clash check: F-050 adds "no key". `Books | Notebook` is a tab list using `ArrowLeft`/`ArrowRight` inside the tab list only; with the Library shown over a book `modalOpen('library')` already blocks page keys, so `ArrowLeft`/`ArrowRight` and `J`/`K` do not reach the reader. No clash.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "I remember writing a note but not in which book"; §1 |
| ACs Given/When/Then, observable | pass | AC-1..AC-8 with exact strings and counts |
| No vague words | pass | 3 s, 40 elements, 100 MB, 600 characters |
| Error, empty, loading states | pass | AC-6, AC-4 (unreadable line), AC-7 (truncated line) |
| Edge cases listed | pass | copy under two paths, `changed`, empty file, damaged `books\`, 2,000 files |
| Both reading directions | n/a | "Reading direction of a book plays no part here" |
| Saved data through F-000 | pass | reads via `storage.peek`; AC-4 proves no file is changed or added; no new file |
| Keys checked against input map | pass | see above |
| Page numbers 1-based (D16) | pass | `NotebookRow.page` "1-based PDF page (D16)" |
| Out of scope listed | pass | nine lines |
| Test plan maps every AC | pass | eight rows; synthetic files plus existing fixtures |
| Dependencies ready or done | pass | F-000, F-007, F-010, F-011, F-012, F-016, F-023, F-027, F-029, F-030, F-031, F-040 ready/done |
| Open questions empty | pass (with note) | seven "Questions"; Question 1 is the learner's |

### Findings
1. **Eight ACs** (should)
   - Where: Acceptance criteria AC-1..AC-8; `docs/process.md` §3 "3-7 ACs. More than 7: split the feature."
   - Problem: breaks the template rule; the feature is already one half of a split.
   - Suggested change: merge AC-6 (states) into AC-1/AC-3 or AC-8's IPC half into AC-4; or the product owner records an exception in the Gate 1 decisions.
2. **The unreadable rule for `schemaVersion` 0 exists only in an AC** (should)
   - Where: "The rules" "A book is listed ..."; AC-4 "`schemaVersion` 0 (older format) ... counted unreadable".
   - Problem: the rules call a file unreadable only if it can't be parsed, has no valid `book`, or is not a saved file. A version-0 file with a valid `book` and items passes all three, yet AC-4 says it is left out. The builder meets the contradiction in code. Plural/singular of the line (`1 book's highlights couldn't be read.`) is also unspecified.
   - Suggested change: add to the rules: "A file whose `schemaVersion` is lower than the app's is counted as unreadable (opening the book migrates it); one above is read." and the singular form of the line.
3. **Where the cached title comes from** (should)
   - Where: "Book title: the title the Library shows for that file when one is cached (F-027), else the file name without `.pdf`."
   - Problem: F-027 keeps titles in `titles\` (through F-023's saved file; `listOriginals` lists the folder). The spec does not say main reads it, how it is keyed, or that it is read-only (`peek`). AC-1 expects `outline` and `highlight-text` as names, which only holds if no cached title exists for them in the test.
   - Suggested change: add "main reads `titles\<key>.json` with `storage.peek`, never writes it" and, in AC-1, "no title is cached for these two books, so the group names are the file names".
4. **The 2,000-file cap is not testable and contradicts itself** (should)
   - Where: "Which files": "At most 2,000 files are read ... more are counted as left out"; Edge cases: "the newest 2,000 by file time are read; the rest count in `truncated.total` only if cheap to count, else ... `Some books were left out.` (planner)".
   - Problem: "counted" vs "only if cheap"; the selection (newest) appears only in an edge case; no AC covers it; `NotebookLoadResult.truncated` is row-based, with no field for skipped files.
   - Suggested change: decide one rule, add a field if needed (`filesLeftOut: number`), and one AC line or unit test: "Given 2,001 highlights files, 2,000 are read (the newest) and the line `Some books were left out.` shows."
5. **`exists` for up to 2,000 books can stall the list** (should)
   - Where: "Missing: `exists` is checked per listed book as the Recent row checks it"; Edge cases "must not hold the list back for more than the Recent row's check does".
   - Problem: Recent has a handful of entries; the Notebook may check 2,000, some on unreachable UNC drives (which the allow rule in F-051 accepts). No bound, no test (AC-7 uses non-existent local paths).
   - Suggested change: "checks run at most 8 at a time and each is cut off after 1 s (counted as missing)"; one unit test with a stub that never resolves.
6. **"Advice needed" is referenced three times, but there is no such section** (should)
   - Where: "Build order" (shared files), caps "(the planner confirms the numbers, Advice needed)", Question 2 "The advisor is asked how it feels (Advice needed)".
   - Problem: unresolved planner and advisor questions reach Gate 1.
   - Suggested change: the product owner records the planner's and advisor's answers before `ready`; or remove the references if the numbers stand as written.
7. **Question 1 is a ROADMAP decision for the learner** (nice, product decision)
   - Where: Questions 1: D5's trade-off "No queries across books (not needed yet)".
   - Note: the reviewer does not argue the decision; the spec cannot reach `ready` text-wise until the learner says yes or no (the product owner may not change a decision row). Consequence if no: F-050/F-051 would need an index file, which breaks "no saved file".
8. **"The Library always starts on `Books`" vs F-051's session memory** (nice)
   - Where: AC-8 "the Library always starts on `Books`"; F-051 "the Library remembers that I was on the Notebook".
   - Suggested change: "starts on `Books` after an app start (F-051 remembers the tab within a session)".
9. **A pair with an offset has no AC** (nice)
   - Where: "Page text: ... `Pages 13–14` for a pair; ... the form highlight rows use for an offset book".
   - Suggested change: add to AC-2: "an S3 pair in a book with `pageOffset: 2` reads `0–1 · pages 2–3`" (F-010's `rowLabel` form).
10. **Fixed row heights vs variable content** (nice)
    - Where: Data "group header and row heights fixed"; UI "text (two lines, or one line when there is a note) and the note (one line)".
    - Suggested change: give the pixel heights (for example group header 48 px, row 88 px) so the window function is unit-testable.

### Fixed since the previous round
- First round.
