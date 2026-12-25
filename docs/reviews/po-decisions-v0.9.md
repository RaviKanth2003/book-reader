# Product-owner decisions: v0.9 "Find my way" (Gate 1)

2026-12-20, product-owner agent (Fable), in the learner's place. Inputs: the four specs
(F-037 to F-040), their round-1 spec reviews (`spec-review-F-037.md` to `-F-040.md`), and the
learner's answer to every spec Question on 2026-12-20: **"accept all"** (each Question takes the
spec's own recommended answer). For F-038 Question 7 the learner was told "one colour, a darker one
so it's visible in every theme"; the colour is chosen below.

No decision here changes a ROADMAP decision (D1-D20), a hard rule or product-spec §6, and none adds
scope the learner did not ask for.

## Result

| Spec | Gate 1 | Status |
|---|---|---|
| F-040 Page number offset | passes | `ready` |
| F-037 Back after a jump | passes | `ready` |
| F-038 Page scrubber | passes | `ready` |
| F-039 Bookmarks | passes | `ready` |

"Dependencies are `ready` or `done`" holds along the chain: F-040 depends only on done features;
F-037 on F-040; F-038 on F-037 and F-040; F-039 on all three.

## Build order

**One team, one after the other: F-040 → F-037 → F-038 → F-039.** Confirmed.

| Step | Why here |
|---|---|
| 1. F-040 | Owns the one label source (`usePageLabels`, `loadLabelsWithOffset`) that the other three read; replaces the label copy in `navigation.tsx` before anyone else edits that file. Smallest of the four |
| 2. F-037 | Owns the one jump function (`jumpToPage`); its button takes its label from F-040's hook |
| 3. F-038 | Jumps through F-037, labels through F-040; ships with chapter and highlight marks only |
| 4. F-039 | Needs F-037 (jump), F-040 (labels, and the same `book-state.ts` / `ipc.ts` / preload) and F-038 (adds its marks to the bar) |

**Second team: none of the four.** Every one of them changes `features/navigation/navigation.tsx`
and the indicator row; F-040 and F-039 also share `book-state.ts`, `ipc.ts` and the preload; F-037's
button, F-038's bar and F-039's rows all need F-040's hook. A second team may only take work outside
v0.9 that stays away from `features/navigation/`, `book-state.ts`, `src/shared/ipc.ts`, the preload,
`lib/input-map.ts`, `lib/page-labels.ts` and `contents-panel/` (for example backlog fast-lane items).

## Questions (learner: "accept all")

