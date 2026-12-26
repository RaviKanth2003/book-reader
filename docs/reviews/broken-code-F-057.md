# Broken-code check: F-057 shelves (Team C tester, 2026-12-26)

Scope (product owner): the data rules only, AC-8 and AC-9, plus the Undo ids (saved data).
Each break was made alone, in a copy of the worktree, and only the named test was run.
All 9 were caught; no test was changed.

| # | Rule | Broken version | Test | Result |
|---|---|---|---|---|
| 1 | AC-8: an unreadable shelf item stays in settings.json | `create` saves only the readable shelves plus the new one | `F057_AC8_badItemSurvivesEveryChange` (unit) | caught |
| 2 | AC-8: one bad item never empties the list | the `shelves` field is valid only when every item has a text name | `F057_AC8_badItemSurvivesEveryChange` (unit) | caught |
| 3 | AC-9: a damaged book file is refused, never replaced | the "file exists but can't be read" refusal removed | `F057_AC9_damagedNewerOrFailedBookFileUntouched` (unit) | caught |
| 4 | AC-9: a changed book's old file is kept aside | shelf change writes without keeping the old file aside | `F057_AC9_changedBookKeepsOldFileAside` (unit) | caught |
| 5 | AC-8: a book without identity keeps its shelves at its first page | the first saved page writes `shelfIds: []` | `F057_AC8_firstPageKeepsShelfIds` (unit) | caught |
| 6 | AC-9: only a listed path goes on a shelf | the allow-list check removed from `shelfBook` | `F057_AC9_shelfBookRefusals` (unit) | caught |
| 7 | AC-9: the page can't write `shelves` | `shelves` added to the renderer's fields | `F057_AC9_savedPatchRefusesShelves` (unit) | caught |
| 8 | AC-6: Undo is exact | ids of shelves deleted in this session dropped on the next change | `F057_AC6_deleteAndRestoreExact` (unit) | caught |
| 9 | AC-8: relocate carries the shelves | relocate writes `shelfIds: []` | `F057_AC8_relocateFolderAndHandWritten` (e2e) | caught |

Backup and restore were not broken: they copy whole files and F-057 changed no code there.
