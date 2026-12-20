# Spec review: F-047 Next and previous highlight keys

## Round 1 — 2026-12-20
Verdict: READY FOR APPROVAL (0 blockers, 2 should, 3 nice)

Key clash check done again by the reviewer (not taken from the spec): `src/renderer/src` has no `J` or `K` handler (`lib/input-map.ts`, `lib/highlight-keys.ts`, `lib/navigation.ts`, `lib/library-keys.ts`); no `J`, `K`, `Ctrl+J` or `Ctrl+K` row in F-004, `docs/releases/v0.2.md` or any spec F-001..F-046; v0.9/v0.10 keys (`Alt+Left`, `B`, `Ctrl+Shift+B`, `F11`, `Alt`+click) and the v0.11 keys (F-049 list keys, F-051 `Ctrl+F` on the Notebook) do not touch `J`/`K`. Typing `j`/`k` in F-051's filter box is safe because a text input returns `focus === 'text'`, and the Library over a book sets `modalOpen('library')` (`features/library/index.ts`).

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "walk my highlights in reading order"; product spec §1 "find them again" |
| ACs Given/When/Then, observable | pass | AC-1..AC-7 read selected id, shown spread, toast text, `getJumpHistory()` |
| No vague words | pass | numbers and exact toast texts throughout |
| Error, empty, loading states | pass | AC-7: no highlights, `changed` book, load delay; AC-1/2 ends |
| Edge cases listed | pass | "Edge cases": pair, rotated page, popup open, Delete then step, single-page |
| Both reading directions | pass | AC-5 `rtl.pdf`: "page order, not mirrored" |
| Saved data through F-000 | n/a | "No IPC, no preload, no saved data"; AC-6 checks a read-only file stays byte-identical |
| Keys checked against input map | pass | see clash check above; Input map rows drafted in "Data and interfaces" |
| Page numbers 1-based (D16) | pass | rows keyed by first part's page; labels not used |
| Out of scope listed | pass | "Out" has five lines |
| Test plan maps every AC | pass | table covers AC-1..AC-7; fixtures `outline.pdf`, `highlight-text.pdf`, `links.pdf`, `rtl.pdf`, `two-pages.pdf` exist in FIXTURES.md |
| Dependencies ready or done | pass | F-004, F-008, F-010, F-016, F-029, F-037 ready or done |
| Open questions empty | pass (with note) | five "Questions" carry recommended answers for the product owner; none needs the learner |

### Findings
1. **A selected pair part that is not the row's id** (should)
   - Where: "Data and interfaces" `stepRow`: "a selected id that is not in the rows (treated as nothing selected)"; AC-4.
   - Problem: F-029 says "F-008's selection and `selectedId` select the group". If the reader clicks the page-3 part of a pair, `selectedId` may be the second part's id, which is not a row id (rows are placed by the first part). The rule then treats a visibly selected highlight as "nothing selected" and `J`/`K` jump from the shown-spread start rule, possibly backwards. Nobody tests it.
   - Suggested change: add to the `stepRow` text: "a selected id that is any part of a row counts as that row", and a unit-table line "selected = second part of a pair". Add to AC-4: "given the S3 pair selected by a click on its page-3 part, `J` selects S4".
2. **Order with the panel closed depends on geometry nobody loads** (should)
   - Where: "Build order": "F-047 needs [the rows] with the panel closed: the planner picks"; Edge cases "a step uses the order known at the press".
   - Problem: `usePanelRows` reads page geometry only while the panel is mounted. With it closed the order uses the unrotated fallback (`shownTop`), so two highlights on a rotated page can step in a different order than the panel later shows, and `J` then `K` may not come back to the same highlight. AC-1..AC-4 only use unrotated pages (the rotated S4 is alone on its page), so no test would catch it.
   - Suggested change: state one rule: either "the step uses the geometries known at the press, unrotated otherwise, exactly like the panel's first paint" plus a unit line "two highlights on a rotated page", or "a step reads the geometry of that page first". Pick one so the planner does not choose.
3. **Toast de-duplication has no stated mechanism** (nice)
   - Where: AC-2: "no second toast while the first is up (one toast, not a stack)".
   - Problem: F-008's toast API is not said to dedupe; the builder must invent a key.
   - Suggested change: add to "Data and interfaces": "the three toasts use a fixed id, so a press while one is shown adds none" (or name the existing dedupe, if any).
4. **Question 1's reasoning is wrong for non-Latin layouts** (nice)
   - Where: Questions 1: "free, and work on any keyboard layout".
   - Problem: `decideHighlightKey` tests `e.key`, so on a Hebrew or Russian layout `J` and `K` are not reachable, exactly as `H`, `N`, `D`, `S` and `B` are not. The Hebrew `rtl.pdf` reader is a plausible user.
   - Suggested change: reword to "single letters like the other highlight keys, with the same layout limit"; no behaviour change.
5. **The no-highlights toast needs a different `enabled`** (nice)
   - Where: "Data and interfaces": "The context gains what the 'no highlights' case needs (the planner names it)".
   - Problem: today `enabled` is false for both loading and none, but AC-7 wants a toast for none and silence for loading.
   - Suggested change: name it now: `highlightStatus: 'loading' | 'none' | 'ok' | 'changed'` in the context.

### Fixed since the previous round
- First round.
