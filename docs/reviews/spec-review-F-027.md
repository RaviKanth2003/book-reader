# Spec review: F-027 Book titles

## Round 1 — 2026-11-26
Verdict: NEEDS CHANGES (4 blockers, 6 should, 2 nice)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | "find a book by name instead of reading codes, plus signs and underscores" (advisor ADV-09; principle 1) |
| Every AC Given/When/Then and observable | pass with findings | AC-1..AC-4 all have G/W/T; AC-1 and AC-4 bundle many behaviors (findings 7, 8) |
| No vague words | pass | numbers used: 120, 400, two lines, 140 px, 1 s |
| Error, empty, loading states | fail | errors covered (AC-4, Edge cases); the card's state before its title is read (`'unread'`) is not described (finding 6) |
| Edge cases listed | pass | Edge cases section is thorough |
| Both reading directions (D12) | n/a | no layout or navigation change; RTL titles covered by `dir="auto"` |
| Saved data through F-000 / §8.1 | pass | `titles.json` via `createSavedFile`, `schemaVersion: 1`, `patch` only, damaged and newer-version cases, stale entries kept |
| Keys, mouse, wheel vs input map | n/a | "No new controls" |
| Page numbers (D16) | n/a | no page numbers stored |
| Out of scope listed | pass | Out section |
| Test plan maps every AC to type and fixture | fail | AC-3's long title needs a PDF fixture that does not exist (finding 5); no test for toolbar/window title (finding 4) |
| Dependencies ready or done | pass | F-001, F-011, F-023, F-026 done; F-012 done (review) |
| Open questions empty | fail | two open questions (finding 1) |

### Findings
1. **Open questions are not empty** (blocker, learner decision)
   - Where: Open questions 1 and 2
   - Problem: Gate 1 requires none. Q1 (toolbar and window title use the PDF title, drafted yes): if yes, F-001 AC-2 changes for certain (finding 4) and the taskbar shows a title instead of the file name. Q2 (120 characters, producer list): a title over 120 falls back to the file name, a safe result, so 120 is defensible; the list is short on purpose and a miss costs one ugly title, not data.
   - Suggested change: the learner answers both; the main session deletes the section and writes the answers into "Data and interfaces". Reviewer view: Q1 yes (shelf and reader agree), Q2 keep 120 and the list, add strings later from real books via the backlog.

2. **AC-1 expects "bad title" but the rule keeps the hyphen** (blocker)
   - Where: AC-1 vs AC-2
   - Problem: AC-2 turns only `+` and `_` into spaces, so `bad-title.pdf` with a rejected metadata title shows "bad-title". The test fails as written.
   - Suggested change: in AC-1 replace "bad title" with "bad-title".

3. **AC-3's 400-character title is rejected by the 120 limit** (blocker)
   - Where: AC-3, test plan row AC-3
   - Problem: AC-2 sends a metadata title over 120 characters to the file name, so that card shows its file name and the "…" check proves nothing about a long PDF title. 400 is the cache cut, not a card limit.
   - Suggested change: "Given a book with a 120-character metadata title and one with a 100-character file name and no title". Put the 400-character case in the AC-2 unit table (falls back to the file name) and in the save-title/cache-cut tests.

4. **Toolbar and window title have no AC, and existing ACs change** (blocker)
   - Where: Scope "The same title in the toolbar and the window title"; "Reading title (F-001, decision)"
   - Problem: scope lists it but no AC or test row covers it. The text says F-001 AC-2 and F-026 AC-1 change "only if `DeepWork.pdf` has a sensible title", but F-001 AC-2 uses `Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf`, which the rule turns into "Dr Walpola Rahula What the Buddha Taught" whatever its metadata; so F-001 AC-2 (and its "Window title" interface line) always change. F-011 AC-3 ("DeepWork — Book Reader") is affected too. How the open flow gets the metadata (function, store field) is not named, so the builder would invent it.
   - Suggested change: if Q1 is yes, add AC-5: "Given `bad-title.pdf` and `rtl.pdf` opened, then the window title is "bad-title — Book Reader" and "ספר בדיקה — Book Reader", the toolbar shows the same title, and the loading indicator and the error for `corrupt.pdf` show the real file name." Name the interface: the open flow calls `readTitle(doc)` from `pdf/` and keeps the result in the open-book state. List F-001 AC-2, F-011 AC-3 and F-026 AC-1 as changed at Gate 2 with their new expected values, not "only if". If Q1 is no, delete the scope line and the F-001 paragraph.

