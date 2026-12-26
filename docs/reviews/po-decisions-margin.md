# Product-owner decisions: scope closed, v0.12 Margin, v0.13 Additional

Date: 2026-12-25. Files written: `ROADMAP.md` (build schedule, v0.10 and v0.11 notes, v0.12, v0.13),
`docs/design/margin/plan.md`, `docs/features/F-058-margin-look-preview.md`,
`F-059-bottom-bar.md`, `F-060-shelf-rows-of-spines.md` (all `draft`), and the `release:` line of ten
moved specs. Read: `docs/design/margin/*.md`, the ROADMAP decisions and releases,
`docs/accepted-gaps.md`, and the code only for dependencies (`app.tsx`, `src/shared/themes.ts`,
`src/shared/ipc.ts`, the file lists of `features/`). Nothing was built, run or installed. No advice
was asked yet: see "Advice needed".

## The learner's words (2026-12-25)
"after this version. I'm good with the features. Put the remaining in the Additional and make it
another version. after the current version we'll be working migrating the UI. so prepare the migration
features. Yes I'm good with the UI design."

## Decisions
| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | What is "this version"? | What is being built: F-041, F-048, F-049. After them no new feature starts | Main session's reading of "after this version. I'm good with the features" |
| 2 | What are "the remaining"? | F-042, F-044, F-046, F-051, F-055, F-056, F-057, and the parked F-034, F-053, F-054, F-015. All kept, none deleted | "Put the remaining in the Additional" |
| 3 | Version names | **v0.12 Margin** (the UI), then **v0.13 Additional**. The old v0.12 "Beyond the app" (F-055, F-056, F-057) is now part of v0.13 | "make it another version"; the UI comes first: "after the current version we'll be working migrating the UI" |
| 4 | The current version's name | Not renamed: v0.9, v0.10 and v0.11 keep their sections and close as built | Less rewriting; the built features keep their history |
| 5 | Status of the seven moved `ready` specs | Left `ready`; ROADMAP says each needs a Margin revision and a new Gate 1 before its build | Their rules (data, keys, limits) stand; only the layout part is out of date, and what it becomes depends on the migration |
| 6 | Order inside Additional | F-051; F-042; F-055 → F-056 → F-057; F-044 → F-046 last and alone | The earlier build orders, minus what the migration now provides (menu component, Notebook screen) |
| 7 | How many migration features? | **11** (F-058 to F-068), in 8 steps on two teams. 10 if the clean-out fits into the switch; 12 if the View menu must leave the rail feature | The builder's 9, plus the Settings and Notebook screens it did not count, plus the clean-out split from the switch so each fits one run |
| 8 | View menu: own feature? | Merged into the rail (F-061) | It is S and has no place to hang until the rail exists |
| 9 | Panels | Split from the rail into F-063, together with the one Search panel | The rail was L and the likeliest to grow; the panels are where F-048 and F-049 are converted |
| 10 | Spines before the record | F-060 spines, then F-062 record | Spines can run beside the bottom bar and the record beside the rail: two pairs instead of one. Until the record, a click opens the book as today |
| 11 | What do spines show without F-056? | Two states: never opened (40 px, no band) and opened (width by page count, band by pages read). No Finished | Finished is set by hand in F-056; "Reading" is simply "has a saved position" |
| 12 | Which data do spines need? | Page and page count for every scanned book with a saved position: F-060 adds them to the scan | Today only Recent (12 books) carries them; the estimate left this to F-056 |
| 13 | Title search in the Library header | With F-056 in v0.13, not in the migration | It shares a line and its "nothing left" sentences with the status tabs; the learner closed the feature scope |
| 14 | Contents in the book record | Not built | `screens.md` question 6: "only if the builder sizes it S"; the builder sized it M |
| 15 | Fullscreen (F-041) | Converted in two places: the bar steps back in F-059, the rail in F-061 | It is built for the toolbar now and must keep working at every step |
| 16 | F-049's search list | Converted in F-063: field and results in one panel | Built as specified now; the estimate's "change first" is no longer possible without new scope in the current version |
| 17 | Preview | `Margin (preview)` is a third look until F-067; Classic stays the default | Main session's brief; the app stays usable at every step |
| 18 | Tests during the migration | Classic tests untouched until F-067; one Margin spec file and one regression case a feature; colours by one unit test over three themes; no full e2e before F-067 | "honestly these are taking way too much time"; `docs/accepted-gaps.md` |
| 19 | Margin notes | One feature for showing (F-065), one for writing (F-066); F-065 starts with a trial on a crowded spread | The riskiest part: page size changes while reading |
| 20 | How many full specs now? | Three: F-058, F-059, F-060 | Main session's brief: the later ones depend on how these turn out |
| 21 | Texture | A, cloth spines, built in F-060 | "Good with the UI design" covers the recommended texture |
| 22 | F-034 | Listed in Additional as parked; it falls away if question 1 is answered yes | Nothing is deleted without the learner |

## Decisions for the learner

Only these are yours. Each has my recommendation; "accept" takes all five.

**1. Remove the Classic and Japanese looks at the final switch (F-067, F-068)?**
Recommended: **yes.** From F-067 Margin is the only look and the Look choice leaves Settings; F-068
deletes the old code, the Japanese art and the Nunito font. F-034 (Japanese look, step 2) is then
dropped. Tests that only check the old looks or the toolbar go with them; every test of behaviour is
moved to Margin, and I sign the list. Why: Margin changes the layout, so keeping three looks means
three versions of every screen to build and test. What you lose: the look you use today, and the
Japanese look you asked for on 2026-11-29.

**2. D14, new wording** (applies from F-067; from F-058 the new font ships beside Nunito):

> | D14 | Look | **Changed 2026-12-25 (learner: "Yes I'm good with the UI design"):** Margin, a book on a desk: ink on paper, square 4 px corners, hairlines, no shadows; colour only on the book spines and the highlights. One look in three themes (Light, Sepia, Dark). UI font Atkinson Hyperlegible Next, numbers in Atkinson Hyperlegible Mono (both OFL-1.1, bundled, work offline). Until v0.12's switch (F-067) Classic stays the default and Margin is a preview. Was: friendly and colorful, UI font Nunito, looks Classic and Japanese (F-033) | Calmer and more of a "serious tool" than before; the Library shows spines, a cover only in the book record |

Recommended: **accept.**

**3. D18, new wording** (applies from F-067):

> | D18 | Commands | **Changed 2026-12-25 (learner, Margin):** a rail on the left (Library, Notebook; with a book open Search, Contents, Highlights, Bookmarks, Margin notes, View; Settings at the foot) and a bar under the pages (page arrows, Back, chapter, page numbers). A file is opened from the Library header, with `Ctrl+O` or by dropping it. No native Windows menu bar, so Electron's default Reload and DevTools menu entries never ship. Was: a toolbar (Open, reading direction, settings) | Shortcuts are handled by the app itself, not by menu accelerators. Rail buttons are icons; their names show on hover and focus |

Recommended: **accept.**

**4. D20, one sentence.** "While the Library covers the reading area the toolbar hides Search,
Contents, Highlights, zoom, reading direction and the book title (F-011 AC-3)" becomes:

> While the Library covers the reading area the rail hides its reader buttons (Search, Contents, Highlights, Bookmarks, Margin notes, View) and the bar is hidden with the reading view; `Back to <title>` is first in the Library header (F-011 AC-3, F-061).

Recommended: **accept.**

**5. Product spec, principle 5.** "Friendly and colorful. Warm, playful styling around the pages; the
pages themselves stay easy to read." no longer describes Margin. Proposed:

> 5. **Calm and friendly.** A book on a desk: quiet ink-on-paper styling around the pages, colour only on the book spines and my highlights; the pages themselves stay easy to read.

Recommended: **accept.**

Not asked now, comes at F-067: the one full e2e run and the release gate (the packaged smoke test
opens visible windows).

## Proposals for the learner
None. Nothing was added that the design or the learner did not ask for.

## Advice needed
- `spec-reviewer`: review F-058, F-059, F-060 against the Gate 1 list and `docs/design/margin/`.
- `planner`: F-058: exact font packages and versions, and whether the Mono family has a maintained
  Fontsource package. F-060: what reading page and page count for every scanned book costs at each
  scan. F-061: does the rail with the View menu fit one run?
- `code-reviewer`: after F-041 merges, does its "controls shown" rule take the look, so F-059 can
  switch the bar? Is adding `page` and `pageCount` to `LibraryBook` safe for the scan's rules?
- Main session (agent system, not mine): a Margin part in the `ui-design` skill before F-058 builds.
  (`docs/design/margin/README.md` now names `plan.md`: one line changed by the product owner.)

## Spec review round 1: decisions (2026-12-25)

Review: `docs/reviews/spec-review-margin-1.md` (F-058: 4 blockers, 3 should; F-059: 4 and 4; F-060: 5
and 6). Its four answers stand in for the planner's and code-reviewer's advice asked above. Every
finding is accepted; all are applied to the three specs and to `docs/design/margin/plan.md`.

| # | Spec, finding | Decision | Reason |
|---|---|---|---|
| R1 | F-058, 1: `themes.test.ts` must change | Accept. The spec names it under "Tests that change": it learns the third look, no Classic or Japanese expectation changes; look order and the help sentence stay | Without it the run stops at the first unit test; this is extending a test, not weakening one |
| R2 | F-058, 2: tokens left to guess | Accept the rows. Proposed cells confirmed: Dark main-button hover `#FFFFFF`; soft fill `#ECEDEA`, `#E8DDC1`, `#262626`; warning `#8A5A00` in Sepia, `#F2B84B` in Dark. **Changed:** the scrim is ink (`#14171A66`, `#2B241666`, `#00000099`), not Classic's violet. Success and coral keep Classic's values; coral until F-063 | Checked with the WCAG formula: text on soft fill 5.38 to 15.31; disabled text 4.93 to 5.32; warning 5.93 and 4.94 on paper, 11.73 in Dark; danger 7.69 to 10.4; control borders 3.09 to 3.33. A violet veil does not belong on an ink design |
| R3 | F-058, 2: warning on the desk | Added rule: warning and danger text only on paper; on the desk icons only | Warning is 4.09 (Light) and 3.76 (Sepia) on the desk: under 4.5 |
| R4 | F-058, 3: read-only settings | Accept: the Look group stays usable, session only | That is what the app and its test do today |
| R5 | F-058, 4: open questions | Closed: variable packages `5.3.1` for both fonts; Sepia control border `#7D7052`; Margin adds its own tokens in its own blocks | Review answer 1; drawings |
| R6 | F-058, 5 and 6: choice groups, `Dismiss` | Accept both | Search site is a native select; one name keeps the helpers working in both looks |
| R7 | F-058, 7: two themes in e2e | Accept: Light only, plus one Dark check of the focus ring | The unit token table covers colours; the ring has its own Dark colour |
| R8 | F-059, 1: no chapter on page 1 | Accept: AC-1 at page 2, with the chapter line's words; "before the first chapter" under States | The AC could not pass |
| R9 | F-059, 2: `Back to page i` | Accept; the sentence about the track's length is dropped | Back shows labels (D16) |
| R10 | F-059, 3: marks at rest | Accept: the line is muted, marks keep their colours | The colours are the point of the marks |
| R11 | F-059, 4: eight ACs, questions | Accept: Back merged into go-to (7 ACs); questions closed as recommended | `docs/process.md` section 3 |
| R12 | F-059, 5: fullscreen | Accept: no new rule, a markup change; e2e only | Review answer 2 |
| R13 | F-059, 6 to 8: narrow panel, `styles.css`, one pixel column | Accept all three | True of today's code |
| R14 | Time savers 2 and 3 (Classic re-checks, second theme) | Accept in all three specs | The existing suite already runs in Classic |
| R15 | Time saver 5: OCR chip e2e | Accept: the chip stays in scope, is looked at in the click-through, and is proposed as an accepted gap | Worst case is a chip a few pixels low; no data at risk |
| R16 | F-060, 1: unreadable books | Accept: in Margin a failed title read sets the reason, with today's words | Else `corrupt.pdf` would look like a healthy book: a reader meets that in normal use |
| R17 | F-060, 2: which row | Accept: the longest library folder path that holds the book | One answer, no scan change |
| R18 | F-060, 3: header and tabs | Accept: the tabs stay in the header; the heading `Library` comes with F-061 | Both claimed one place |
| R19 | F-060, 4: loading | Accept the narrower rule | Spines must not blink into blanks at every visit |
| R20 | F-060, 5: size | Accept: `Show all <n>` moves to F-062 (a row wraps until then); AC-6 and AC-7 merged; Classic check dropped; 7 ACs. If the planner still finds it too large, the blanks and the empty-shelf drawing also move to F-062 | "honestly these are taking way too much time"; nothing the reader needs is hidden: every book stays visible |
| R21 | F-060, 5: open questions | Closed: width rule kept; remove and relocate as on today's Recent card; `Remove folder` a quiet icon button; scan as in review answer 3 | Measured: 221 to 263 ms for 5,000 scanned and 500 opened books |
| R22 | F-060, 6: 30 copies | Moved with `Show all` to F-062's outline: 40 books | 30 are exactly two lines at 900 px |
| R23 | F-060, 7: thin spines | Accept: one title line under 32 px | Two 16 px lines do not fit |
| R24 | F-060, 8 and 9: read-only, first focus | Accept both | As today (ADV-12) |
| R25 | F-060, 10: band colours | Accept the four from the drawings; **confirmed** the proposed `#836A4F` for `#6B4E2E` | White on the bands: 5.93, 6.12, 5.12, 5.07, 5.91; on the spines 7.62 to 9.32 |
| R26 | F-060, 11, time savers 6 and 7 | Accept: files added; contrast checked on the ten colours only; Chinese, Japanese and right-to-left titles are click-through only, proposed as an accepted gap | The texture is black only and can only raise contrast; no fixture has such a title |

