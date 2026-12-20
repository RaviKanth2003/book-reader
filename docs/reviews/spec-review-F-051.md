# Spec review: F-051 Notebook, step 2

## Round 1 — 2026-12-20
Verdict: NEEDS CHANGES (2 blockers, 5 should, 2 nice)

Key clash check: F-051 adds one key rule, `Ctrl+F` on the Notebook. Today `isSearchKey` (`lib/input-map.ts`) is the only `Ctrl+F` handler, and **F-011 AC-3 says with the Library shown, "`Ctrl+F` and `Ctrl+Shift+C` open nothing"** (an existing e2e). F-051 changes that for the Notebook tab, and its Gate 2 list does not name F-011 AC-3 (finding 3). `Escape` also has an existing Library meaning (returns to the book) that the filter box's `Escape` must be reconciled with (finding 4). Typing `h`, `j`, `b`, `1` in the box is safe (`focus === 'text'`). `J`/`K` (F-047) do nothing while the Library covers a book. F-049's list keys are not reachable here.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "a half-remembered thought takes me back to the page"; §1 |
| ACs Given/When/Then, observable | fail | AC-3 zoom clause impossible (finding 1); AC-5 third case cannot be set up (finding 2) |
| No vague words | pass | 150 ms, 300 ms, 80 characters, exact messages |
| Error, empty, loading states | pass | AC-2 no match; AC-5 missing, changed, password; Edge cases "typed while the list loads" |
| Edge cases listed | pass | 600-character limit, quick double click, loading highlights, fullscreen |
| Both reading directions | pass | Edge cases "the opened book uses its own saved direction (F-021); nothing here mirrors" |
| Saved data through F-000 | n/a | "Saved data: none" |
| Keys checked against input map | fail | `Ctrl+F` changes F-011 AC-3 unlisted; `Escape` unreconciled (findings 3, 4) |
| Page numbers 1-based (D16) | pass | Edge cases "the PDF page is the same (D16)" |
| Out of scope listed | pass | six lines |
| Test plan maps every AC | pass | seven rows; `password.pdf`, `two-pages.pdf`, `highlight-text.pdf`, `outline.pdf` exist |
| Dependencies ready or done | pass (chain) | F-001, F-007, F-010, F-011, F-012, F-014, F-030, F-037 ready/done; F-050 `draft`, same round |
| Open questions empty | pass (with note) | six "Questions"; none for the learner |

### Findings
1. **AC-3 asks for "the app's default 200%"** (blocker)
   - Where: AC-3 "Given zoom is the app's default 200% (settings), then the highlight's first rectangle is inside the reading area's visible box".
   - Problem: there is no 200% default. F-006: `defaultZoom` is `'fit-spread'` or `'fit-width'`, and zoom "resets to `defaultZoom` when a book opens", so a book opened from a Notebook row cannot be at 200% before the jump. The reveal clause as written cannot be set up.
   - Suggested change: "Given `settings.json` has `defaultZoom: 'fit-width'` and S4 is lower on page 4 than the first screen shows (`highlight-text.pdf` page 4 is `/Rotate 90`), then after the open S4's first rectangle is inside the reading area's visible box (F-010's reveal check)". Verify the fixture really overflows at the test window size, or drop the clause and cite F-010 AC-2.
2. **AC-5's third case cannot be set up** (blocker)
   - Where: AC-5 "Given a row whose highlight I deleted in another visit to the book while the Notebook list was kept (AC-4's memory)"; F-050 "The list is loaded each time the Notebook is shown and dropped when it is left"; Edge cases "a remembered row that is gone is simply not scrolled to".
   - Problem: the list is reloaded each visit, so a deleted highlight cannot still be a row, except in a race; "AC-4's memory" keeps only tab, filter text and row id, not the list. The AC contradicts F-050.
   - Suggested change: "Given the Notebook shown with S4's row, when the test deletes S4 from `highlights\<key>.json` (the file is edited while the Notebook is open) and I click the row, then the book opens at its saved page, nothing is selected and the toast reads `That highlight isn't in this book any more.`"
3. **`Ctrl+F` changes F-011 AC-3 and the planner is left to find out how** (should)
   - Where: Data "Input map row" and its clash check "The planner checks what `Ctrl+F` does today with the Library over an open book"; Gate 2 list names F-014 and `docs/releases/v0.2.md` only.
   - Problem: F-011 AC-3's e2e ("`Ctrl+F` ... open nothing") would fail; the Gate 2 list omits F-011 AC-3. D20 hides Search while the Library covers the reading area, so the rule needs one more sentence: on the Books tab with a book behind, `Ctrl+F` still opens nothing.
   - Suggested change: add F-011 AC-3 to "Specs and files updated at Gate 2" ("`Ctrl+F` opens nothing, except on the Notebook tab, where it focuses the filter box"); state in the Input map row that the search box does not open behind the Notebook (the sentence is already in the clash check; move it into the AC).
4. **`Escape` in the filter box vs the Library's own `Escape`** (should)
   - Where: AC-2 "`Escape` with the focus in the box empty the box ... (`Escape` in an empty box does nothing more)"; F-011 AC-3 "`Escape`, `Ctrl+L` or the button again returns to `DeepWork.pdf`".
   - Problem: with the Library over an open book, does `Escape` in an empty box return to the book (F-011) or nothing? "Nothing more" suggests nothing, which removes a F-011 way back from the Notebook tab only.
   - Suggested change: say it: "`Escape` in an empty box ... does what `Escape` does on the Library (returns to the open book, if any)".
5. **Unnamed word in AC-1** (should)
   - Where: AC-1 "when I type a word that only S4's text holds".
   - Suggested change: name the word from `HIGHLIGHT_TEXT` in `scripts/lib/fixture-spec.mjs`, and the expected row count.
6. **A UNC path from a saved or restored file enters the allow-list** (should; for the product owner and the code-reviewer)
   - Where: "Build order" "F-051 adds one more part to that list" and Data "same checks as F-012's Recent paths"; `isAbsoluteBookPath` accepts `\\server\share\x.pdf`.
   - Problem: up to 2,000 paths from files a restored backup can supply become openable; opening a UNC path starts SMB traffic (D1 says no network calls). Recent has the same property but holds a handful of entries the reader opened. The spec asks the code-reviewer after the fact ("Advice needed", no such section exists).
   - Suggested change: decide now: either refuse UNC paths from the Notebook's part ("a `book.path` that starts with `\\` never goes on the list; the row's click shows the Can't-open toast") with an AC-6 line, or record that it is accepted as Recent is, with the reason.
7. **How the test sees "the same document object"** (nice)
   - Where: AC-4 "the book is not opened again (the open book's document object is the same one)".
   - Suggested change: name the observable: an open counter or document id in the test hook (for example `notebookState().opens`, or the existing `openedPath()`).
8. **File-name match includes `.pdf`** (nice)
   - Where: "The rules" "its book's normalized title or file name".
   - Problem: typing `pdf` or `.pdf` matches every row.
   - Suggested change: "file name without `.pdf`" (as F-050 uses for the title fallback).

### Fixed since the previous round
- First round.