| Spec | Question | Answer (the spec's recommendation) |
|---|---|---|
| F-037 | 1 Home/End are jumps? | No |
| F-037 | 2 Collapse a run of search steps? | No for now: one entry per change of spread |
| F-037 | 3 Forward after Back? | No |
| F-037 | 4 Mouse side button? | No |
| F-037 | 5 Cap | 50 entries |
| F-037 | 6 History saved? | No, memory only |
| F-038 | 1 Bar always visible? | No: hover or focus only |
| F-038 | 2 Jump after a pause in the drag? | No: only on release or `Enter` |
| F-038 | 3 Chapter level | The shallowest outline level with at least 2 page entries |
| F-038 | 4 Read the outline when the book opens? | Yes (the F-013 test changes are in "F-038" below) |
| F-038 | 5 Keyboard step | Chapter starts; 5% of the pages without chapters |
| F-038 | 6 A setting to hide it? | No |
| F-038 | 7 Dot colour | One colour: `--text` (see F-038 finding 2) |
| F-039 | 1 Where saved | `books\<key>.json` |
| F-039 | 2 Notice wording | "reading position and bookmarks" (changed once, in F-039) |
| F-039 | 3 Keys | `B` and `Ctrl+Shift+B` |
| F-039 | 4 Which page in a spread | The first in reading order; any shown page counts; `B` removes both |
| F-039 | 5 Export | No |
| F-039 | 6 Chapter or name in a row | No |
| F-039 | 7 Undo | No |
| F-040 | 1 Front matter | Lowercase roman numerals |
| F-040 | 2 Printed number above the PDF page | Refused in v0.9 |
| F-040 | 3 Books with labels | Control hidden |
| F-040 | 4 Which page on a spread | The lower PDF page |
| F-040 | 5 Limit | 999 |

## F-040 Page number offset

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | Build order contradicts F-037 (should) | F-040 goes first; F-037 gets `F-040` in `depends_on` and uses `usePageLabels` | Otherwise F-037 writes a sixth label loader that F-040 then deletes |
| 2 | `export.ts` is a fifth `loadPageLabels` caller and is not a hook (should) | Accept. A plain function `loadLabelsWithOffset(doc, offset, warn)` in `load-page-labels.ts`; `usePageLabels` and `exportHighlightsFlow` both call it; the export reads the offset from `openBookStore`. After F-040 nothing else calls `loadPageLabels` | Names the route so AC-4's export heading can be built without guessing |
| 3 | Offset on a `changed` book (should) | **Not** refused. The stored offset is not applied (load gives `0`); the control is offered as for any book without labels; "Set" behaves like `set-direction`: F-012 keeps the old file aside, starts a fresh one and saves the offset there. Added to AC-7 | The review said the other setters return early for `changed`; the code (`setDirection`, `startFreshIfChanged`) keeps aside and writes. One rule for every field of the file is calmer than a special refusal |
| 4 | No AC for panel input errors; the 999 limit (should) | New AC-8. One message for both: `Enter a whole number from <lo> to <PDF page>.` with `lo = max(1, PDF page − 999)`, from a pure `printedPageRange` | One text covers the too-high number and the cap; no second wording to learn |
| 5 | AC-6 holds six behaviours (should) | Split: AC-6 restart and refused calls; AC-7 read-only file, `changed` book, backup, relocate | A failing test then names what broke. 8 ACs, still one run |
| 6 | Where the offset lives; read-only feedback (should) | `openBookStore.pageOffset`, set from `book-state:load` and from the `setBookPageOffset` result. Read-only: the offset changes for the session, **no extra notice** | F-012's toast on open already says changes won't be saved; a second toast is noise. Same as the direction (F-021) |
| 7 | F-021 not in `depends_on` (nice) | Nothing to do: `F-021` is already in the list | - |
| 8 | "Lower page" in single-page mode and RTL (nice) | One sentence added; AC-1 also sets an offset in a right-to-left book | Removes doubt cheaply |
| PO | AC-1 and AC-4 named spreads that don't exist: `highlight-text.pdf` is shown as [1], [2, 3], [4] (D17: the cover is alone), not 1-2 and 3-4 (not in the review) | AC-1 now sets the offset on page 4 (`PDF page 4 is printed page 2`, still offset 2, so AC-3 and AC-4 keep their numbers); indicator texts `2 (4 of 4)`, `ii–1 (2–3 of 4)`, `i (1 of 4)`; after clearing, `2–3 of 4` | A tester could not have reached "spread 3-4" |
| PO | AC-4's link tooltip had no fixture with a link (`highlight-text.pdf` has none) | `links.pdf` with `pageOffset: 2` written before launch: the tooltip of the link to PDF page 3 uses the label `1` | Names a file that has the link |
| - | Notice texts and the offset (F-039 finding 10) | The four F-012 texts change once, in F-039, to "reading position and bookmarks". The offset and the direction are not named | They are view settings; listing every field makes the toast long |

## F-037 Back after a jump

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | Questions open (blocker) | Closed: "accept all" | Learner 2026-12-20 |
| 2 | Wrong fixture for the highlight case; targets not named (should) | Accept. AC-1 names every case: `outline.pdf` from page 2 to page 6 (Contents "Chapter 2 Orchid", search, go-to `3`), `links.pdf` 1 → 3, `highlight-text.pdf` 1 → 3 | A tester must not guess |
| 3 | Origin already on screen; duplicates (should) | **Back target = the newest origin that is not in the shown spread.** The button names it; Back goes there and removes it and every newer entry. No such entry: no button, key does nothing. Turning pages never changes the stack. An origin in the same spread as the top entry is not pushed twice | "Back" must always move me. A pure function of (stack, shown spread), so nothing happens on a page turn |
| 4 | AC-7 not testable (should) | Rewritten: the label part is cut to 11 characters (text at most 24), unit-tested with a 30-character label; a box check in a 640 × 480 window in the three themes | Numbers instead of "fits" |
| 5 | A `from` argument for F-038's drag (should) | **Not added.** `jumpToPage(page, source): boolean` (true when an origin was recorded) | F-038 never moves the page during a drag (its AC-4: `currentPage` stays until release), so the current page at release *is* the origin. An argument nobody passes is dead code |
| 6 | Contents row calls `followLink`: two entries? (should) | `followLink(target, source)`: `'link'` from the link layer, `'contents'` from the panel; `jumpTo` never calls `jumpToPage` itself. AC-1: each case adds exactly one entry | One click, one entry |
| 7 | `Alt+Left` is Chromium's own "back" (should) | Every `Alt+Left` and `Alt+Right` keydown in the main window is `preventDefault`ed, in every state (no history, no book, `modalOpen`, link question). AC-4 checks `defaultPrevented` and an unchanged URL | The window must never try to navigate |
| 8 | `Back to page Cover` reads oddly (nice) | Left as is | It is the label the reader sees in the indicator |
| 9 | Gate 2 list (nice) | Added as one section | So none of the three places is missed |
| 10 | Jump while loading (nice) | Edge case added: no open document, nothing recorded | Cheap clarity |
| - | Who adds `'scrubber'` and `'bookmark'` to the source union (F-039 finding 4) | **F-037 defines the whole union now**, all seven values | `source` only feeds the log and tests; two later edits to a shared type are worth less than two unused literals |
| - | Where the Back button sits next to F-039's ribbon | Back at the reading-start side of the indicator pill (left in LTR, right in RTL); F-039's ribbon at the reading-end side | "Back" lies where the earlier pages lie; the two never fight for one place |

## F-038 Page scrubber

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | One-shot `failNextOutline` is used up by the open-time read (blocker) | **The hook stays one-shot and no product rule changes.** F-038 reads the outline at open; Contents still retries an earlier failure when it opens (F-013's rule). The tests follow the real path. `F013_AC3_shimmerAfter300msAndNoBook`: **setup only** (fail the open-time read, wait for its log line, then the existing delay, recorder and panel open); every assertion stays byte for byte, and the 300 ms is still measured from a request made while the panel opens. `F013_AC4_unreadableOutlineShowsErrorAndLogsName`: setup (hook before the book opens, and again before Contents opens) and the log count goes from "exactly 1" to "exactly 1 after the book opened, exactly 2 after the panel's read"; every other assertion unchanged. F-013 AC-4's sentence becomes "each failed read writes one log line". F-038 AC-6 is rewritten to match | Two failed reads write two lines; the count is still exact, now proves one line per failed read and the retry, so it is stricter, not weaker. The alternatives were a count-based hook (same count change plus a hook change) or Contents not retrying on its first open (a product rule bent for a test). The spec-reviewer confirms at Gate 2 that no check is weaker |
| 2 | `--coral` dots fail 3:1 in Light and Sepia (blocker); Question 7 colour | **Dots are `--text` with a 1 px `--surface` ring.** Measured from `styles.css` over the 3 themes × 2 looks (lowest value): dot on track `--text`/`--border` 8.3:1; dot on its ring 11.8:1; ring on the filled part `--surface`/`--accent` 4.8:1. Also fixed: ticks (`--text-muted`) are 12 px tall so they pass beyond the track, where they are seen on `--bg` (5.2:1; on the track 4.3:1) even over the filled part (where they would be 1.1:1). AC-7 names every pair the unit test checks. No token added | Learner: "one colour, a darker one so it's visible in every theme". `--text` is the darkest token in Light and Sepia and the lightest in Dark, so it stands out in all. `--accent` was the other candidate but is the fill colour: a dot on the read part would vanish |
| 3 | F-013 AC-3 test moves more than one line (should) | Covered by decision 1 (the recorder still starts before the request it measures) | - |
| 4 | Names the old label API (should) | Labels come from F-040's `usePageLabels(doc)`; `F-040` added to `depends_on` | No sixth label loader |
| 5 | Who adds bookmark marks (should) | **F-039**, built after F-038: it adds the `'bookmark'` source, the flag and the test (F-039 AC-8). F-038 ships without | F-038 must not wait for or know about bookmarks |
| 6 | No position against F-040 (should) | Order written into the spec: third | - |
| 7 | `Escape` during a drag (should) | It is consumed: no panel or book closes | Same as the preview `Escape` in AC-5 |
| 8 | ACs carry many behaviours (nice) | Left at 7 ACs; the test plan asks for one test per sentence group | Splitting adds ids, not clarity |
| 9 | Separator (nice) | Stated once: ` · ` is U+00B7 with a space each side | Tests match the exact text |
| - | Room for F-037's Back button | AC-2 also holds with a Back button shown | The row now carries three things |

## F-039 Bookmarks

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | Questions open (blocker) | Closed: "accept all" | Learner 2026-12-20 |
| 2 | Read-only toast contradicts the notice list (blocker) | The AC-5 toast is dropped. One text: F-012's read-only toast in its new wording, once on open. The ribbon and row delete buttons are disabled with the title `Saved by a newer version of Book Reader`; `B` does nothing; file byte-identical | One state, one message; a disabled control cannot raise a second toast |
| 3 | Remove and sort rules for invalid and duplicate items (should) | Accept the reviewer's rule: removing takes every item of that page, valid or not; adding only when no valid item exists; invalid items keep their place. One AC-5 sentence | Otherwise a removed bookmark comes back |
| 4 | Who adds `'bookmark'` to F-037's union (should) | F-037 (see above); F-039 only passes it | - |
| 5 | "a window narrow enough" (should) | 800 × 900 window (single page, F-003 AC-7), widened to 1600 × 900 | Reproducible |
| 6 | Row label under an offset not exact (should) | `1 · page 2` (`two-pages.pdf`, `pageOffset: 1`: labels `i`, `1`) | From F-040 AC-2 and AC-4 |
| 7 | Loading missing from the key rules (should) | AC-3: while loading `B` does nothing and is not queued; `Ctrl+Shift+B` opens the panel in its loading look | A press must never land later by surprise |
| 8 | AC-1 and AC-2 carry many behaviours (should) | Kept; the test plan asks for one test per sentence group | Same as F-038 |
| 9 | Backlog line not tagged (nice) | Tagged now (`docs/backlog.md`) | - |
| 10 | Notice wording leaves out the offset (nice) | See F-040: "reading position and bookmarks", changed once here | - |
| 11 | Held `B` wording (nice) | "a `keydown` with `repeat: true` is ignored" | - |
| - | Bookmark marks on the bar | New AC-8, owned by F-039: flag above the track in `--accent` (4.4:1 or more on `--bg`), `F-038` added to `depends_on` | Decision F-038 #5 |
| - | Ribbon place | Reading-end side of the indicator pill (F-037's Back takes the reading-start side) | Decision under F-037 |

## F-040 Gate 2 (product acceptance, 2026-12-20)

**Accept.** Merged as `549d355`.

| Checked | Result |
|---|---|
| User story (one number per book; indicator, go-to, panel and export use the printed numbers) | Met: AC-1 to AC-8 each have a passing test (`check-ac F-040`); AC-3 proves "see page 212" style jumps by label first (D19) in both directions |
| Code review | `code-review-F-040.md` round 1: APPROVED, 0 blocking, 2 non-blocking |
| Tests | Unit 1257/1257; the feature's 10 e2e specs, 102 tests, passed in the workflow. The full e2e was skipped at the merge by the learner ("no need for e2e since it all already ran in the workflow"); it runs at the v0.9 release gate |
| Click-through | Not walked yet. One F-040 line added to `docs/click-through.md` (v0.9) for the advisor's pass; not a condition of this acceptance, as for earlier features |
| Rules kept | D16 (the saved position is still the PDF page), D19 (no two labels equal), D10 (log has a short key only), no `schemaVersion` bump |

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | AC-6 says sender and extra-argument refusals log one line; the Data section asks for `setDirection`'s handler pattern, which logs none (review finding 1) | **Fix the spec, no code change.** AC-6's log line covers the module's value refusals (offset, book key). Sender and argument-count refusals reject and write nothing, silently. F-040 Decisions 10; backlog line closed | The contradiction was mine at Gate 1. Every handler in `src/main/ipc/` rejects a wrong sender silently; one handler logging alone would be a second pattern, and logging it everywhere is new scope nobody asked for. The reader loses nothing: the call is still refused and tested (`F040_AC6_handlerRefusesSenderAndExtraArgument`). Advice taken: the code-reviewer's finding, which gave both options and showed the code follows the plan and the existing pattern |
| 2 | The offset control can show for a moment on a book with real labels (review finding 2) | Stays a fast-lane fix in the backlog; does not hold acceptance | Harmless: an offset saved then is ignored (AC-5) |

**Older specs brought up to date (job 6).** No rule changed by accident; each note says "changed by F-040, 2026-12-20".

| Spec | What now reads true |
|---|---|
| F-004 Navigation | Indicator and go-to rule: a saved page offset counts as labels (the "printed page number" message too); labels come through `usePageLabels`; the go-to panel holds the offset control |
| F-010 Highlights panel | Row text with an offset (`1 · page 3`) |
| F-013 Contents | A row's page label follows the offset |
| F-017 Export | Heading with an offset; labels loaded by `loadLabelsWithOffset` |
| F-025 Links | Tooltip "Go to page <offset label>" |
| F-012 Reading progress | `books\<key>.json` has `pageOffset` (default 0; a fresh file holds `pageOffset: 0`, the one older test the tester updated, `e2e/recent.spec.ts`) |
| F-021, F-030, F-031 | Nothing to change: direction rules are untouched; relocate and backup copy the whole file, and F-031's allowed-names list is the same |

## F-037 Gate 2 (product acceptance, 2026-12-21)

**Accept.** Merged as `e177042`.

| Checked | Result |
|---|---|
| User story (one Back returns me to the page I came from, for a link, a Contents row, a search hit, go-to and a highlight row) | Met: AC-1 to AC-7 each have a passing test (`check-ac F-037`); AC-1 proves one entry per click for all five sources, AC-2 the walk back over three jumps |
| Code review | `code-review-F-037.md` round 1: APPROVED, 0 blocking, 2 non-blocking (two comments; both tidied on the branch in `fdfd165` before the merge) |
| Tests | Unit 1272/1272; 8 e2e specs, 82 tests, passed in the workflow. No full e2e on the branch: since the learner's rule of 2026-12-21 it runs once at the end of the merge wave, on F-050. `F037_AC4_backKeyRules` failed once under load at the merge (passed alone 3/3): backlog fast lane, a test wait, not a product fault |
| Click-through | Not walked yet. Two F-037 lines added to `docs/click-through.md` (v0.9) for the advisor's pass; not a condition of this acceptance, as for earlier features |
| Rules kept | D16 (the history holds page numbers), D10 (the log line `[jump] origin clamped` holds no label or title), Chromium's own `Alt+Left` / `Alt+Right` history keys never act, no IPC, no saved data, no network |

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | AC-5 said "I return to the library and open the same book again, then the history is empty". The tester found that choosing the open book returns `'unchanged'` (F-001 AC-6: it opens nothing), so the history stays; the test asserts the `Ctrl+L` way back keeps `[2]` | **Fix the spec, no code change** (F-037 Decision 12): the library over the same open book keeps the history; closing the book or opening another clears it | The wording was mine at Gate 1 and described something that cannot happen. From the reader's side the built behaviour is the better one: a look at the library is not a new book, and the story is "never costs me my place". Not a rule changed by accident: F-001 AC-6 is older and unchanged. One missing test step (the card click) goes to the fast lane |
| 2 | Plan Spec problems 1 to 3 (always-on key listener; key inert under the library; `modalOpen` followed literally) | Accepted as built; written into the spec (Decisions 13, 14) | Each follows an AC literally (AC-4 "with no book open", AC-5 "library"); none changes what the reader sees |
| 3 | The spec expected F-004's AC wording and `F004_AC1_keysLtr` to need an `Alt+Left` exception | Not needed: `keyToAction` is unchanged and Back has its own `decideBackKey`. Only the Input map row is added | No older test or AC changed; smaller |
| 4 | Review findings 1 and 2 (comments) | Closed: fixed before the merge | - |
| 5 | Flaky `F037_AC4_backKeyRules` under load (git-keeper's backlog line) | Stays fast lane; does not hold acceptance | It failed only while another full e2e ran beside it (the "one full e2e at a time" rule explains it); alone it passes |

**Older specs brought up to date (job 6).** No rule changed by accident; each note says "changed by F-037, 2026-12-21".

| Spec | What now reads true |
|---|---|
| F-004 Navigation | Input map: the `Alt+Left` row and the "reserved" note for `Alt+Right`; go-to-page is a jump (`jumpToPage(page, 'goto')`); the indicator row holds the Back button |
| `docs/releases/v0.2.md` | "Input map additions": the `Alt+Left` row |
| F-001 Open a book | The test hook list names `getJumpHistory()`; AC-6 "choosing the open book changes nothing" also keeps the jump history |
| F-010 Highlights panel | A row click is a jump through `jumpToPage(page, 'highlight')` |
| F-013 Contents | A page row goes through `followLink(target, 'contents')`: one entry per click |
| F-014 Search | Going to a match on another spread is a jump (`'search'`), one entry per change of spread |
| F-025 Links | An internal link goes through `followLink(target, 'link')` → `jumpToPage`; web links record nothing |
| F-011 Library | The library over an open book hides the Back button and stops `Alt+Left`; the history is kept |
| F-038, F-039, F-041, F-042, F-045, F-047, F-049, F-051 (not built yet) | Checked, nothing to change: they name `jumpToPage(page, source)` in `features/navigation/jump.ts`, the seven sources, `getJumpHistory()` and `Alt+Left` as built. F-040: its Back-label promise holds (AC-7 with `pageOffset: 2`) |

## F-038 after the plan and the tests (2026-12-23)

Open spec questions from the plan ("Spec problems" 1 to 3) and the tester, decided before the build.
The spec stays `ready`. No advice asked: each answer follows from the user story or from an AC that
already stands. Failing tests read: commit `4db17ee`.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Tester: AC-1 says `java precisely.pdf` has "1 outline entry: no chapter level", but its one root entry ("Table of Contents", page 3) has 24 page entries below it, the first on page 4. The Chapters rule gives it chapters | **The rule stands; AC-1 changes.** The book has chapters from page 4. AC-1 now says: `1 of 119` and `2–3 of 119` before the first chapter, and a chapter part at [4, 5] (text ends with ` · 4–5 of 119`). F-038 Decision 10 | The mistake was mine at Gate 1: I read the fixtures table's "1" (root entries) as the whole outline. The rule's own words ("one root Contents entry uses the level below") were written for exactly this shape, and the story is "how much of the chapter is left": a reader of this book has 24 real chapters. Bending the rule to keep a wrong sentence would take them away |
| 2 | Plan 2: "the shown spread's first page (`currentPage`, D16)" is two different things; `currentPage` can be the spread's second page (go-to `xii` gives 13 in spread 12–13) | **The lowest page of the shown spread** decides the chapter, in both directions; pages left count from the highest page. The position mark and `aria-valuenow` keep `currentPage` (AC-3, AC-5). Decision 11 | The indicator describes what is on screen. With `currentPage` the chapter name could differ for the same two pages depending on how the reader got there, and could contradict the "pages left" beside it. D16 is untouched: the position is still a page number |
| 3 | Plan 3: what `→` / `←` do with no further chapter start in that direction | **The preview stays where it is.** No wrap, no step to page 1 or the last page. Decision 13 | The calmer option: a key that sometimes means "next chapter" and sometimes "end of book" surprises; `Home` and `End` already give the ends |
| 4 | Plan 1: more older tests change than the spec listed | **Accepted as proposed** and listed in the spec. `F040_AC5_booksWithLabelsIgnoreOffset` asserts the new whole text on `outline.pdf`. The two F-004 AC-6 tests assert the same strings, byte for byte, on the page part (`indicator-page`, `expectPageText`). F-004 and F-040 wording follows at Gate 2. Decision 12 | F-004 owns the page part and it is unchanged, so nothing F-004 promises is checked less. The chapter titles of the real books are not in `FIXTURES.md`, so a whole-text assertion there would pin text nobody specified. The spec-reviewer confirms at Gate 2 that no check is weaker |

**Tests against these decisions** (read, not run):

| Test | Matches? |
|---|---|
| `scrubber.test.ts` `F038_AC1_chaptersAndProgressText` | Yes: one root level, lowest page for the chapter, highest for pages left (`spread(5, 4)`) |
| `scrubber.test.ts` `F038_AC5_stepPreviewAndKeys` | Yes: `→` at 8, `←` at 2 and at 1 stay |
| `page-offset.spec.ts`, `navigation.spec.ts`, `helpers/navigation.ts` | Yes: as decision 4 |
| `scrubber.spec.ts` `F038_AC1_indicatorPerSpread` | Passes as written (pages 1 and 2–3 of `java precisely.pdf`), but **one check is missing**: at [4, 5] the page part is `4–5 of 119` and the whole text ends with ` · 4–5 of 119` (longer than the page part). Its comment "Books without a chapter level" should name only the buffalo book. For the tester |

**Plan lines that no longer hold:** §5 `F038_AC1_indicatorPerSpread` "unchanged books" counts
`java precisely.pdf` (it is unchanged only on pages 1–3). The three "Spec problems" are closed as
proposed; nothing else in the plan moves.

## F-038 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Merged as `8f8ca0d`.

| Checked | Result |
|---|---|
| User story (a bar with my place, the chapters and my highlights; the indicator says how much of the chapter is left; move far in one gesture) | Met: AC-1 to AC-7 each have a passing test (`check-ac F-038`, 7 of 7). AC-1 proves the chapter part per spread, AC-3 the marks in both directions, AC-4 one jump on release with one Back entry and no page render on the way |
| Code review | `code-review-F-038.md`: three rounds, every blocker a test gap, **no defect found in the product code**; after round 3 the last gap (hide delay limited from both sides) was closed and the main session approved (the two fix rounds were used up). Mutation checks: each broken rule now fails its own test |
| Tests | Unit 1,352; feature and neighbour e2e 62/62. **Full e2e of the merge wave, on this code (F-045 and F-038 together):** 459 of 461 ordinary tests with two workers; 29 of 29 timing tests alone; the 5 `@package` tests left out. The 2 failures are not the scrubber: `F031_AC1_backsUpEverything` passed alone 3/3 (backlog, fast lane); `F014_AC4` on `javabook.pdf` passed alone, failed once more in a 3-times run, then passed 16 of 16, and its first search result takes about 0.37 s with and without the scrubber (it now runs `@serial`; backlog, watch) |
| Older tests | Five changed, as listed in the spec. Read by me against the spec lines: none checks less (`F013_AC4` is stricter: exactly 1 line, then exactly 2). The spec promised a spec-reviewer confirmation; none was run, the code review's "no test weakened" in each round and this reading stand in for it |
| Click-through | Not walked yet. Three F-038 lines added to `docs/click-through.md` (v0.9): the indicator, the bar, and "judge in use"; not a condition of this acceptance, as for earlier features |
| Rules kept | D16 (the bar counts pages; position is `currentPage`), D20 (no bar on the Library), D10 (no log line of its own), F-033 AC-4 (no token added), no saved data, no IPC, nothing in `src/main` |

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Builder's deviation: the plan gave the indicator row pointer events always; as built the row takes them only while the bar is in it (more than one spread, Library closed) | **Accepted as built**; written into the spec (Decision 14) and F-004 | The smaller, calmer option: where there is no bar (a one-spread book, the Library) the row behaves exactly as before F-038, so nothing can be caught by an empty strip. Nothing the reader was promised is lost: the row needs the pointer only to show the bar. The page area ends above the row (`bottom-12`), so the row never covers page content either way |
| 2 | Review round 1, non-blocking 1: a pointer brushing over and off the **focused** bar drops the keyboard preview, though AC-5 says only moving focus away (or `Escape`) drops it | Does not hold acceptance; **fast-lane fix**, failing test first | A rule bent by accident is fixed, not documented away. It is rare (keyboard and pointer on the bar at once) and costs one key press |
| 3 | Non-blocking 2 and 3: no test for "never shown while a book loads"; `F038_AC6_highlightsLoadFails` failed once in a modified copy | Backlog: a test line (fast lane) and a watch line | Tests only; the product behaves as specified |
| 4 | The 2 full-e2e failures | Do not hold acceptance | Neither test touches the bar, both pass alone, and the search time is the same with and without the scrubber |
| 5 | F-045's acceptance waited for this full e2e | **Closed: it stands.** No failure names the peek; noted in `po-decisions-v0.10.md` and the ROADMAP line | The condition I set on 2026-12-23 is met |

**Older specs brought up to date (job 6).** No rule changed by accident; each note says "changed by F-038, 2026-12-25".

| Spec | What now reads true |
|---|---|
| F-038 | `done (review)`; the row's pointer rule as built (Decision 14); the Gate 2 list marked done |
| F-004 Navigation | Input map: the two scrubber rows; the indicator row holds the bar; AC-6 and "Indicator format": the exact text is the **page part**, with the chapter part in front in a book with chapters |
| F-013 Contents | The outline is read when the book opens, once, shared with the panel; AC-4: one log line per failed read; test plan rows for AC-3 and AC-4 |
| F-040 Page number offset | AC-5: `outline.pdf` at page 4 reads with its chapter part |
| F-037, F-039, F-041, F-045, F-048 | Checked, nothing to change: `'scrubber'` is one of F-037's jump sources as built; F-039 and F-048 name `scrubberMarks`, `chapterList` and `chapterAt` as built |

**Backlog lines added:** the spec's Out items, the fast-lane fix of row 2, the two test lines of row 3, and the `F014_AC4` watch line.

## F-039 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Merged as `3e90db1`, built in `main`. One condition is still open: the full e2e suite
has not run on this code. **Changed 2026-12-25 (learner rule: the full e2e no longer runs once per
merge wave; the learner says when it runs, after many features, and before it the suites must hold
every new feature's tests):** the run is no longer "at the end of this merge wave, on the F-047
branch"; the condition waits for the learner's next full run. A failure there that names bookmarks,
the books file, the side panel or the scrubber marks reopens this acceptance; any other failure does
not. F-039's tests are in the suites (`check-ac F-039`, 8 of 8).

| Checked | Result |
|---|---|
| User story (mark a page without highlighting, see the marked pages in a list, jump back with a click) | Met: AC-1 to AC-8 each have a passing test (`check-ac F-039`, 8 of 8). AC-1 proves `B` and the ribbon in both directions, single-page mode, a scanned book and after a restart; AC-2 the list in page order with F-040's labels and the jump with F-037's Back; AC-6 that relocate and backup carry them |
| Code review | `code-review-F-039.md`: approved in round 1, 0 blocking, 3 non-blocking (rows 1, 3 and 4 below). 7 breaks of the rules each failed the expected test; the one new IPC channel checks its sender and every argument; no path, title or label is logged (D10) |
| Tests | Unit 1,362; the feature's and its neighbours' e2e 123/123 (11 specs). **Full e2e: not yet run**, waits for the learner's next full run, see above |
| Older tests | Changed only by the tester (`22943d3`, `fc9d332`): the new field and the new toast wording; the review found none loosened |
| Click-through | Not walked yet. Three F-039 lines added to `docs/click-through.md` (v0.9): bookmarks, the scrubber flag's look, and "judge in use"; not a condition of this acceptance, as for earlier features |
| Rules kept | D16 (a bookmark is a PDF page number), D1 (local only), D4 (a `changed` book's file is kept aside, never deleted), D10, F-033 AC-4 (no token added), no `schemaVersion` bump (a new field with a default) |

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | The scrubber flag is a plain 8 × 8 px `--accent` square, drawn over the pill's lower padding near the middle of the bar (review finding 3; plan, Spec problems 2) | **Accepted as built**; written into the spec (Decision 13) and F-038. **Fast-lane follow-up:** a notched flag shape in the same 8 × 8 box, with a test that no flag covers the indicator's text. Its look is a click-through line | It meets AC-8 (size, place, colour, 3:1 on `--bg`) and already differs from the other marks in shape, colour and place (chapter: a thin muted line; highlight: a 4 px dot on the track), so colour is not the only cue. Hiding it under the pill would lose the bookmarks in the middle of every book, which is worse than a square on the padding. The spec's word is "flag", so the notch makes the spec true rather than adding anything; the app was not run for this acceptance (a build pipeline was running), so the look is judged in the click-through, not here |
| 2 | In a window under 900 px, choosing a bookmark row closes the panel; the spec was silent | **Accepted as built**; written into the spec (UI "Narrow window", Decision 14). **Fast-lane test** (none pins it today) | The learner already decided this for side panels (ADV-07, accepted 2026-11-26: "below ~900 px the side panel lies over the page and closes after a chapter is chosen"). A bookmark row is the same act as a Contents row: under 900 px the panel covers the page the reader just asked for. Removing a row keeps the panel open |
| 3 | `bookmarks` is optional in `BookStateLoadResult` though the spec has it required, only so two older test files compile (review finding 1) | **The spec stands; fast-lane fix as the review proposes:** the tester adds `bookmarks: []` in `book-opener.test.ts` and `start-reopen.test.ts`, then the builder makes the field required and drops the `?? []` fallback and its comment | A rule bent by accident is fixed, not documented away. Nothing is wrong for the reader today (main always sends the field), so it does not hold acceptance; required, the compiler notices if main ever leaves it out |
| 4 | The spec's Gate 2 document updates were still to do (review finding 2) | **Done today**, table below | My job |
| 5 | Plan, Spec problems 3: a valid `setBookmarks` call from page script while the link question is open does save, though the spec's Gate 2 list said "change nothing" | **Accepted as built**; the Gate 2 line reworded (Decision 15) | AC-7 lists everything main refuses and has no such check, and `book-state:set-direction` behaves the same. What the reader can do is covered: AC-4 makes `B` and `Ctrl+Shift+B` do nothing while the question is open. F-028's promise holds: the question stays open with the same address and nothing is opened |
| 6 | Plan, Spec problems 1: `setBookStateLoadDelay` delays only the store's adoption of the load, not the IPC | **Accepted as built**; noted under Test hooks | Delaying the IPC would delay the whole book, so the state could never be seen. Outside tests the loading state lasts 0 ms; the open flow is unchanged |
| 7 | Review note on AC-4: `Ctrl+Shift+B` over the library is covered by a unit test only | Backlog, fast lane, tests only (with row 2's test) | The product behaves as specified |

**Older specs brought up to date (job 6).** No rule changed by accident except row 3, which is a
backlog fix. Each note says "changed by F-039, 2026-12-25".

| Spec | What now reads true |
|---|---|
| F-039 | `done (review)`; Gate 2 decisions 13 to 16; the flag as built; the narrow-window rule; the Gate 2 list marked done |
| `docs/releases/v0.2.md` | "Input map additions": the `B` and `Ctrl+Shift+B` rows |
| `docs/releases/v0.3.md` | `books\<key>.json` table: the `bookmarks` row; a `changed` book's bookmarks aren't used; "Later fields without a bump"; "Side panels": `'bookmarks'` |
| F-004 Navigation | Input map: the two rows, with what differs right to left; Out: bookmarks are F-039 |
| F-012 Reading progress | AC-4 and the notice table: the four toasts as F-039 worded them ("reading position and bookmarks") |
| F-010 Highlights panel, F-013 Contents | `sidePanel` has a fourth value, `'bookmarks'` |
| F-038 Page scrubber | The bar draws the `bookmark` marks; the flag as built |
| F-028, F-030, F-031, F-037, F-040, F-049 | Checked, nothing to change: F-028 AC-3 says "every preload function"; F-030 and F-031 move and copy the whole `books\` file; F-037 names the `'bookmark'` source as built; F-049 already lists `'bookmarks'` |
| F-047 | Not touched: its own Gate 2 list re-points F-039's Out line "Next/previous bookmark keys" |

**Backlog lines added:** the fast-lane fix of row 3, the flag shape and its test (row 1), the two
tests of rows 2 and 7, and the spec's Out items. The 2026-11-20 "Bookmarks" line is marked done.

## Questions left for the learner

None.

## Proposals for the learner (not in any spec)

- Collapse a run of search steps into one Back entry (F-037 Question 2, "yes later"): judge after
  using v0.9.
- A chapter title in a bookmark row once F-038 exists (F-039 Question 6).