### Gate 1 check after the changes
| Spec | Checklist | Would be `ready` when |
|---|---|---|
| F-058 | Every item passes; 7 ACs; open questions empty; dependencies `done` | the learner accepts question 2 (D14: the new font ships) |
| F-059 | Every item passes; 7 ACs; open questions empty | F-058 is `ready` and F-041 is merged (it is `ready`, in review) |
| F-060 | Every item passes; 7 ACs; open questions empty | F-058 is `ready` |

All three stay `draft`. Questions 1, 3, 4 and 5 (old looks, D18, D20, principle 5) do not hold these
three back: they decide F-061 and F-067. Accepted gaps proposed for Gate 2: the OCR chip's place
(F-059), upright and right-to-left titles (F-060).

## The learner's answer (2026-12-25)
Asked in one question whether to remove Classic and Japanese at the end of the migration and to update
the written decisions to describe Margin, the learner said: **"one look is fine for me"**. With "Yes
I'm good with the UI design", all five questions above are accepted.

| # | Question | Answer | Applied |
|---|---|---|---|
| 1 | Remove Classic and Japanese at F-067 and F-068 | Yes | ROADMAP v0.12; F-034 marked "not built, falls away" in the ROADMAP and in its spec (file kept until F-068) |
| 2 | D14 | Accepted | ROADMAP D14: preview from F-058, only look from F-067, old looks and Nunito removed in F-068 |
| 3 | D18 | Accepted | ROADMAP D18: in Margin from F-061 (the bar from F-059), for everyone from F-067 |
| 4 | D20 | Accepted | ROADMAP D20: the Margin sentence added, from F-061, for everyone from F-067; the toolbar sentence stays until then |
| 5 | Product spec principle 5 | Accepted | `docs/product-spec.md`: "Calm and friendly", with the old words kept as "Was" |

### Gate 1 (product owner, 2026-12-25)
| Spec | Status | Waits for |
|---|---|---|
| F-058 | `ready` | F-041 and F-049 merged (no build before); the Margin part of the `ui-design` skill (main session) |
| F-059 | `ready` | F-058 merged; F-041 merged |
| F-060 | `ready` | F-058 merged |

F-059 and F-060 were set `ready` because nothing but their dependencies is open: the checklist passed
in review round 1 and F-058, their only unready dependency, is now `ready`.

### F-058: answers during the build (product owner, 2026-12-25)
| # | Question (from) | Decision | Reason |
|---|---|---|---|
| 1 | AC-6 names the hook `showNotice`, but no such hook exists; the test uses the existing `pushStorageNotice`. Should the spec say that? (tester) | Yes. AC-6 now reads "the storage warning, pushed in tests with the existing hook `pushStorageNotice`". No new hook is built; the test stays as written. | The name in the spec was a slip of mine: `pushStorageNotice` (`src/shared/e2e.ts`) is the one hook that shows a staying storage warning, and F-039's tests already use it. A second hook would be new code for no reader benefit. What the reader sees in AC-6 is unchanged, so nothing changes for the builder or the committed test. |

## F-058 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Decided on the feature branch with `main` merged in, before the merge. The merge is the
main session's and happens only if F-058's specs and the regression suite pass again on the merged
branch; this acceptance does not claim that run. No full e2e during the migration (plan rule 3).

