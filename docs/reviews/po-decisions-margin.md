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