5. **Long-title fixture does not exist** (should)
   - Where: test plan AC-3: "one-page.pdf copies (a 400-character title and a 100-character name, made in the test)"
   - Problem: a copy gives a long name, but a copy of `one-page.pdf` has no title inside; setting one means rewriting PDF bytes in the test.
   - Suggested change: add a generated `long-title.pdf` (120-character title) to `npm run fixtures`, `FIXTURES.md` and `verify-fixtures`, next to `bad-title.pdf`.

6. **Card state before the title is read, and the `'unread'` sentinel** (should)
   - Where: `library:scan` returns `title: string | null | 'unread'`; UI
   - Problem: (a) nothing says what a card shows while the title is `'unread'`. (b) A PDF whose title is literally "unread" collides with the sentinel.
   - Suggested change: (a) "an unread title shows the cleaned file name; the card text changes when the title arrives, inside the same box (AC-3)". (b) return `{ state: 'unread' } | { state: 'read', title: string | null }`.

7. **AC-4 bundles several behaviors** (should)
   - Where: AC-4
   - Problem: error books and log, replaced file, and restart are separate tests under one id. The spec has 4 ACs, so a split stays under 7.
   - Suggested change: AC-4 error books show the cleaned file name with the error cover and `main.log` holds no metadata text; next AC the replaced file; next AC the restart: every title within 1 s and zero `library:read` calls (name the observable, as F-011 AC-2 does, instead of "no book file is read").

8. **AC-1 bundles five cards, the Recent card and the tooltip** (nice)
   - Where: AC-1
   - Suggested change: split the Recent card and the tooltip into their own AC, or state that the test is one table row per card.

9. **Recent books outside the library folders** (should)
   - Where: AC-1 "the Recent card of an opened book shows the same title"; Data and interfaces
   - Problem: F-012 AC-2 allows a Recent book from outside every library folder; the cover pass and `titles.json` cover library books. How such a card gets its title is not stated.
   - Suggested change: add: "When a book is opened, its title from the open document is saved with `library:save-title` if there is no entry for its stamp; a Recent card outside the library uses `titles.json` or the cleaned file name."

10. **Who cuts to 400 characters, and retries of failed books** (should)
    - Where: Cache "cut to 400 characters"; `library:save-title` accepts up to 4,000
    - Problem: unclear whether renderer or main cuts. Books whose cover fails (corrupt, password) have no entry, so the title is retried each session; harmless but unsaid.
    - Suggested change: "main cuts the title to 400 characters (code points) before saving"; add "failed books are retried each session, like F-011's error covers".

11. **F-027 is not in the roadmap or release doc; existing tests** (should)
    - Where: whole spec; `ROADMAP.md` and `docs/releases/v0.4.md` have no F-027
    - Problem: the spec says v0.4 but the release list and exit-criteria table omit it. Existing e2e tests that find cards by the text of a real book's file name (for example "DeepWork") break if that book has a metadata title.
    - Suggested change: add F-027 to the v0.4 doc and ROADMAP; add to the spec: "existing tests locate cards by path or file-name attribute, or are updated at Gate 2".

12. **F-011 Out line still says metadata titles are out** (nice)
    - Where: Scope "Supersedes F-011's Out line"
    - Suggested change: at merge, edit F-011's Out line to "PDF metadata titles (see F-027)".

### Fixes the main session can apply without a decision
Findings 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, and the AC-5 wording of finding 4 once Q1 is answered.

### Decisions for the learner
Finding 1: both open questions (reviewer view: Q1 yes, Q2 keep 120 and the list).

### Fixed since the previous round
- First round.