| Checked | Result |
|---|---|
| User story (switch to Margin and back, from the first step, without losing the app I read in) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7). Choose and keep across a restart; the colour table and contrast in three themes; the bundled fonts with no request leaving the app; framed means chosen; the stitched focus ring; slips and the link question; nothing moves, and Classic is as before |
| Code review | `code-review-F-058.md`: approved in round 1, 0 blocking, 3 non-blocking (below). Saved data: one new allowed value of `look`, checked by `isLook` in main; no IPC, preload or main change; fonts pinned and bundled |
| Tests (builder's run) | unit 1,446 of 1,446; its specs 45 of 45; regression 83 of 83. The re-run on the merged branch is the main session's merge condition |
| Older tests | The builder's commit changes no test file; `themes.test.ts` learns the third look and weakens nothing (review) |
| Click-through | Not walked; two lines added under "v0.12 Margin". Not a condition |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | The plan's three readings (docked panels without corners; toolbar buttons 32 px below 800 px; arrows 56 px until F-059) | Confirmed | Decided before the build (report of 2026-12-25); each keeps AC-7's "nothing moves" |
| 2 | The plan's ten "Accepted gaps" | All accepted, three lines in `docs/accepted-gaps.md` | Looks only, or mechanisms tested elsewhere; nothing saved is at risk |
| 3 | The plan's two "Gaps for the QA team" (Margin toolbar at 800 to 899 px; the chosen Library tab) | Backlog, `→ QA team` | Learner, 2026-12-25: "QA team will make sure if there are any gaps we have left we'll put that in the backlog". Both leave Margin with F-061 |
| 4 | Review finding 2: the Classic toolbar is cut off from 800 to 1141 px (already on `main`) | Known limit, no fix (backlog, "known limits") | Classic and Japanese go away with F-067 and F-068; keys and Settings still reach the controls |
| 5 | Review finding 3: the toast's Dismiss has a tooltip in every look | Nothing to do | Cosmetic |

**Older specs brought up to date:** F-005 (nine window colours), F-022 (third Look choice; the dialog
in Margin), F-028 (the question in Margin), F-033 (`look` has three values; its own rules unchanged).
ROADMAP: F-058's two lines only.

**For the learner (nothing to decide).** After the merge and a rebuild you can try the new look:
Settings (`Ctrl+,`) → Look → `Margin (preview)`.

## F-060 Gate 2 (product acceptance, 2026-12-25)

**Accept.** The results that decide the merge passed at the build commit `110d502` (unit 1,453 of
1,453, typecheck, lint, pins, suites, check-ac, its specs 74 of 74, regression 84 of 84) and no code
changed after it, so by the learner's rule of the day they are not run again.

| Checked | Result |
|---|---|
| User story (a shelf of spines whose width and band show how far I am) | Met: AC-1 to AC-7 each have a test. Rows and labels; the never-opened and the opened spine; open by click and keyboard at the saved page; missing and damaged files with remove and relocate; blanks, the empty shelf and the drop frame; contrast and the Dark edge |
| Code review | `code-review-F-060.md`: approved in round 1, 0 blocking, 1 non-blocking. The position read is read-only (every file compared before and after); the allow-list and the IPC channels are unchanged; the test-mode scan delay meets the three limits set before the build |
| Older tests | The build commit changed no test |
| Click-through | Not walked; two lines added. Not a condition |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Review finding 1: `Remove from recent` covers the head of a narrow Recent spine | **Accepted until F-062; nothing changes now** | The harm is small and undone by opening the book: no position is lost and the book stays in its folder row. F-062 is the next Library feature and moves the button into the record; a fix now would be built and thrown away. A click-through line and a QA line keep it in sight |
| 2 | Build note: `openFromLibrary` hides the Library only for `unchanged`, in all three looks | **Accepted** | It removes a late second hide that could close a Library the reader had reopened; the review read every path (a newly opened book always hides the Library). No F-011 rule changes; F-011 notes it |
| 3 | The plan's 17 "Accepted gaps" | All accepted, five lines in `docs/accepted-gaps.md`, plus one for item 1 | Looks, or cases where nothing saved can change |
| 4 | The plan's five "Gaps for the QA team" | Backlog, `→ QA team` | Learner, 2026-12-25: the QA team puts left gaps in the backlog |

**Older specs brought up to date:** F-011 (scan fields, rows of spines in Margin, the one hide),
F-012 (`Remove from recent` on a spine), F-027 (titles without covers in Margin), F-030 (where
Relocate sits). ROADMAP: F-060's own lines only.

**For the learner (nothing to decide).**

## F-059 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Decided on the feature branch with `main` (F-060 included) merged in. The merge is the
main session's and happens only if F-059's specs and the regression suite pass again on that
branch; this acceptance does not claim that run.

| Checked | Result |
|---|---|
| User story (where am I and where can I go, on one bar that is always there; the pages get the width) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7): the bar and its order; right-to-left; marks in their highlight's colour with contrast in three themes; go to page and Back; the track at rest and in use; fullscreen; messages above the bar and the 900 px window |
| Code review | `code-review-F-059.md`: approved in round 1, 0 blocking, 1 non-blocking (the regression case, since added by the tester in `07fe709`). No saved data, IPC, main or preload code; Classic's drawing unchanged |
| Tests (builder's run) | unit 1,448 of 1,448; its specs 89 of 90; regression 85 of 85. The one failure, `F039_AC6_relocateAndRestore`, runs in Classic, is outside this change, passed 3 of 3 when repeated and is a known test timing fault in the backlog |
| Older tests | The builder's commit changes no test file. `F058_AC7_nothingMoves` was narrowed by the tester as decided before the build (plan decision 4) |
| Click-through | Not walked; two lines added. Not a condition |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | The plan's nine "Accepted gaps" | All accepted, three lines in `docs/accepted-gaps.md` | Layout and colour flaws that a resize, closing a panel or reopening ends; every key keeps working; nothing is saved |
| 2 | "Gap for the QA team": in fullscreen a message stays 64 px above the bottom while the bar is hidden | Backlog, `→ QA team` | An empty band under a message, in fullscreen only |
| 3 | `F039_AC6` failed once | Not F-059's; no new line | Already in the backlog as a test timing fault |

**Older specs brought up to date:** F-003 (reading area in Margin), F-004 (arrows on the bar), F-037
(Back's place), F-038 (the track always drawn, coloured marks), F-039 (the ribbon's place), F-041
(the bar is the `indicator` control), F-058 (AC-7 after the bar). ROADMAP: F-059's own lines only.

**For the learner (nothing to decide).**

## F-061: answers during the build (2026-12-25)

Asked by the tester after the failing tests (1541c46). Neither answer changes what the builder
builds or what a committed test asserts.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | AC-4 and the plan (test table, `F061_AC4_titleOnBar`) assume `outline.pdf` has no Info title; it has "Outline" | The test is right, the spec was wrong. AC-4 and the Test plan row now say: the test removes the Info title from its long-named copy, so the file name is the title. The fixture is not changed | The AC is about a long title shortening before the chapter line; a file-name title (F-027) is the way a reader meets a long one, and a temp copy touches no shared fixture. The test already checks the copy has no title of its own. The plan's "check it has no Info title" is replaced by this row; the plan file is the planner's and stays as written |
| 2 | The spec's Test plan and Decisions list, and plan section 5, name "tab steps" of `e2e/margin-library.spec.ts` to rewrite; there are none | `e2e/margin-library.spec.ts` stays unchanged. The spec now says so in both places | Checked: its only `Tab` steps are the key, on spines and cards; nothing in it uses the `Books / Notebook` tabs or the heading. Nothing to rewrite is not a gap. The tabs not being drawn in Margin is covered by `F061_AC5` in `e2e/margin-rail.spec.ts` |

## F-062 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Decided on the feature branch with `main` (F-059 included) merged in. The merge is the
main session's and happens only if the app tests running on that branch pass; this acceptance does
not claim that run.

| Checked | Result |
|---|---|
| User story (one click shows the book: cover, where I am, my last highlights, one button to go on) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7). Select then open, also at 640 x 480 and with `Escape` in fullscreen; the record's content with the offset form; the latest three highlights and the failed read; Recent, missing and unreadable; the read in main; `Show all`; narrow and keyboard |
| Code review | `code-review-F-062.md`: approved in round 1, 0 blocking, 1 non-blocking (below). The allow-list is checked before any read, the sender is checked, a damaged file is left as it is, nothing is written |
| Tests (pipeline's run before the merge of `main`) | unit 1,460 of 1,460; `margin-record` 6 of 6; the other listed specs 92 of 92; regression 88 of 88 |
| Older tests | The builder's commit changes no test file. The moved steps of `F060_AC3`, `AC4` and `AC5` follow the changed rule and keep their saved-data checks (review) |
| Click-through | Not walked; two lines added. Not a condition |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Default 1: `library:get-cover` returns the saved cover when the file is gone | Confirmed | AC-4 asks for the cached cover of a missing book and the channel could not give it. It reads only `covers\`, behind the same allow-list; Classic never asks for a missing book |
| 2 | Default 2: under 900 px focus goes to the record's main button | Confirmed | An `inert` spine cannot hold focus; `Enter` twice still opens the book, which is what AC-1 is for |
| 3 | Default 3: a collapsed row shows at least up to the selected spine | Confirmed | A selected book must not vanish from its row when the record narrows it |
| 4 | The plan's 14 "Accepted gaps" | All accepted, four lines in `docs/accepted-gaps.md` | Small states that a click, `Escape` or a rescan ends; nothing saved is at risk (the read is tested as read-only) |
| 5 | The plan's five "Gaps for the QA team" | Backlog, `→ QA team`; the `networkKey` wiring first | That one is F-050's "a network path is never touched" rule with an untested wire: a wait at worst, nothing written, so it does not hold the merge, but it is the one to test first |
| 6 | Review finding 1: the Input map lacks the new controls | Done | F-004 has three new rows (`Escape` closes the record; click or `Enter` selects; double-click opens) and `docs/releases/v0.2.md` its `Escape` step |
| 7 | F-060's two QA lines (the cross over a narrow spine; the wide `Relocate book…` button) | Closed, removed from the backlog | Both buttons left the spine with this feature |

**Older specs brought up to date:** F-004 and `v0.2.md` (input map), F-011 (select and open; the
record; `get-cover`; the tab in the store), F-012 and F-030 (where the two actions are), F-050 (a
second reader), F-060 (AC-4, AC-5, its regression case). ROADMAP: F-062's own lines only.

**For the learner (nothing to decide).** F-069 carries a note that it is not built as it stands:
the Piles look comes first.

## F-061 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Decided on the feature branch with `main` (F-062 included) merged in (`22ae462`). The
merge is the main session's and happens only if the feature's e2e specs, `margin-record` and the
regression suite pass on that code; this acceptance does not claim that run.

| Checked | Result |
|---|---|
| User story (every tool in one rail, every view choice in one menu, no toolbar over the pages) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7): the rail; its buttons and keys; the View menu with keys and focus; the title on the bar; Library and Notebook; fullscreen with the left zone; Classic's toolbar back |
| Code review | `code-review-F-061.md`: approved in round 1, 0 blocking, 1 cosmetic. No saved data, IPC or main change; the two saved choices in the menu use the toolbar's own functions and the test asserts both saved files |
| Tests on `22ae462` (pipeline) | typecheck, lint, pins pass; unit 1,465 of 1,465. e2e: running, the main session's merge condition |
| Older tests | The builder's commits change no test file; the tester's changes are for Margin only, and `F058_AC7_nothingMoves` still compares Classic before and after (review) |
| A fault found by a test | A chosen frame was ink on black in Dark; fixed (`dcc0a43`): frames use `--focus-ring` |

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | The bar's title: muted (spec, built) or ink 600 (`DetailReading`)? | **The drawing: ink 600. Backlog, fast lane, style only** | `plan.md` rule 4: drawings win over words for sizes and colours. My AC-4 said muted; the title is the page's heading and should read as one. Harmless today, so it does not hold the merge |
| 2 | Rail gap: 8 px (spec, built) or 4 px (drawn)? | **4 px, same backlog line** | Same rule |
| 3 | Menu: labels over the groups and hairlines between all (built), or a hairline only above the last block (`DetailView`)? | **Labels stay; hairlines as drawn, same backlog line** | Same rule; the labels are in the drawing |
| 4 | Rail icons muted at rest | **As built for now; the ui-designer decides in that batch** | `reading.md` says muted until hover or focus, the drawings show ink: the designer owns that call |
| 5 | The menu's logic is unit-tested as pure functions only | **Accepted** | Vitest has no DOM here and no package is added for it; the drawing and focus are proven by `F061_AC3_*` e2e |
| 6 | A hidden `h1` `Library` on the empty first screen | **Accepted** | Every screen keeps one heading; the first-start screen needs no visible one |
| 7 | `showNotebook()` also sets `shown: true` | **Accepted** | AC-5 needs the Notebook from the rail over an open book; F-062's record line calls it from the Library, where it changes nothing |
| 8 | Review finding 1: the 6 px gap under 1180 px | **Backlog, same line** | Cosmetic |
| 9 | The plan's 13 gaps | 11 accepted (three lines); two to the QA team (the search box holding the fullscreen rail; the clipped chapter line at 640 px) | Those two a reader can meet in normal use |

**Older specs brought up to date:** F-001, F-005, F-006, F-021, F-022, F-043 (where their controls
are in Margin), F-011 and F-060 (the header), F-041 (the rail and the left zone), F-050 (tabs and
`showNotebook`), F-058 (AC-5, AC-7), F-059 (the title; AC-7's order), F-004 and `v0.2.md` (two
input-map rows, the `Escape` step). Carried forward: F-057 has a short "As merged in F-061" note;
F-069 is not touched here (it merges first, from its own branch). ROADMAP: F-061's own lines only.

**For the learner (nothing to decide).**

## F-069: answers during the build (product owner, 2026-12-25)

| # | Question (tester) | Decision | Reason |
|---|---|---|---|
| 1 | AC-2 says adding one book to a fixed list of 112 names changes at most 3 piles, but with the specified rule adding `Book 000.pdf` changes 8 of 17; the test uses `Book 010a.pdf` (changes 1). Is the AC meant for a fixed case only? | Yes, one fixed case: `Book 010a.pdf` added to `Book 001.pdf` to `Book 112.pdf` changes at most 3 piles. AC-2 now names the list and the book and says it is not a limit for every addition. The rule itself stays as specified; the committed test already asserts exactly this, so nothing in the build or the tests changes | The notes (`library-piles.md` part 2) never promised a limit: 2.2 piles on average, 9 or more in one case in a hundred. The case is there to catch "simply 8 each", where every pile after the new book changes. A worse case only regroups books on the shelf: order kept, no book lost, nothing saved. Rare and harmless for one reader (learner, 2026-12-25: "lighter testing"), so no stronger rule and no new test. The notes' test line 7 ("at most 3 piles") is read the same way |

No advice asked: the notes' own numbers settle it. affectsBuild: no.

## F-063 Gate 2 (product acceptance, 2026-12-26)

**Accept.** Decided on the feature branch (`69fae76`), before `main` is merged in. The merge is the
main session's and happens only if the final test run passes. (This part stands before F-069's so
that it does not meet `main`'s newer parts at the end of the file.)

| Checked | Result |
|---|---|
| User story (every tool beside the rail, each looking the same; search as one panel) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7): place and header; rows; the Search panel; keys, focus and closing; outline marks; narrow and fullscreen; Classic unchanged |
| The look (AC-7) | The four real pictures beside `DetailPanels`: box, header, field, count line, rows, rings and the colour buttons as drawn. Differences: items 1, 3 and 4 below |
| Code review | `code-review-F-063.md`: approved in round 1, 0 blocking, 2 non-blocking (the regression case, since added in `69fae76`; item 6). No main, IPC, preload or saved data |
| Tests (pipeline) | unit 1,474; `margin-panels` 7 of 7; the other listed specs and the regression suite pass after the tester's waits |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | F063-D1, plan problem 1: bookmark rows have the ribbon and one label, no page column | **Accepted as built.** AC-2's "page in Mono" was my mistake | A bookmark has one string and no name (F-039 decision 6); the drawing's chapter titles are sample words, and a second column would repeat the page |
| 2 | Plan problem 3: where the focus goes when search closes | **The page** after `Escape` in the field or `Close`; the rail button after a rail click. Classic keeps its own | The reader closes search to read on; the page keys then work at once. My "as today" was wrong about today |
| 3 | Plan problem 4: highlight rows say `Page 2` and are 76 px; the header has the download icon, not the drawn `Export` button; headers keep `· n`; the count line keeps its words | **Accepted as built** | `Page 2` is F-040's form and stays clear for labels such as `ii`; one row height keeps the windowed list for 5,000 highlights; the Export menu is F-055's (spec, Out); words stay today's (Gate 1 decision 2) |
| 4 | Main session: the rail button's hover tip lies over the panel's rows while the pointer rests on the button just clicked | **Fast lane, first in the next batch; not before the merge** | The reader meets it at every panel opened with the mouse, so it is fixed, with a test. But it hides part of one row until the pointer moves, loses nothing, and F-064, F-065 and F-051 wait for this merge (learner: speed first) |
| 5 | Plan problem 2: `Enter` and `Shift+Enter` step through matches from the page | Accepted; F-004's input map has the row | AC-4 asks for it; Margin only, never on a focused control |
| 6 | Review finding 2: changing between Classic and Japanese ends an open search | Accepted gap | Both looks leave at F-067; `Ctrl+F` again |
| 7 | The plan's 15 gaps | 12 accepted (three lines of `docs/accepted-gaps.md`); 3 to the QA team (wheel and `J`/`K` beside the Search panel; the skipped, failed and cap notes; a long title's full text) | Those three a reader can meet in normal use; none holds the merge |

**Older specs brought up to date:** F-010, F-013, F-014, F-039, F-048, F-049, F-059, F-061 (a "Changed
by F-063" part each), F-004 (one input-map row). ROADMAP: F-063's own two lines.

**For the learner:** nothing to decide.

## F-064: the plan's four points (product owner, 2026-12-26)

Plan: `docs/plans/F-064-plan.md` (`3af244d`). Decided before the tester starts; the spec has them as
decisions 10 to 13.

| # | Point | Decision | Reason |
|---|---|---|---|
| 1 | `Margin (preview)` does not fit a third of 300 px on one line | It may wrap to two lines at 13/16 inside the 36 px, in the Look group only | The words are what the helpers and the reader know; the group leaves at F-067 |
| 2 | The Notebook keeps the Library header's buttons, which the drawing leaves out | They stay in F-064; a fast-lane line hides all but `Back to <title>` after F-057 | The header file is being changed by F-057 right now; nothing is lost meanwhile |
| 3 | The block name `Search site` repeats its row's label | **Changed: the block is `Look up`**, as drawn; the row keeps `Search site`. AC-4 and the plan's note corrected | Twice the same words reads as a mistake; my AC had copied the row's label |
| 4 | An untitled book: the Library's cloth uses the cleaned file name, the Notebook's title the raw one | The cloth follows the Library; the title text is unchanged. AC-2 reworded | One book, one colour everywhere |
| 5 | Room for F-051 in the Notebook column | Yes: the column stays a plain flex column and the row keeps its parts. One sentence of the plan corrected: the filter box goes **under** the count line (F-051 AC-7), not above | So F-051 adds one element and turns the row into a button |

The plan is good to build.

## F-064 Gate 2 (product acceptance, 2026-12-26)

**Accept; merged fb7f9eb.** Decided on the feature branch (`f32b7c1`, `main` with
F-057 merged in). The unit tests, the related app tests and the regression suite are running; the
main session judges them, and the merge happens only if they pass. Docs only; no test was run here.

| Checked | Result |
|---|---|
| User story (the Notebook reads like a page of notes; Settings is a calm screen, nothing pops up over the book) | Met: AC-1 to AC-7 each have a test (`check-ac`, 7 of 7): the column; groups and rows; Settings as a screen with three ways back; the blocks; every setting still applies and saves; narrow and fullscreen; Classic unchanged |
| The look (AC-7) | Seven real pictures (Notebook, Settings top and bottom, Dark with the evening theme, 640 px) beside `DetailNotebook` and `DetailSettings`, compared by the main session; I looked at the Notebook and Settings pictures myself. No fault beyond item 1 |
| Code review | `code-review-F-064.md`: approved in round 1, 0 blocking, 1 non-blocking (the merge with F-057, since done). No main, IPC, preload or saved data |
| Tests (pipeline) | build, typecheck, lint, `check-ac`, `check-suites` (110 cases), `check-pins` pass; `F058_AC1` 20 of 20 alone; the final run is the main session's |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Differences from the drawings: `Search site` is the native select; the Look group; the Notebook's `Back to`, `Add folder`, `Open a file`; `Page 3` for the drawn `42` | **Accepted as built** | The select works with the keyboard and a screen reader as today and a drawn arrow box is looks only; the Look group leaves at F-067 (decision 6); the buttons are decision 11, with a fast-lane line; `Page 3` is F-040's form and stays clear for labels such as `ii` |
| 2 | Fullscreen measures the reading area only while fullscreen reading | Accepted | Nothing hides on the Library, Notebook or Settings, so there is nothing to measure there; it also keeps work out of the look switch |
| 3 | The Notebook group's count in the body font | Accepted | AC-2 says 13 px muted and names Mono only for the page; `2 highlights` is words, not a page number |
| 4 | Measured row heights in the Margin list | Accepted | A row shows all it has (two lines, a note) with no clipping; at most 40 rows mounted with 5,000 highlights is tested. The thumb may shift a little: accepted gap |
| 5 | `Ctrl+,` and the rail's `Settings` do nothing while the restore question is open | **Accepted, and it becomes a test** (QA team) | Restore replaces the reader's data, so its question must be answered and never vanish behind a key; this is the safer reading of AC-3. It is data, so not left as an untested gap |
| 6 | The Settings dialog reads the Margin fonts while open; choosing `Margin (preview)` blurs the radio | Accepted. For a keyboard user the focus is not lost: the screen mounts and puts it on its first control, `Light` in Theme (read in `settings-screen.tsx`), exactly as when Settings opens, and the other way the dialog does the same | The fonts are the app's own files, nothing looks different. The focus leaves the Look group, so one more arrow key would change the theme, not the look: seen at once, one key back, and the group leaves at F-067. Accepted gap, not a fix |
| 7 | F-058 AC-1's 200 ms | **Nothing more before the merge. The limit and the test stay.** A QA line asks for the cause (one forced layout still inside the click) if it fails in a quiet run | 20 of 20 alone meets the AC. A reader makes this click perhaps once, and the Look group leaves at F-067; the thin margin on a busy PC is a risk to test runs, not to reading. Raising the limit would hide a real slowdown, so it is never the answer |
| 8 | The plan's 14 accepted gaps | 11 accepted (three lines of `docs/accepted-gaps.md`, with item 6); to the QA team: the Notebook's states in the column (a new reader meets the empty one), `Ctrl+,` during the restore question (data), Settings opened with a side panel open (normal use) | The rest are looks or rare, lose nothing, and `Escape` puts them right |
| 9 | The plan's 6 gaps for the QA team | All in `docs/backlog.md` as `→ QA team` (seven lines with item 8's and item 7's) | They never hold a merge (learner, 2026-12-25) |
| 10 | Backlog lines waiting for F-064 | Rail hover tip: still right, one note added (it also covers `Notebook` and `Settings`). Notebook header buttons: corrected, `Rescan` and `New shelf` are already hidden there, F-057 is merged, so it is free once F-064 merges | Read in `library-view.tsx` on this branch |

**Older specs brought up to date:** F-022, F-031, F-033, F-041, F-043, F-050, F-058, F-061 (a "Changed
by F-064" part each), F-004 (two input-map rows and its `modalOpen` note), `docs/releases/v0.2.md`
(the `Escape` step). ROADMAP: F-064's own two lines.

**For the learner:** nothing to decide.

## F-069 Gate 2 (product acceptance, 2026-12-25)

**Accept.** Decided on the feature branch; `main` has only a docs commit since. F-069 merges before
F-061, so these docs describe the app without the rail.

| Checked | Result |
|---|---|
| User story (books lying in piles on shelves, the book I read open on top, one button to go on) | Met: AC-1 to AC-8 each have a test (`check-ac`, 8 of 8): grid and flow; piles; the lying book; Reading now with `Continue reading`; Recent and the states; select, open and keyboard; `Show all` by boards; the saved pictures |
| The look (AC-8) | The main session held real pictures of the app beside `Piles` and `PilesDark`: matching, except the rail and header (F-061) and the real pages and chapter line (F-070). No difference to decide |
| Code review | `code-review-F-069.md`: approved in round 1, 0 blocking, 1 non-blocking (below). No main, IPC or saved data |
| Tests (builder and verifier, final app code) | unit 1,469 of 1,469; typecheck, lint, pins; regression 94 of 94; of the 44 listed e2e 40 passed, the other 4 were test faults the tester fixed; `margin-piles` and `margin-library` then 14 of 14 each |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | "6 columns at 1920" assumes the rail (7 without) | The formula decides; the spec says so | My example counted F-061's rail; the unit test passes widths |
| 2 | `Continue reading` and a book under the Library on its last spread | As built: it opens the book that lies open; the edge case is corrected | AC-4's rule is the rule; `Back to book` returns to the other one |
| 3 | "Reading side" undefined | The saved page's side: even left, odd right | It is where F-070 puts that page, so nothing moves later |
| 4 | `readingNow` needs the unreadable paths | Accepted: a third argument | "Readable" is known only after a title was tried |
| 5 | Review finding 1: focus on the heading after `Remove from recent` on the open book | Backlog, fast lane, a failing test first | Nothing is lost; a keyboard reader meets it rarely |
| 6 | The plan's 15 gaps | 13 accepted (three lines); two to the QA team (a damaged current book; `Tab` after the record's `Close`) | Those two a reader can meet in normal use |

**Older specs brought up to date:** F-004 (two input-map rows), F-011, F-012, F-027, F-060 (what
piles replace), F-062 (ring, boards, scroll). Carried forward: F-070 and F-057 each have an "As
built in F-069" note. ROADMAP: F-069's own lines only.

**For the learner (nothing to decide).** Every book's colour changed once, because there are eight
cloths now.

## F-065 Margin notes: spec and Gate 1 (product owner, 2026-12-26)

Spec: `docs/features/F-065-margin-notes.md`, written from `plan.md` against `main` at `703e2ae`.
No spec-review round (learner: "pushing this version as quickly as possible"). No advice asked:
each choice below is either the design's own fallback or a smaller reading of it. Nothing was
built or run.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Step 0: do margins open only on spreads with highlights (pages jump 469 to 404 px), or stay? | **They stay on every spread while Margin notes is on.** No trial run | The plan names this as the fallback and gives the decision to the product owner. A page that changes size at a page turn, and under the hand at a spread's first highlight, is not calm; kept margins are one size rule and take the risk out of "the riskiest". Cost: smaller pages and empty margins on a spread without highlights; `M` gives the room back. It departs from `reading.md`; the learner may ask for the other rule |
| 2 | Is `M` free? | Yes: `M` toggles | Letters in use on `main`: `B`, `D`, `H`, `J`, `K`, `N`, `S`, `1`-`5` |
| 3 | The width limit | 1,220 px of reading area | `reading.md`; 1224 px at 1280 without a panel, 904 px with one |
| 4 | Excerpt slips: one line or as drawn? | One line; a note slip shows no excerpt | `reading.md`: the line is beside the slip |
| 5 | `+3`: 32 or 36 px? | 36 px | The drawing wins for sizes |
| 6 | What does a slip do before F-066? | It selects its highlight; the note is written in today's editor (`N`, `Add note`) | Plan rule 1: nothing unreachable; F-066 owns editing |
| 7 | A lone page | Both margins kept | Follows from 1 |
| 8 | Where is the choice saved? | `settings.json` `marginNotes`, default `false`, no version bump | "Remembered across books and restarts"; a field with a default (F-023) |
| 9 | Build order | Team B after F-063 **and F-064** merge; may run beside F-057 (Team C); never beside F-066 | `rail.tsx` and `app-events.ts` with F-063 and F-064; with F-057 one line each in `ipc.ts`, `app-files.ts`, `saved-fields.ts`, `styles.css` |

### Gate 1
| Spec | Checklist | Status |
|---|---|---|
| F-065 | Passes: seven Given/When/Then ACs with numbers; states, edge cases and Out listed; both directions (AC-7); the saved field goes through F-023; two input-map rows checked free; page labels only for display; every AC has a test type and fixture; open questions empty. Dependencies `done`, except F-063 (building) and F-064 (`ready`): the spec has "Check again before the build" for what they change | `ready` |

### The learner's answer (2026-12-26)
"yes to all three, go with your recommendations" (relayed by the main session). Decision 1 above
(the margins stay on every spread while Margin notes is on) is accepted. F-051 joins v0.12 on its
condition (`po-decisions-v0.12.md`); `plan.md` has it as the fifteenth feature, in Team C beside
F-065 or F-066.

## F-070 Gate 2 (product acceptance, 2026-12-26)

**Accept.** Decided on the feature branch with `main` merged in (`44ee0d9`). The merge is the main
session's and happens only if the final test run passes.

| Checked | Result |
|---|---|
| User story (the open book shows the two pages I stopped at and its chapter) | Met: AC-1 to AC-6 each have a test (`check-ac`, 6 of 6): pictures appear in place with nothing moving; which pages; right to left; the chapter line keeps its room; the theme filter with no new render; slow, failed, one load, nothing logged or written |
| The look | Real app pictures (`outline.pdf` on page 4, 1262 px wide) in Light, Sepia and Dark beside `Piles`, `PilesSepia`, `PilesDark`: the two pages lie on the sheets inside the cloth edge, `Part One` muted under the title, the page line, band and `Continue reading` as drawn; Sepia and Dark pages look as in the reader. No difference to decide (the drawing's `New shelf` and neighbour piles are F-057 and more books) |
| Code review | `code-review-F-070.md`: approved in round 1, 0 blocking, 1 non-blocking (item 4). No new IPC channel, no preload change, no saved data written |
| Tests (pipeline) | unit 1,474; the six named e2e specs 45 of 45; regression 97 of 97; the regression case was added after the review (`b80327b`) |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Plan note 1: "two empty sheets" or F-069's sheets with the title while not ready | The title stays, also when slow or failed | The ACs say so; an empty book would look broken for up to 15 s |
| 2 | Plan note 2: right-to-left before the pictures | The sheet title on the right for an even page | Nothing moves when the pictures arrive |
| 3 | Plan note 3: page 2 with a shift | Alone, as built; F-042 decides for good | Nothing passes `true` today |
| 4 | Review finding 1: the 15 s also counts the wait for a cancelled load after a rescan | Backlog, fast lane, a failing test first | A real fault, but it needs a very slow file and a rescan; worst case plain sheets for the session, nothing lost |
| 5 | The record's new layout, built here from the backlog line "→ with F-070" though the spec says "Out: the record" | Accepted as built; the spec and F-062 say so now. No picture of the record was among those sent: a QA line asks for one beside `DetailLibrary` | Looks only, F-062's tests cover its buttons and words; it does not hold the merge (learner: speed first) |
| 6 | The plan's 10 accepted gaps | All accepted, in three lines of `docs/accepted-gaps.md` | Each is rare or a looks fault; nothing is saved, and `Continue reading` opens the right page in every case |
| 7 | The plan's 2 gaps for the QA team | Both to `docs/backlog.md` as `→ QA team` | A reader can meet them in normal use; they never hold a merge |

**Older specs brought up to date:** F-060 (the scan's third field), F-021 (a second, read-only reader
of `direction`), F-038 (a third user of the chapter rule), F-069 (pictures in place of the title
sheet), F-062 (the record's layout). ROADMAP: F-070's own two lines.

**For the learner:** nothing to decide.

## F-057: checked against the merged code (product owner, 2026-12-26)

The spec's own step before the build, on `main` at `f6fcfca` (F-060, F-061, F-062, F-069, F-070
as built). Read, not run. The spec has the full result under "Checked against the merged code".

| # | Point | Found | Decision |
|---|---|---|---|
| 1 | The record, the selection, click against drag | The record has F-070's layout; the selection and a book's key know only "Recent" or "folder"; a book selects in `onClick` and arms the double-click | `Shelves` stays between the main button and the highlights. The selection and the key learn "on shelf <id>"; the ring is on the copy that was clicked. A drag swallows its click |
| 2 | Shelves, piles, drag sources | As the spec assumed; names corrected (`shelf.tsx`, `reading-now.tsx`, `shelfCount`) | A shelf's books follow `scan.books` (one list, no merging rule), then Recent-only books |
| 3 | The header | Sticky, three buttons | Unchanged |
| 4 | A book file without an identity (a never-opened book on a shelf) | Every reader accepts it: `load`, `recent()`, `keepLastBookPage`, relocate, backup and restore, the Notebook, the record's highlights. **But `positions` drops files with a page count of 0** | **Accepted as the saved-data rule**, with that one change: `positions` hands on `shelfIds` for such a file, without a page. Reason: the other way (a separate index file) was refused at Gate 1 so that backup and relocate need no change |
| 5 | `use-file-drop.ts` | `Files` only | Unchanged |
| 6 | Order | F-070 merged; F-051 joined v0.12 | Team C now, beside F-063, F-064 and F-065 (shared files named in the spec); F-051 after it |
| 7 | Split? | The record part is useful alone, dragging is not; same files; no free team | **Kept whole**; the plan does the data part first |
| 8 | Tier | Writes saved data; `src/main`, IPC, preload; backup, restore, relocate | **Hard**; the broken-code check on the data rules only |

The spec stays `ready`. No question for the learner.

## F-057 Gate 2 (product acceptance, 2026-12-26)

**Accept.** Decided on the feature branch (`8278d6c`, `main` merged in). The merge is the main
session's and happens only if the final test run passes: merged fb7f9eb.

| Checked | Result |
|---|---|
| User story ("give the name and drag them and put it there … they also appear in the shelf") | Met: AC-1 to AC-10 each have a test: make and name a shelf; drag a book onto it; several shelves, move, add, take off; the same from the record by keyboard; a new shelf by dropping; rename, delete, Undo; names and the limit of 30; backup, restore, relocate; main's refusals; the measured look |
| The look | 15 real pictures (rest, drag, new shelf, record, name box; Light, Sepia, Dark) beside `PilesDrag`: the header's drop place, the hanging copy, the faded source book, the dashed frame, the lifted books and the gap, the empty shelf's words, chips and tick list, the name box and its message are as drawn. One difference: item 1 |
| Code review | `code-review-F-057.md`: approved in round 1, 0 blocking, 2 non-blocking (the ROADMAP conflict, gone with `8278d6c`; item 4). Saved data and the five channels were read in the code |
| Broken-code check | `broken-code-F-057.md`: 9 of 9 caught, on the data rules (AC-8, AC-9, exact Undo) |
| Tests (pipeline) | unit 1,500; `margin-shelves` 11 of 11; regression 103 of 103, before `main` was merged in; the final run on `8278d6c` is the main session's |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | During a drag onto the tallest pile of a row, the lifted books and the dashed frame cross the name line above (`Reading now`) | **Fast lane, first in the next batch; not before the merge** | The reader will meet it, so it is fixed, with a test. But it shows only while a book is held over that one pile, the drop is right, nothing is lost, and F-051 waits for this merge (learner: speed first) |
| 2 | Builder: with the record open, `Tab` goes on from the last shelf control to the rail and the header; `Shift+Tab` back skips the controls after the chosen book | **Accepted as built**; F-062, F-004 and this spec say so. The `Shift+Tab` part is an accepted gap | Going round for ever between record and shelves was a trap for the keyboard; every control is reached forwards |
| 3 | Builder: a refused `New shelf` with a book says `Couldn't put this book on the shelf. Rescan the library and try again.` also when a file can't be written | **Accepted as built**; accepted gap for the wording | Only with read-only storage, which the app reports by itself; nothing is changed and the spine goes back. A third message for this one case is not worth a change |
| 4 | Review finding 2: `check-ac` missed AC-10 (a note in brackets over two lines) | **The spec is corrected now** (the note is on one line: the script's rule finds 10 of 10); **fast lane** for the script, so a wrapped note can never hide an AC again | The spec is mine and costs nothing; the script is the lasting fix and holds no merge. AC-10's test exists and passes |
| 5 | `F057_AC9_everyArgumentRefused` takes over 2 s alone and passed 5 s twice under another team's run | **Fast lane, first in the next batch: split it by channel, same cases and checks, never weaker, no longer limit.** For the final run: when only this test times out, run it again alone | It is slow because it checks disk, memory and log for about 75 refusals in one test; several tests each have their own time. A longer limit would hide a real slowdown. No app fault |
| 6 | The plan's 8 spec problems (section 0) | **All accepted as built**; the spec has them under "As built" | 1, 2, 8 are safer for saved data than my wording; 3, 4, 5, 7 are the calmer reading |
| 7 | Plan problem 6: relocate onto a file that already has a shelf mark at its new place | **F-030's rule stands**: the old book's data is written, the file that was there is kept on disk | Saved data, so decided as a rule, not left as a gap: nothing is deleted, and it needs a shelf mark made on a moved file before relocating it |
| 8 | The plan's 11 accepted gaps | **All accepted**, in three lines of `docs/accepted-gaps.md` | None touches saved data (main checks every drop and every name); each is a looks or keyboard glitch that the next click, `Show all` or a rename clears |
| 9 | The plan's 2 gaps for the QA team (`hasFile` as wired; relocate in the shelves' queue) | Both to `docs/backlog.md` as `→ QA team`, **first in the next QA run** | **Both are about saved data, so neither is an accepted gap: each gets a test.** The rules are tested and the wiring was read in the review; the worst cases keep every file on disk. They never hold a merge (learner, 2026-12-25) |

Advice taken: none needed; the code reviewer had read the saved-data paths and the tester had broken them.

**Older specs brought up to date:** F-060 (the scan carries `shelfIds`; two stale "v0.13" lines), F-062
(the `Shelves` block, the three places of a book, `Tab`), F-069 (my shelves, the folder label,
dragging), F-061 (the header's four buttons and the drop place), F-030 (relocate carries shelves, runs
in their queue), F-031 (backup carries shelves), F-011 (`saved:patch` refuses `shelves`), F-023 (the
strict patch puts back only its own fields), F-012 (`shelfIds`, a book file without an identity),
F-004 (one new input-map row, one changed). ROADMAP: F-057's own two lines.

**For the learner:** nothing to decide. How to use it: press `New shelf` at the top of the Library,
type a name and press `Enter`. Press on a book, drag it and let go on the shelf; dropping it on `Drop
here for a new shelf` makes a shelf on the way. Dragging from one of your shelves to another moves the
book, and holding `Ctrl` keeps it on both; you can also click a book and tick shelves under `Add to a
shelf`. Books you have not sorted stay on their folder's shelf, and deleting a shelf never touches a
book (there is `Undo`).

## F-066 Write in the margin: spec and Gate 1 (product owner, 2026-12-26)

Spec: `docs/features/F-066-write-in-the-margin.md`, written from `plan.md` and `reading.md` against
`main` at `dcdbb51` and F-065 as built in Team B's branch (`2ed09a7`, not merged yet). No
spec-review round (learner: "pushing this version as quickly as possible"). No advice asked: each
choice is the design's own words or the smaller reading of them. Nothing was built or run.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | What does a click on a slip do now? | It opens the editor in the slip; `Enter` only selects | `reading.md`, "Editing" and "Keyboard"; F-065's decision 6 said "until F-066" |
| 2 | Does the way a note is saved change? | No: `note-draft.ts` is reused unchanged | Learner: strict for saved data; the rule is tested and proven since v0.4 |
| 3 | The margins stop or start showing while an editor is open | The editor closes and its text is saved; it is not moved to the other form | A second draft opened while the first one's save is on its way could write old text over new: the one place typed text could be lost |
| 4 | Where do toasts stand while the margins show? | The whole stack centred above the bar; bottom right everywhere else | `reading.md`: "never over a margin"; one stack, one rule, not a special place for one toast |
| 5 | The selection's buttons while the editor is open | Hidden, as today | No change of habit, less to build |
| 6 | The editor's parts | As drawn: mark and one excerpt line, `Note`, the box, `Done`; no `Close note` X; count or `Not saved yet` on a line of its own | `DetailNotes`; 140 px inside is too narrow for both on one line |
| 7 | The box's height | Two lines (46 px), growing to ten, then it scrolls | The drawing; F-016's ten lines |
| 8 | A row of the `+3` list | Still only selects | Smaller; one click or `N` from there |
| 9 | Dark | The editor has a fill and the ink frame | `DetailNotesDark` draws none; a box without an edge cannot be found |
| 10 | Where today's popover stays | Where the margins do not show, and in Classic and Japanese | Plan: Margin only; F-065 AC-6 |
| 11 | Build order and tier | Team B right after F-065 merges, never beside it; ordinary tier, size M | Nearly every file is F-065's; no main, IPC or saved-data change, and the size and placing rules are F-065's |

### Gate 1
| Spec | Checklist | Status |
|---|---|---|
| F-066 | Passes: six Given/When/Then ACs with numbers; states, edge cases and Out listed; both directions (AC-6); nothing new is saved and notes go through F-016's `highlights:update`; no new key, the changed input-map rows named; page labels only for display; every AC has a test type and fixture; open questions empty. Dependencies `done`, except F-065 (code review approved, merge pending): "Check again before the build" covers it | `ready` |

**For the learner:** nothing to decide.

## F-067 Margin for everyone and F-068 Old looks removed: specs and Gate 1 (product owner, 2026-12-26)

Specs: `docs/features/F-067-margin-for-everyone.md`, `docs/features/F-068-old-looks-removed.md`,
written from `plan.md` against `main` at `a8fd64d`. No spec-review round (learner: "pushing this
version as quickly as possible"). No advice asked. Nothing was built or run: the numbers about the
test suite come from reading the 92 spec files' names, imports and look mentions.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | A saved `look` of `classic` or `japanese` in `settings.json` | The field stays; only `margin` is valid. The old value reads as Margin by F-023's per-field rule; every other and every unknown field is kept; nothing is written at start; the next save writes `margin`. No `schemaVersion` bump, no migration | Strict for saved data: the file also holds the library folders and shelves. The field rule is proven since v0.1b; a first migration of `settings.json` would buy the reader nothing. CLAUDE.md asks for a bump when a field is renamed, removed or changes type: none of these happens |
| 2 | The same value inside a backup, old or new | Nothing to do: a backup carries the file as it is and a restore puts it back as it is; rule 1 reads it | No code in `src/main/data/` reads `look`; F-067 AC-3 proves both directions |
| 3 | A message about the changed look | None; one `warn` line in the log per start until the next save (F-023's own line) | Plan: "without a message or an error" |
| 4 | Removing the `look` field | Not in v0.12. Backlog: with the next real schema step of `settings.json` | A dead one-word field harms nobody; a schema step alone for it is risk without gain |
| 5 | How the tests move | Four fates: runs as it is, moved (default), replaced, removed. The plan holds a move table with a row for every test that does not run as it is; the product owner signs it before the build. 17 tests are signed now in the spec (`look.spec.ts`'s eight, `F058_AC1`, `F061_AC7`, and seven that only lose their Classic half); the named candidates get their row from the planner | "No test may be weakened": a replaced test goes only after each of its still-true assertions is found in, or added to, a named Margin test. A list of about 560 tests decided from reading alone would be wrong in places |
| 6 | The regression suite | Moves first (stage B). Every feature keeps at least its number of cases; F-033's entry goes; F-067 gets two | It is the check of every later stage and of the merge |
| 7 | F-068 inside F-067? | No | F-067 is large, not small (80 files start in a new look). Apart, each failure has one cause, and F-068 needs no test edit |
| 8 | Tiers | F-067 hard, plan first; F-068 ordinary | F-067 changes how a saved field is read and must not weaken a test; F-068 only deletes, its risk is `styles.css` |
| 9 | What F-068 may delete | Only what the plan proves unreachable with `data-look="margin"`; in doubt it stays, with a backlog line. No selector tidy-up | Speed first; a dead line costs nothing, a missing one changes a screen |
| 10 | Proof of "nothing visible changes" | The regression suite unedited, and the pictures the tests already save compared pixel for pixel before and after | A proof the reader would accept, at no new test |
| 11 | F-033 and F-034 spec files | `status: retired`, kept as history | Old decision files point at them |
| 12 | A real difference found while moving a test | The product owner decides the same day: fixed in F-067 when it is about saved data, security or normal use; else the test stays, `test.fixme` with a fast-lane line; never for a regression case | Learner: light for harmless gaps, strict for the three; the build does not wait for the learner |
| 13 | The full e2e, the slow run, the release gate | After the merge, when the learner says; not a condition of either build | Learner, 2026-12-25 |

### Gate 1
| Spec | Checklist | Status |
|---|---|---|
| F-067 | Passes: six Given/When/Then ACs with values and file names; first start, damaged, newer and read-only files, rolled-back restore listed; both directions considered (no layout change; moved tests keep their pairs); saved data goes through F-023's saved file, no shape change; no key changes; Out listed; every AC mapped to a test and fixture; F-066 is `ready` and merges first; no open question | `ready` |
| F-068 | Passes: four ACs; nothing saved, no key, no layout changes; Out listed; every AC mapped; depends on F-067 (`ready`); no open question | `ready` |

**For the learner:** nothing to decide. To know: after both merge comes the one full e2e run, the
slow run and the release gate, on your word (the packaged test opens visible windows).

## F-067 move table: signature (product owner, 2026-12-26)

Plan `docs/plans/F-067-plan.md` at `a5a9480`, §5b. **Signed with conditions; no row sent back.** The
conditions are in the plan, §5c. Checked against the test files, nothing run. Read in full: `look.spec.ts`
(all eight tests), `saved-files`, `settings`, `library-security`, `F058_AC1`, `F061_AC7`, `F064_AC5`,
`F057_AC8`; the other rows that lose an assertion at the named tests; the rest by sample. No advice asked.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | F-061 AC-7 would lose its only test | Replaced by `F061_AC7_noToolbarEveryControlInMargin`; F-061 AC-7 reworded in the branch: no toolbar, every control it held is on the rail, in the View menu, on the bar or (Open) on the Library, the page unchanged. F-067's "signed now" row changed from Removed to Replaced | A built AC may not be left without a test, and "no control was lost with the toolbar" is the reader's question |
| 2 | `saved-files.spec.ts` must change | Moved: `look: 'classic'` becomes `'margin'` in three lines, nothing else. Spec list corrected | The lines state the default settings object; the default changed on purpose (AC-1). Not weaker |
| 3 | 640 x 480 checks | Added to `F061_AC1`, `F061_AC5` and `F063_AC6` in stage B, passing, before any old one-row test goes | The Margin tests run at 860 or 900 px; a small window is normal use |
| 4 | Assertions the build finds later | The builder alone, logged in the plan ("Added in the build"): a Classic-only drawing from a closed list in the spec, when the test still proves the behaviour in Margin, and not in a regression case. Back to the product owner first: saved files, backups, refused calls, the network block, logs, the link question, the named data and security files, any regression case, a whole test, a number, a focus or keyboard rule, every `test.fixme`, every real difference | Speed where only a toolbar pixel is lost; a signature where the reader could lose something (learner: strict for data, security, normal use) |
| 5 | What `look.spec.ts` proved that the new tests did not name | Carried over as conditions: the start writes no `look` when there is no file; a newer file is still byte-identical after the app closes and reads as read-only; `look: 5` and a missing `look` in the unit test | Saved data: no accepted gap (spec, "Strict part") |
| 6 | `library-security`: the plan names only two error sheets | All three reason words, one cover file on disk, each message and the network check stay | The spine uses the same word list as the card did (`cover-failure.ts`); "an error cover is never saved" is a data rule |
| 7 | AC-6's wording | "outside `e2e/margin-for-everyone.spec.ts`", not "outside AC-2 and AC-3": AC-4's refused patch sends `classic` too | The spec contradicted its own AC-4 |
| 8 | F-041 AC-5, the fullscreen button on every screen | With no book the test uses `F11`; F-041's spec line is updated at Gate 2 | F-061 put the button in the View menu, which needs a book; built and accepted on 2026-12-25 |
| 9 | Check again after F-066 | The plan's list is complete with three additions: every `e2e/` file F-066's merge changed; every old-look seed in F-066's tests; no new settings field. Changed rows are signed before stage B | F-066 is still being built; its plan may yet touch a helper the table calls unchanged |

**For the learner:** nothing to decide.

## Backlog review for Margin (product owner, 2026-12-26)

The learner: "after v12. I want you to complete the backlog. if there are anything in the backlog
that deals with old version remove them or rewrite them to margin if applicable. Yeah start the
backlog after reviewing them". Reviewed for the state after F-066, F-067 and F-068: Margin is the
only look. Each "old look" call was checked in the code on `main`, not guessed. No advice was asked.

| Question | Decision | Reason |
|---|---|---|
| Which lines go? | 22 lines moved to "Removed in the Margin review" in `docs/backlog.md`: 14 done in batch-20 and batch-21, 1 scheduled (F-055), 6 that exist only in the old looks, 1 note merged into its item | Done lines were still listed; the six name the toolbar, the Library tabs, the Look group, the Japanese themes (`app.tsx` mounts the rail in Margin; `library-view.tsx` draws the tabs only outside Margin; F-067 removes the Look group and `look.spec.ts`) |
| Which lines are rewritten? | 18: cards become spines or the book record, the toolbar button becomes the rail's, the search box and the "list" become the Search panel, the Notebook tab becomes the Notebook screen, "both looks" becomes Dark | The problem is still there in Margin; only the names were old |
| `Escape` and an open go-to-page (was "needs a decision") | Yes: `Escape` closes an open go-to-page first, from any focus, in both modes. Fast lane, batch-22, failing test first; I change the F-004 input map row after the merge | One rule is easier to learn than two; today fullscreen ends while the box stays open, which reads as a fault. Smaller than a new key |
| Share path contacted at start and by the Notebook (was unassigned) | Fast lane, batch-23, failing test first, Opus review | Security; the learner's rule of 2026-12-25 already covers it (no check of a share path the reader did not open in this session) |
| Low fixes (Notebook place checks, evening theme on the clock-change night, search text sigma and accents) | Into batch-23 and batch-24 | Small, each with a test; "complete the backlog" |
| `run` shows nouns only in the Meaning card (was fast lane) | For the learner; recommended yes, a cap per part of speech | It changes what the reader sees beyond the F-036 spec: scope is the learner's |
| Backup limit of 2,000 files with shelves and statuses | Stays "needs a decision": mine, after code-reviewer advice | Saved data; no guess |
| The `(unassigned)` idea lines (86) | Not for the lane; they wait for the learner to pick | They are spec Out lines and competitor picks, many feature-sized; I add no scope |
| The `→ QA team` lines (33) | One QA-lane run after batch-24, only on the learner's word | The QA lane is rare by the learner's rule of 2026-12-25 |
| Order | batch-22 (reader, with the rail hover tip first) beside batch-23 (main and saved data); then batch-24 alone (it moves `lib/` modules to `src/shared/`, import lines everywhere) | No shared files between 22 and 23; two teams at most |

**For the learner:** (1) Does "complete the backlog" include the 86 idea lines? Recommended: no, the
lane builds the 21 fixes and tests; you pick ideas for a later release. (2) One QA-lane run for the
33 test gaps after the batches? Recommended: yes. (3) Meaning card: show verbs too by a cap per
part of speech? Recommended: yes.

**Learner, 2026-12-26:** "go with your recommendations for the backlog questions". So: (1) no, the 86
idea lines wait for the learner to pick; (2) yes, one QA-lane run after batch-24; (3) yes, verbs in the
Meaning card, in batch-23.

## F-066 Gate 2 (product acceptance, 2026-12-26)

**Accept; merged as 46528a5, final test run passed.** Decided on the feature branch (`b1c95a4`, `main`
merged in). The main session runs the final tests in the same folder and judges them; the merge
happens only if they pass. Docs only; no test, build or app was run here. No advice asked: the
points were checked in the spec, the plan, the review, the code (`note-draft.ts`, `note-editor.tsx`,
`open-note.ts`, `use-note-form.ts`, `margin-slips.tsx`, `app-highlights.ts`) and the pictures.

| Checked | Result |
|---|---|
| User story (the note is written in its slip, beside the line, no popup over the page) | Met: AC-1 to AC-6 each have a test (`check-ac`, 6 of 6): click, `N` and `Add note` turn the slip into the editor; it grows downward and stays in the margin; the text is saved after 1 s and on every tested way out, read back from the file; emptying leaves an excerpt slip; the toast is centred above the bar; `Tab` goes margin, pages, margin, bar; Classic keeps the popover |
| Typed text (strict) | Read in the code. One draft from opening to closing (the editor is keyed by the highlight and never remade by placing or by its own save). Another editor opens only after this one has saved (`openNote`). A change of form draws neither editor until the old one has closed, so no second draft is made from a stale note. A late save answer cannot close a newer editor. Closing the window sends the text synchronously. `note-draft.ts`, the store's saving, main, preload and IPC are unchanged. The one hole is item 1 |
| The look (AC-6) | Twelve real pictures in the builder's temp folder (excerpt, long note, foot of the page, delete toast; Light, Sepia, Dark). I looked at four, one of each kind and each theme, and read the editor's values in `DetailNotes`: 2 px ink frame, mark and one cut line, `Note` semi-bold, the 46 px box with its hairline, `Done` ink-filled at the right with its inner line. Dark has a fill and the frame; the long note scrolls in the box above a `+1`; at the foot the editor ends inside the page. No ui-designer walk (speed first, as F-065). No fault found; item 9 is the one thing seen |
| Code review | `code-review-F-066.md`: approved in round 1, no finding. The builder changed no test |
| Tests (pipeline) | typecheck, lint, `check-pins`, `check-ac` pass; unit 1534; listed e2e 88 passed (3 test problems fixed by the tester); the F-066 tests 18 of 18 with three repeats; regression 115 of 115; `F066_AC3` added to the regression suite (`001c613`). The final run is the main session's |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Plan, spec problem 3: saving is ALREADY failing and the page turns, another book opens or the margins start or stop showing: the closing retries once, and if that fails the unsaved text is lost | **Acceptable for this merge, but not accepted as a gap: a fix is ordered (backlog, batch-22, a failing test first), the spec's sentence is corrected, and the learner is told** | Checked in the code: `startSelectionWatch` and `useNoteForm` call `closeNoteEditor`, the unmount calls `draft.close()` and drops the rejection. The spec says "no way out may lose typed text", so as written this is a break of it, and it is saved data. Why it does not hold the merge: (a) it is F-016's rule since v0.4 for the page turn, not a new kind of loss; F-066 only adds the change of form to the ways out; (b) it needs two things at once: a save that keeps failing (a full or locked disk; a read-only file never opens the editor) and a reader who moves on after the toast, `Not saved yet`, and `Done` refusing to close; (c) every way out the app can refuse (`Done`, `Escape`, click outside, another slip, a `+n` row) does keep the text, and that is tested (AC-4); (d) the real fix, keeping the unsaved text alive after the editor is gone and offering it again, changes the saving rule itself, which this spec put out of scope on purpose; done in a hurry before the merge it would risk the notes of every normal day to protect a rare one. What is lost at worst: the text typed in one note since its last good save |
| 2 | Plan, spec problem 4: today's popover, a badge click on another highlight replaces the editor without waiting for a failing save | Same fix line as item 1 (not a QA line) | The same hole from the other side, older than F-066 and only where the margins do not show; in the margins `openNote` already waits. It is a fault, not a missing test |
| 3 | Plan, spec problem 2: a click on `+n` leaves the editor open; choosing a row closes it (saved), then selects | **Accepted** | The text stays in the open draft and is saved by the timer, so nothing can be lost. Closing on the press would place the margin again and move `+n` from under the pointer: the reader would miss the button they aimed at |
| 4 | Plan, spec problem 1: the edited slip is `pinned` in `placeSlips` | **Accepted** | AC-2 asks that the top stays; without it slips near the foot pushed the editor up while the reader typed. Unpinned placing is unchanged and F-065's unit tests are unedited |
| 5 | Built, not in the plan: a `+n` row chosen while the save is failing closes the list, keeps the editor and selects nothing | **Accepted** | The careful side: the text is kept in front of the reader, and `Not saved yet` says why nothing else happened |
| 6 | Built, not in the plan: with the pointer or the focus in the editor, its highlight is outlined on the page | **Accepted** | The slip did the same (F-065 AC-4); the reader sees which line the note belongs to while writing |
| 7 | Built, not in the plan: the box takes the focus without scrolling the book, and keeps 5 px of scroll padding so the first line comes back into view | **Accepted** | Both keep the page still while typing; no rule of the spec changes |
| 8 | The plan's 12 accepted gaps | **11 accepted** (four lines of `docs/accepted-gaps.md`); the 12th, "margins going while the save is failing", is item 1 | The 11 are looks, a few pixels of place, an untested key that at worst opens the editor, or a toast centred where it would stand at the right. In none can text be lost: the editor stays open or its draft is saved by the same tested rule |
| 9 | Seen in the picture: the centred toast's top edge lies over the last 4 px of the two pages at 1280 x 800 | **Accepted** | AC-5 asks for 16 px above the bar and no part over a margin; both hold. Four pixels of the page's foot for 10 s cover no line of text |
| 10 | The plan's 6 gaps for the QA team | Five in `docs/backlog.md` as `→ QA team` (the late save answer first: data); the sixth is item 2 | They never hold a merge (learner, 2026-12-25) |
| 11 | The text-drag line (fast lane, batch-22) said "free once F-066 has merged" | Stays as written | True at the merge |

Items 5 to 7: the builder's own report was not in a file of this worktree; these are the
differences from the plan found in the code. If the report names another, it is decided on request.

**Spec brought in line:** F-066 `status: done (review)`, the limit under the user story, a new
"As built" part. **Older specs brought up to date** ("Changed by F-066" each): F-016, F-008, F-009,
F-029, F-047, F-065 (AC-4's click, decisions 6 and 7, the long-note gap), F-004's input map and
`docs/releases/v0.2.md` (click and `Enter` on a slip, `N`, `Tab`). ROADMAP: F-066's own two lines.

**For the learner:** nothing to decide. To know: item 1.

### F-067 move table: checked again after F-066 (product owner, 2026-12-26, at `bdc8f3b`)

**Signed; no contradiction.** Plan §5d. F-066 changed only `margin-notes.spec.ts` and `regression.json` under
`e2e/`; no helper, no settings field, still 92 files.

| # | Question | Decision | Reason |
|---|---|---|---|
| 10 | `F066_AC6_tabDirectionLooksPictures`, its Classic launch (lines 1409 to 1417) | Goes; every other part stays | "The margin editor does not leak into Classic" has no Classic left. Today's popover in Margin is proved by `F066_AC4` and `highlight-notes` |
| 11 | F-066's three regression cases | Keep their names; they count in AC-5's baseline (118 cases) | None uses an old look |
| 12 | Backlog line on the Notebook's states tested in Classic only | The builder reports which of the four states `notebook.spec.ts` asserts after the move; closed or kept at Gate 2 | The backlog review tied that line to this table |

### F-067 stage B: builder's rows and the red regression cases (product owner, 2026-12-26, at `5629a62`)

Plan §5e holds the exact assertions. Read `git diff 827dcb4 5629a62 -- e2e`; nothing run; no advice asked.
No unnamed loss found.

| # | Question | Decision | Reason |
|---|---|---|---|
| 13 | The builder's five rows over seven regression cases (`F039_AC2`, `F010_AC2`, `F027_AC1`, `F050_AC1`, `F012_AC2`, `F030_AC1`, `F041_AC1`) | All signed | Each checks the same value in Margin's place; two check more than before |
| 14 | `C001_smoke`, `F001_AC2`, `F004_AC1`, `F004_AC2`, `F049_AC3`, `F041_AC1` | New assertions written in the plan; none is a Margin fault | F-059, F-061 and F-063 moved these things on purpose and were accepted; each old promise still has an assertion in the same test |
| 15 | `F041_AC1`: no tooltip, pressed state or icon on the menu's Fullscreen button | Not a fault; the words `Fullscreen` / `Leave fullscreen` and `F11` are asserted in both states | The button's name, key and state are written on it; assistive tech reads the same words |
| 16 | `F021_AC1`: the tooltip "Reading direction (remembered for this book)" is gone in Margin | A Margin fault, fixed in F-067: a `title` on both buttons; the test stays | F-021's UI rule; no Margin spec removed it; nothing drawn changes |
| 17 | `F009_AC1`: the pill 2 px above the selection | A Margin fault, fixed in F-067: the pill's real height (38 px) in the placing sum; the test stays | Normal use on every selection; one value; a regression case may not be `fixme` |
| 18 | `F029_AC3`, `F032_AC5` | Open until the cause is reported; `F029_AC3` is run again after the pill fix | No tolerance is widened on a guess |

### F-067: the last two red cases and the link preview (product owner, 2026-12-26)

From the investigator's measurements (not run again by me). Plan §5e holds the exact assertions.

| # | Question | Decision | Reason |
|---|---|---|---|
| 19 | `F032_AC5`: 1.77 px at 400% for a highlight made at fit | The fit-then-zoom path stays tested with the limit `max(1.5, 0.5 × k)`; a highlight made at 400% is added and keeps 1.5 px. F-032 AC-5 reworded. Option a (make it at 400% only) refused; option b (height from the span) to the backlog as a decision | Not from F-067 or Margin: half the Classic window heights fail too. The AC already grants half a pixel times k to places read at fit. Readers highlight at fit and zoom in, so that path must stay. Changing saved heights is a data change with turned text untested |
| 20 | `F029_AC3`: measure the pill, not Delete | Yes, plus a new check that Delete ends inside the window | The AC and the test's own words mean the controls; Delete stuck out of the page in Classic as well and is fully usable. Not a loosening |
| 21 | Link preview 6 px for 8 above a link | Backlog, fast lane batch-23, with F-045's spec line | No red test, 2 px, nothing covered; F-067 fixes only what a regression case proves |
| 22 | `F008_AC1_dragAndHighlightButton_ltr` | Nothing to decide: the 38 px pill fix turns it green; the test stays | Same fault as `F009_AC1` |

### F-067 stage C: builder's rows and the 15 red reader tests (product owner, 2026-12-26, at `890fe5f`)

Plan §5f holds the exact assertions and fixes. Read the diffs of `b284be4`, `82215da`, `890fe5f`; nothing run
(158 passed, 15 failed is the builder's count); no advice asked. No unnamed loss found.

| # | Question | Decision | Reason |
|---|---|---|---|
| 23 | The builder's ten stage C rows | All signed | Each checks the same thing in Margin's place, or more |
| 24 | `F038_AC2`: page button off a 640 px window with Back shown | A Margin fault, fixed in F-067: the track gives way down to 64 px at 640 px, 160 px from 900 px on. My width sum is an estimate; if still red, the builder reports each item's width | A control is lost on a small screen |
| 25 | `F040_AC7` (two tests): a staying message covers `Set printed page number…` | A fault, fixed in F-067: go-to is drawn above messages; `Dismiss` must still take a click | An important button covered |
| 26 | `F006_AC2`, `ADV08`: zoom tooltips gone | A fault, fixed in F-067: the `title`s come back on the View menu's zoom and fit controls and the percent | The keys and the ADV-08 hint are said nowhere else; same ruling as 16 |
| 27 | `F005_AC1` no book: `Enter` on a Settings radio | Not a fault; arrow keys in the test. My 5c condition 5 changed | A native radio group, as all Settings rows; `Enter` and `Space` stay tested with a book open |
| 28 | `F041_AC4`, `F038_AC5`, `F003_ui`, `F052_AC5`, `F052_AC6`, `F028_AC1`, `F004_AC3`, both `F004_AC7` | New exact assertions; none a fault | Accepted Margin drawings: F-064 (Settings is a screen), F-059 AC-1 (bar order), F-061 AC-3 (ink frame), F-058 AC-5 and AC-6 (dashed ring, slip edge), F-063 AC-5 (outlined matches) |
| 29 | `F028_AC1` Dark edge | `#FFFFFF`, not the `#D9D9D9` stage C wrote | A slip's edge is `--focus-ring`; read from the styles, not run |

### F-067 stage E: builder's rows and the 8 red Library tests (product owner, 2026-12-26, at `24a765c`)

Plan §5g holds the exact assertions and fixes. Read the eight e2e diffs and the app code; nothing run
(110 of 118 is the builder's count); no advice asked. No unnamed loss found.

| # | Question | Decision | Reason |
|---|---|---|---|
| 30 | The builder's eight stage E rows | All signed | Each checks the same thing in Margin's place, or more |
| 31 | `F001_AC1` (two), `F001_AC6` (two): old button names | Test edits: `Open a file`; with a book open the button is reached on the Library (`Ctrl+L`); its PDF filter is asserted there | F-061 AC-5 and AC-7, as decision for `F001_AC2` |
| 32 | library-open `ADV12`: first `Ctrl+L` focuses a spine | A Margin fault, fixed in F-067: focus follows to `Continue` when it appears, unless the reader moved it | F-069 promises `Continue` first; the cause is read from the code, not run |
| 33 | Two `F012_backlog` cover tests | A Margin fault, fixed in F-067: the record makes an undrawable cover again, once; both tests move to the record | The reader had this in Classic; a bad cache file stayed broken for good |
| 34 | `F021_Backlog_openAFileButton…`: no "No library folders" sentence | Not a fault; `Add folder` visible is asserted | F-060 drew no such sentence; the button is in the same header |
| 35 | Drop zone that can stick; the wait in `F001_AC6_replaceViaDrop` | The wait stays. The fault is real by reading, goes to backlog batch-23 with a failing test first | F-001's hook, unchanged by F-067, every look; a rare moment; nothing saved touched; a drop always clears it |
| 36 | Two notebook tests wait for titles | The same check | Only the book's name in the expected rows changed, to the PDF title; the wait was already used by two tests of the file |
| 37 | `launch-args F018_AC2` failed once | Nothing in test or code explains it; stays as it is, no retry | Not touched by stage E or by F-067's code; two app starts and two 10 s file waits under three teams' load |
| 38 | `F038_AC2` still red after the 64 px track (`Next spread` ends at 654 of 640) | The bar's gaps are 8 px under a 900 px window, 12 px from there on; test unchanged. If still over: the title is not drawn under 900 px while `Back` is shown. A shorter `Back` label refused | Measured by the builder; no control shrinks or loses words; plan §5f |

### F-067 stage D: builder's rows and the 4 red panel and search tests (product owner, 2026-12-26, at `5e3545c`)

Plan §5h holds the exact assertions. Read the eight e2e diffs, F-063, F-049 and the styles; nothing run
(124 of 128 is the builder's count); no advice asked. No unnamed loss found.

| # | Question | Decision | Reason |
|---|---|---|---|
| 39 | The builder's eight stage D rows | All signed | Each checks the same thing in Margin's place, or more |
| 40 | `F049_AC3`: `6 of 8`, and the query cleared on close | The builder is right, my §5e row was wrong twice; test edit, not a fault | Closing ended the search in Classic too; F-049 kept only "the list was open", which one panel does not need (F-063 decision 3) |
| 41 | `F048_AC7`: gap, padding, hairline, pressed state, and the lines not yet run | New exact assertions (4 px, 18 px, no hairline, 2 px `--text` border, hint at the right, headers 13/600 in `--text`) | F-063 AC-2 |
| 42 | `ADV15`: page label two lines high | App style fix (`align-self: start`), test unchanged | Nothing drawn moves; the box was the row's height |
| 43 | `F014_AC2`: fills | Outline assertions, as `F052_AC6` | F-063 AC-5 |
| 44 | `highlight-geometry` hides the pill for the picture | The same check | The picture measures text ink against the highlight; the pill is neither |
| 45 | `F032_AC5` as built | What I meant; all three numbers inside their limits | 0.89 / 1.5, 1.86 / 2.15, 0.003 / 1.5 |

### F-067 stage F: removed tests, added rows, AC-6, the backups test (2026-12-26, at a65b715)

Plan §5i holds the table. Read the two diffs, the deleted `look.spec.ts`, the F-067 tests and the
backup and restart code; nothing run (the counts are the builder's); no advice asked.

| # | Question | Decision | Reason |
|---|---|---|---|
| 46 | Is anything lost with the removed tests, halves and helper tables? | No | A signed row names each; every check that applies in Margin has a home (§5i table); my conditions 2, 3 and 8 are met |
| 47 | The row for `F022_AC2`, `F022_AC6` | Signed | A book is opened as setup; no assertion went |
| 48 | The row for `F064_AC4_blocks`: is the new gap line the same check? | Not the same, signed all the same | The "after a row with help" case is still asserted after the evening row; the new line adds the case without help |
| 49 | Does `F067_AC6` prove AC-6? | One clause only (no spec chooses an old look); the rest is the per-file runs, §5c to §5i and the code review, as the spec's Tests table says. No new test | A unit test can't see a removed assertion; the reviewer gets a search list |
| 50 | `F067_AC3_backupsOldAndNew` failed twice | No timing dependence found in the data path; load-dependent limits named; the three runs note the failing line; no longer timeout, no retry | Backup and restore flush first; four app starts make it the first victim of a rewritten `out/` |

## F-067 Gate 2 (product acceptance, 2026-12-26)

**Accept; merged as 5c4ee56.** Decided on the feature branch at `aa9164a`. Docs
only: no test, build or app was run here, and every count below is the builders' or the main
session's. No advice asked: the points were checked in the spec, the plan (§5b to §5i, each signed
by me stage by stage), the review and the F-067 tests.

| Checked | Result |
|---|---|
| User story (one calm app, no look to choose, nobody loses a setting) | Met. The Look group is gone, Margin is what every start shows, and a saved old look changes nothing else |
| AC-1 Margin without choosing | `F067_AC1_marginWithoutChoosing` (no file, damaged file kept aside, window colour, link question, no `look` written) and three unit tests |
| AC-2 A saved Classic or Japanese (strict) | `F067_AC2_savedClassicOrJapaneseLosesNothing`, both strings: the file byte for byte the same at start, no copy, one log line without the value, every field and the unknown one kept after a save. Unit: `classic`, `japanese`, a number, no field. Regression case |
| AC-3 Backups, old and new (strict) | `F067_AC3_backupsOldAndNew` (3 of 3 when added as a regression case, after two earlier failures; §5i found no timing dependence in the data path) and `F067_AC3_newerSettingsFile` (read-only, bytes equal after start, change and close) |
| AC-4 No look to choose | `F067_AC4_noLookInSettings` (no group, none of its words, row and `Tab` order) and unit `F067_AC4_oldLookPatchRefused`. Regression case |
| AC-5 The regression suite in Margin | 120 cases, none seeded to an old look; `check-suites` and `check-ac` 6 of 6 pass; F-033 retired. **The suite itself has not run since the last changes: it is the final run** |
| AC-6 Every other test moved, none weakened | The move table and every later row are signed (§5c to §5i: 31 builder rows, none sent back after correction); the review found no skip, fixme, only or retry added and no unnamed removed test. Each file passed alone by the builders' counts |
| Code review | `code-review-F-067.md`: approved in round 1, no blocker, one cosmetic note (item 6) |
| Pictures, click-through, advisor's walk | None new: nothing a reader sees is new in this feature; each Margin screen was accepted at its own Gate 2. The ten repairs are each proven by a test that was red before |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Plan §9: going back to an older build after a save shows that build's own look | **Accepted** (`accepted-gaps.md`) | Nothing is lost; going back a version is rare and the look can be chosen again there |
| 2 | Plan §9: odd `look` values in a hand-edited file are unit-tested only | **Accepted** | The same field rule is tested end to end for the two real values; worst case a log line |
| 3 | Plan §9: the 4 px smallest progress fill is no longer tested | **Accepted** | A looks matter; the page count stands beside the line |
| 4 | Plan §9: `@package` and the measuring files are not run in the build | Not a gap: the release gate's work, when the learner says (spec decision 7) | A missed control there shows at that gate, before any release |
| 5 | "Gaps for the QA team" | The plan has no such section. From my stage reviews: `F018_AC2`'s one unexplained failure is a `→ watch` line; the drop zone and the link preview were already fast-lane lines (batch-23, now counted in its table) | No QA line holds a merge |
| 6 | Code review finding 1: the go-to box 4 px off under 900 px | Fast lane, batch-22, low | Cosmetic, comes from this feature's own gap fix; `navigation.tsx` is batch-22's ground |
| 7 | Backlog: the Notebook's four states "check first" line | **Closed** | Loading, empty, failed and the footer lines are asserted in Margin in `notebook.spec.ts`; "too many" in `notebook-many`, full run only, 2 of 2 |
| 8 | Backlog: the 200 ms line, the look switch with Settings open, the Classic toolbar's known limit, `F033_AC6` | Already under "Removed in the Margin review" as "holds once F-067 has merged" | True at the merge |
| 9 | `accepted-gaps.md` lines ending "leaves at F-067" | F-064's Look-group focus line removed; F-063's line keeps only its Margin half | The old looks cannot be reached |
| 10 | `F011_AC2_workingSetBelow1GBWhileAllCoversAreMade` (`@slow`): 1127 MB, limit 1024 | **Open for the learner at the v0.12 release gate; no condition of this merge.** The limit and the test stay as they are, red | Not caused by F-067: 1132 MB in Classic at `46528a5` with the old test; 855 MB before any cover; no leak (855 MB after 12 s, 737 MB after a minute). Recommendation in the backlog line: known limit for v0.12, one v1.0 story that tries to bring the peak under the limit. A known limit is the learner's to accept |
| 11 | `F011_backlog_rescanKeepsTheCoverImageOfAnUnchangedBook`: every scan clears the record's cover and reads it again | **Fixed inside F-067** (`book-record.tsx`), assertions unchanged. The side effect (a replaced book shows its old cover until the new one is read) is accepted | An older Margin fault and a regression of F-012's rule that a rescan keeps the picture; the old cover for a moment corrects itself. **Condition:** the fix is read by the code reviewer, and this test and the replaced-file cover test of `library-covers.spec.ts` pass unedited in the final run |
| 12 | Does F-068's spec still fit? | Yes; four notes added to its "Check again before the build" | The zoom tooltip text is now shared with the View menu; three more unit tests may hold the old words; F-033 and the helper tables are already done; `F067_AC3` is a regression case |
| 13 | Does the batch-23 list still fit? | Yes; its table now counts 8 lines and names the two renderer files of F-067's lines; batch-22 counts 10 | Both stay under the lane's 15 |

**Conditions of the merge (the main session's final run):** the regression suite, 120 of 120;
the specs the builders left; item 11's two tests; `F067_AC3_backupsOldAndNew` in that run. A
failed file comparison or count in a saved-data test comes back to me; no retry, no longer limit.
`F011_AC2` red does not block.

**Spec brought in line:** F-067 decisions 22 to 24 and "As built"; its front-matter `status` is left
`in-review` for the main session to set at the merge (`check-suites` reads it). **Older specs
brought up to date** ("Changed by F-067" on each AC it changes): F-001, F-003, F-004, F-005, F-006,
F-009, F-010, F-011, F-012, F-013, F-014, F-021, F-022, F-027, F-028, F-029, F-031, F-038, F-039,
F-040, F-041, F-048, F-049, F-052, F-058, F-059, F-063, F-064, F-065, F-066, F-069 and C-001
(F-032 AC-5 and F-061 AC-7 were done during the build; F-033 is retired). ROADMAP: not touched; D14,
D18 and D20 lose their "until then" halves after F-068.

**For the learner:** nothing to decide for this merge. At the v0.12 release gate: item 10.

**After Gate 2 (2026-12-26):** AC-5 now says F-067 has three regression cases (AC-2, AC-3's
`F067_AC3_backupsOldAndNew`, AC-4), not two. The backups test covers saved data and was already a
condition of the merge; `F067_AC5_regressionListCounts` checks the three names, which is stricter.

## F-068 Gate 2 (product acceptance, 2026-12-26)

**Accept, on three conditions; merged as 38a9784.** Decided on
`feature/F-068-old-looks-removed` at `b0c4a68`, while the code review ran. Docs only: no test, build
or app was run here; the counts are the builder's and the main session's. No advice asked.

**Conditions (the main session's):** (1) the code review approves, and it confirms that the reworded
unit tests (plan, spec problems 4 and 5: F-038, F-049, F-052 and the old-word ones) lost no check;
(2) `margin-piles-narrow.png` is shown to be a timing difference: in three more runs of the built
branch the open book shows its two drawn pages at least once, and the old build is known to show the
plain `outline` pages at times too. If the new build never draws them, that is a fault and comes
back; (3) the regression suite passes, 120 of 120, with `F067_AC2` and `F067_AC3` unedited, and the
search of `out/` finds no Nunito file (AC-2; one command, plan section 9).

| Checked | Result |
|---|---|
| User story (the app carries only what the reader can see; the reader sees no change) | Met, subject to condition 2 |
| AC-1 Nothing visible changes | 12 pictures before and after, compared pixel by pixel by the main session: 7 identical. I looked at the `margin-piles-narrow` pair: the same in every place but the shelf label (`book-reader-lib-…`, the test's random folder name) and the open book's two pages (drawn before, the plain title page after: condition 2). The other four differ in that label by the main session's comparison; `margin-piles` also in one pixel by 7 steps, which no reader can see. No e2e test edited |
| AC-2 The old looks are gone | Read: `components/art/`, `toolbar.tsx`, `settings-dialog.tsx` do not exist; `Nunito` only in `old-looks-removed.test.ts`; no `data-look` of an old look under `src/`; `classic` and `japanese` only in two comments (`themes.ts`, `app-files.ts`) and in unit tests of F-067 and F-068, as the note added at F-067's Gate 2 allows. `out/`: condition 3 |
| AC-3 Saved data untouched (strict) | `git diff 5c4ee56..HEAD -- src/main/saved e2e`: only `app-files.test.ts` (23 lines added) and one line in `regression.json`; `app-files.ts` is not in the diff |
| AC-4 Nothing dangling | typecheck, lint, 1541 unit tests, `check-pins`, `check-ac`, `check-suites` pass (reported) |

| # | Item | Decision | Reason |
|---|---|---|---|
| 1 | Plan §9: hover, focus and fullscreen states are in no picture | **Accepted** (`accepted-gaps.md`) | A looks matter in one state; ring, rail and bar are asserted elsewhere |
| 2 | Plan §9: dead code kept in doubt | **Accepted**; the list stays a `→ watch` line | Spec decision 3: a kept dead line harms nobody |
| 3 | Plan §9: Nunito in `out/` is checked by a command | Not a gap: condition 3 | AC-2 asks for it once, at the merge |
| 4 | Spec problems 1 to 3 (regression once, no `npm install`, no e2e helper removed) | **Accepted** as built | The learner's rule of 2026-12-26; shared `node_modules`; "no e2e edit" is the stronger of the spec's two sentences |
| 5 | The unused e2e helpers | Fast lane, batch-24 (tests only; the batch now has 9 lines) | Deleting a helper nothing calls weakens no test |
| 6 | One padding class left the Library header (stage 3) | **Accepted** | The Library pictures show no change there |

**Specs brought in line:** F-068 `status: done (review)` and "As built"; F-034 `status: retired`;
`docs/stack.md` without Nunito; ROADMAP D14, D18 and D20 without their "until then" halves (the
learner's decisions of 2026-12-25 are unchanged, only the expired steps went), F-068's two lines and
F-034's two lines (`561a91e`). F-058, F-061, F-063, F-064 and F-065: the "Changed by F-067" notes
written at F-067's Gate 2 already say that the Classic and Japanese sentences no longer apply;
nothing more was edited. The `ui-design` skill is the main session's.

**For the learner:** nothing to decide.
