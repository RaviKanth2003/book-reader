# Broken-code check: F-048 (Team C tester, 2026-12-25)

Each rule was broken once in a copy of the worktree in the temp folder (commit `8059486`), in groups of
breaks that different tests notice; a break that failed for another break's reason was run again in
another group or alone. No app code changed in the worktree.

Result: **caught** = the test as built failed on its own rule; **strengthened** = it passed on the broken
code, was changed, and now fails on it (and passes on the real code).

`e2e ACn` = `F048_ACn_*` in `e2e/highlights-chapters.spec.ts`; unit tests by name.

| Rule | Broken version | Test | Result |
|---|---|---|---|
| A cross-page highlight sits in the chapter of its first part | row placed by its last page | `F048_AC1_groupRowsByChapter` | caught |
| Rows before the first chapter have no header | they go under the first chapter | `F048_AC1_groupRowsByChapter` | caught |
| A chapter with no shown highlight has no header | empty headers added | `F048_AC1_groupRowsByChapter` | caught |
| No button pressed shows every row | empty set shows nothing | `F048_AC3_filterRows` | caught |
| Several pressed colours show all of them | only the first pressed colour used | `F048_AC3_filterRows` | caught |
| An unknown stored colour counts as Sunny | stored colour used as it is | `F048_AC3_filterRows` | caught |
| A cross-page highlight has its first part's colour | last part's colour | `F029_AC3_rowUsesFirstPartColourAndNote` | caught |
| A header is 32 px high | 40 px | `F048_AC6_highlightsWindowTwoHeights` | caught |
| The filter is cleared when the book closes | cleared only when another book opens | `F048_AC5_filterClearsWhenBookClosesOrChanges` | strengthened: no test closed a book; new unit test (also: a page turn keeps the filter) |
| Header text `<title> · <n>` | ` - ` for ` · ` | e2e AC1 | caught |
| Unfiltered panel header `Highlights (5)` | `(5 of 5)` with no filter | e2e AC1 | caught |
| Header is a level 3 heading | `aria-level` 2 | e2e AC1 | caught |
| Headers and rows drawn in page order | header drawn 80 px lower | e2e AC1 | caught |
| A click on a row jumps and selects | selects without the jump | e2e AC1 | caught |
| Row page text unchanged (`Cover · page 1`) | page labels not passed | e2e AC1 | caught |
| Headers are not collapsible (Decisions 2) | a click on a header removes the next row | e2e AC1 | strengthened: the test now clicks a header |
| A book without chapters: the flat list | a made-up `Book` header | e2e AC2 | caught |
| No second outline request per book | the panel reads the outline itself | e2e AC2 | caught |
| Rows show at once while the outline loads | rows hidden until it arrives | e2e AC2 | caught |
| Headers appear when the outline arrives | chapters not recomputed on arrival | e2e AC2 | caught |
| The focused row stays focused when headers arrive | rows keyed by position | e2e AC2 | caught |
| Failed outline: no toast or dialog | error toast | e2e AC2 | caught |
| Failed outline: the flat list stays | rows hidden on failure | e2e AC2 | caught |
| Buttons in F-016's swatch order | reversed | e2e AC3 | caught |
| None pressed at first | all shown as pressed | e2e AC3 | caught |
| Several colours at once (Decisions 6) | a press releases the others | e2e AC3 | caught |
| `n` in a header counts the shown rows | counts before the filter | e2e AC3 | caught |
| Panel header `(1 of 5)` | `(1/5)` | e2e AC3 | caught |
| `No Lavender highlights in this book.` | full stop dropped | e2e AC3 | caught |
| Button text `Show all` | `Show everything` | e2e AC3 | caught |
| `Show all` clears the filter | only moves the focus | e2e AC3 | caught |
| `Show all` focuses the first row | focuses the second | e2e AC3 | caught |
| The no-match sentence is `--text-muted` | `--text` | e2e AC3 | strengthened: colour checked |
| `Show all` is a ghost button | primary button | e2e AC3 | strengthened: transparent background checked |
| No animation when the filter changes | list fades in again on each change | e2e AC3 | strengthened: counts `animationstart` in the list |
| Test hook `panelRows`: the rows after the filter | all rows published | e2e AC3 | caught |
| Test hook `panelHeaders`: title and count | count 0 | e2e AC3 | caught |
| The list follows a recolour from the page | filter applied only when pressed | e2e AC4 | caught |
| Recolour from the page: focus does not move | focus pulled to `Show all` | e2e AC4 | caught |
| No row left: focus to `Show all` | focus to the close button | e2e AC4 | caught |
| Rows left: focus to `focusAfterDelete`'s row | focus to the first row | e2e AC4 | caught |
| A recoloured highlight stays selected on the page | deselected when hidden | e2e AC4 | caught |
| Last matching row deleted: no match, focus on `Show all` | focus to the close button | e2e AC4 | strengthened: the test now deletes the last Pink row and uses Undo |
| A page click on a hidden highlight leaves the filter | filter cleared | e2e AC4 | caught |
| … and no row is marked | the only row marked | e2e AC4 | caught |
| The page draws every highlight with a filter on | page filtered too | e2e AC4 | caught |
| The export holds every highlight | export filtered | e2e AC4 | caught |
| The export button stays enabled when nothing is shown | disabled with no shown row | e2e AC4 | caught |
| F-047's `J`/`K` use every highlight | `J` walks the shown colours only | e2e AC4 | strengthened: the test now presses `J` with Pink on |
| F-038's scrubber dots show every highlight | dots filtered | e2e AC4 | strengthened: the test now reads the dots with Pink on |
| A highlight added in a colour not shown: drawn, counted, not listed | its colour gets pressed | e2e AC4 | strengthened: the test now adds a Sunny highlight under Pink |
| Closing and opening the panel keeps the filter | cleared when the panel unmounts | e2e AC5 | caught |
| Another book clears the filter | never cleared | e2e AC5 | caught |
| A restart clears the filter | kept in `localStorage` | e2e AC5 | caught |
| No data file changes because of the filter | a press writes `settings.json` | e2e AC5 | caught |
| At most 40 mounted, headers included | 35 overscan items | e2e AC6 | caught |
| Rows 76 px, headers 32 px; the last row reachable | spacer height without headers | e2e AC6 | caught |
| `Mint` shows within 300 ms | press applied after 450 ms | e2e AC6 | caught |
| `ArrowDown`/`ArrowUp` never stop on a header | row indexes count headers | e2e AC6 | caught |
| `Tab`: export, close, five colours, list | Sunny out of the Tab order | e2e AC6 | caught |
| Headers are not sticky (Decisions 2) | `position: sticky` header | e2e AC6 | strengthened: scrolls just past a header and checks it is gone from view |
| Buttons at least 24 x 24 px | 23 px | e2e AC7 | caught |
| Names `Show only <Colour> highlights` | `Show <Colour> highlights` | e2e AC7 | caught |
| Pressed ring in `--accent` | ring in `--border` | e2e AC7 | caught |
| Focus ring `--focus-ring` | outline removed | e2e AC7 | caught |
| Headers in `--text-muted` | `--text` | e2e AC7 | caught |
| Headers in `--text-xs` | `--text-sm` | e2e AC7 | caught |
| Headers are not buttons | a button inside the header | e2e AC7 | caught |
| A long title is cut with an ellipsis on one line | no truncation | e2e AC7 | caught |
| `title` holds the whole title | title with the count | e2e AC7 | caught |
| No header text overlaps a count | count pulled over the title | e2e AC7 | caught |
| Five buttons on one line at 640 x 480 | buttons wrap | e2e AC7 | caught |
| 8 px gaps | 12 px | e2e AC7 | strengthened: gaps measured |
| Buttons left-aligned | centred | e2e AC7 | strengthened: left edge measured |
| No colour row with no highlights | shown when empty | e2e AC7 | caught |
| No colour row while loading | shown while loading | e2e AC7 | caught |
| No colour row for a `changed` book | shown | e2e AC7 | caught |
| No colour row when the load failed | shown | e2e AC7 | caught |
| The filter works on a read-only file | press ignored | e2e AC7 | caught |
| Keys line `J / K: next / previous highlight` | `J/K: …` | e2e AC7 | caught |
| Keys line in `--text-xs` | `--text-sm` | e2e AC7 | caught |
| Keys line in `--text-muted` | `--text` | e2e AC7 | caught |
| Keys line under the colour row | above it | e2e AC7 | caught |
| No chapter title in the log | titles logged | e2e AC7 | caught |
| No highlight text in the log | row texts logged | e2e AC7 | caught |
| One hairline above a header, none above a first item | header draws its own top border | e2e AC7 | strengthened: borders checked, also with a header first |
| Title left, count right | title no longer takes the free width | e2e AC7 | strengthened: both edges measured |
| Titles use `dir="auto"` | attribute removed | e2e AC7 | strengthened: attribute checked |

Not broken on their own, because no small code change breaks them or an older feature owns them: no new
IPC, saved field, key or CSS token; no grouping switch and no grouping by colour (Decisions 1 and 4);
`visibleRange` left as it is (Decisions 8); broken or web outline entries and two chapters on one page
(F-038's rule and its tests); highlights above `pageCount` and a `changed` book's hidden rows (F-010);
panel on the right in right-to-left books (F-010); no effect from single-page mode, zoom, fullscreen or a
turned page (the panel reads none of them).

No app fault found.
