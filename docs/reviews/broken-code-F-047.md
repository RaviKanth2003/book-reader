# Broken-code check: F-047 (Team B tester, 2026-12-25)

Each rule was broken once in a copy of the worktree outside the repo (commit `4b5e490`), and only the test
that should notice was run. No app code changed in the worktree.

Result: **caught** = the test as built failed; **strengthened** = it passed on the broken code, was changed,
and now fails on it (and passes on the real code).

Test names: `stepRow` = `F047_AC1_AC4_stepRowTable`; `keys` = unit `F047_AC5_keyRules`; `stepper` =
`F047_edge_stepClosesTheNoteEditor`; `e2e ACn` = `F047_ACn_*` in `e2e/highlight-keys.spec.ts`.

| Rule | Broken version | Test | Result |
|---|---|---|---|
| AC1 J walks page order, then top to bottom | rows sorted by page only | e2e AC1 | caught |
| AC1 the step shows the highlight's spread | highlight selected, no jump | e2e AC1 | caught |
| AC1 no wrap-around; D stays selected at the end | index wraps to the first row | stepRow | caught |
| AC1/AC2 the selection stays at an end | deselect before the end toast | e2e AC1 | caught |
| AC1 text `This is the last highlight.` | full stop dropped | stepper | caught |
| AC2 K goes back, J forward | J and K swapped | keys | caught |
| AC2 text `This is the first highlight.` | full stop dropped | e2e AC2 | caught |
| AC2 one toast, not a stack (same text) | no group and no repeat refresh | e2e AC2 | caught |
| AC2 one notice group (first and last toast) | `group` removed | e2e AC2 | strengthened: the first toast is held by the pointer, so it can't time out before the last one comes |
| Data: the toast stays 4 s (too short) | 3,000 ms | e2e AC1 | caught |
| Data: the toast stays 4 s (too long) | 6,000 ms | e2e AC1 | strengthened: gone before 5,500 ms; test now `@serial` |
| Data: info toast | tone `error` | e2e AC1 | strengthened: `data-tone="info"` |
| AC3 J starts at or after the first shown page | J reads the last shown page | stepRow | caught |
| AC3 K starts at or before the last shown page | K reads the first shown page | stepRow | caught |
| AC3 "at or after" includes the first page | `>` for `>=` | stepRow | caught |
| AC3 "at or before" includes the last page | `<` for `<=` | stepRow | caught |
| AC3 the whole shown spread, not the current page | shown pages = current page | e2e AC3 | caught |
| AC3 K on [1] selects nothing | first row selected at the end | e2e AC3 | caught |
| AC3 first/last toast by direction | toasts swapped | e2e AC3 | caught |
| AC4 a pair is one stop | each part its own row | e2e AC4 | caught |
| AC4 the page-2 part is the selected id | jumper takes the last part | e2e AC4 | caught |
| AC4 both parts drawn selected | outline on the selected id only | e2e AC4 | caught |
| AC4 `3` gives the third colour | sky replaced by mint | e2e AC4 | caught |
| AC4 S1 stays selected after `3` | deselect after the colour change | e2e AC4 | caught |
| AC4 `N` opens the note editor | `N` does nothing | e2e AC4 | caught |
| AC4 `Delete` deletes S1 | `Delete` does nothing | e2e AC4 | caught |
| AC4 the Undo toast | toast without its action | e2e AC4 | caught |
| AC4 a pair selected by its second part steps from the pair | only the row's first id matches | stepRow | caught |
| Start rule: an id in no row is nothing selected | unknown id gives `end` | stepRow | caught |
| AC5 `Shift+J` steps forward | lower case `j` only | keys | caught |
| AC5 `Shift+K` steps back | lower case `k` only | keys | caught |
| AC5 nothing with `Ctrl` | Ctrl ignored for J/K | keys | caught |
| AC5 nothing with `Alt` | Alt ignored for J/K | keys | caught |
| AC5 nothing with `Meta` | Meta ignored for J/K | keys | caught |
| AC5 nothing in a text input | focus `text` steps | keys | caught |
| AC5 J types as normal in a text input | J/K default prevented | e2e AC5 | caught |
| AC5 a focused button or row steps | focus `button` returns null | keys | caught |
| AC5 `repeat` does nothing | repeat check removed | keys | caught |
| AC5 nothing while `modalOpen` | J/K ignore `modalOpen` | keys | caught |
| AC5 nothing with settings open | handler ignores `modalOpen` for J/K | e2e AC5 | caught |
| AC5 nothing with the library over a book | library doesn't hold `modalOpen` | e2e AC5 | caught |
| AC5 nothing with the link question open | both layers off (key drop and `modalOpen`) | e2e AC5 | caught |
| AC5 no book: nothing, no toast | a window listener steps with no book | e2e AC5 | caught |
| AC5 right to left is not mirrored | J reversed in `rtl` | e2e AC5 | caught |
| AC6 history `[1]` and Alt+Left after a jump | step uses `setCurrentPage` | e2e AC6 | caught |
| AC6 same spread adds no entry | every step records an entry | e2e AC6 | caught |
| AC6 Back button text | `Back to Cover` | e2e AC6 | caught |
| AC6 `Alt+Left` returns to page 1 | returns to the origin + 1 | e2e AC6 | caught |
| AC6 reveal at 200% | no reveal | e2e AC6 | caught |
| AC6 the panel row is marked | no `aria-current` | e2e AC6 | caught |
| AC6 keys work with the panel closed | rows only while the panel is open | e2e AC6 | caught |
| AC6 read-only: keys step | J/K need `canChange` | keys | caught |
| AC6 read-only file byte-identical | the newer-version file is rewritten on load | e2e AC6 | strengthened: compared with the bytes read before the book opens, not after |
| AC7 text `This book has no highlights yet.` | shortened | e2e AC7 | caught |
| AC7 status `none` still toasts | J/K behind `enabled` | keys | caught |
| AC7 `changed` book toasts | stepper returns on `changed` | e2e AC7 | caught |
| AC7 nothing else changes | the toast also turns to page 2 | e2e AC7 | caught |
| AC7 loading: keys inert | loading check removed from the keys | keys | caught |
| AC7 loading: no toast | both loading guards removed | e2e AC7 | caught |
| AC7 loading: not queued | the press runs after the load | e2e AC7 | caught |
| AC7 no highlight text in the log | step logs the texts | e2e AC7 | caught |
| AC7 no note in the log | step logs the notes | e2e AC7 | caught |
| AC7 no book title in the log | step logs the book's path | e2e AC7 | caught |

Faults in the app code: none.
