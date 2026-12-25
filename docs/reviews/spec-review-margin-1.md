# Spec review: F-058, F-059, F-060 (Margin, steps 1 to 3)

## Round 1 — 2026-12-25

| Spec | Verdict | Fits one run? |
|---|---|---|
| F-058 Margin look (preview) | NEEDS CHANGES (4 blockers, 3 should) | Yes |
| F-059 Bottom bar | NEEDS CHANGES (4 blockers, 4 should) | Yes |
| F-060 Shelf rows of spines | NEEDS CHANGES (5 blockers, 6 should) | Only when trimmed; split line below |

All blockers are text fixes; none needs the design to change. Checked by reading code, tests, specs and
drawings. No test or build was run. Two things were measured: contrast (WCAG formula) and file reads (answer 3).

## The four answers

### 1. F-058: the font packages
| Package | Version | Published | Licence | Unpacked |
|---|---|---|---|---|
| `@fontsource-variable/atkinson-hyperlegible-next` | `5.3.1` | 2026-12-06 (19 days) | OFL-1.1 | 131 KB |
| `@fontsource-variable/atkinson-hyperlegible-mono` | `5.3.1` | 2026-12-06 (19 days) | OFL-1.1 | 80 KB |

- Evidence: `npm view` on 2026-12-25. No dependencies or install scripts are listed. Both have releases from
  2025-09 to 2026-12, so Mono is maintained and AC-3 needs no fallback.
- Take the variable packages, as Nunito is today; the static ones are 717 KB and 596 KB.
- By Nunito's pattern the CSS family names should be `Atkinson Hyperlegible Next Variable` and
  `Atkinson Hyperlegible Mono Variable`. **Not checked** (nothing was installed): the builder reads them in `index.css`.
- Import both in `src/renderer/src/main.tsx` **and** `src/renderer/src/link-dialog/main.tsx`: the link question
  is its own page and imports Nunito itself.

### 2. F-059: F-041's rule and the look
Read at `cac3f61` (code review round 1, changes requested).
- **The rule does not depend on the look.** `controlsShown` (`lib/fullscreen.ts`) takes `reading`, `zones`, `focused`,
  `somethingOpen` and `direction`. It gives four controls: `toolbar`, `indicator`, `arrowStart`, `arrowEnd`.
- **The rule needs no change.** `indicator` already does what AC-7 asks: bottom 48 px zone, keyboard focus, 1,500 ms wait.
- **The markup must change.** In Margin the arrows sit inside the `data-overlay="indicator"` element and must
  **not** carry `data-overlay="arrowStart"` or `"arrowEnd"`. With them, CSS hides the arrows on their own, and
  `controlOf` (which uses `closest`) reports a focused arrow as `arrowStart`, so `Tab` would not show the bar.
- `book-view.tsx`: Margin outside fullscreen is full width above the bar (`inset-x-0 top-0 bottom-12`); fullscreen keeps
  F-041's `inset-0`. The row's `px-20` in fullscreen goes in Margin.
- F-041's blocking finding 1 (a clicked control keeps the focus and stays) also applies to the bar's arrows. Build
  on the merged fix.

### 3. F-060: `page` and `pageCount` in the scan
**Safe**, if done this way:
- Optional fields, absent without a position. The page sends nothing new, so the allow-list, the refusals and the log
  line do not change. No existing library unit test compares a whole `LibraryBook`.
- Do **not** call `recentOne` for each book. It runs `bookKey` (a sync `realpath`) and a file check per book; the
  scan avoids exactly that (`library-scan.ts`, header). Use the scan's own `book.key`.
- Read as `recentOne` does after that: the loaded entry when the book is open in this session (its last page may not be on
  disk yet), else `storage.peek`, which never renames, writes or notifies.
- Make the new `LibraryDeps` entry optional, so the existing tests' setup still typechecks.

**Cost: small.** List the `books` folder once and read only the files whose key is in the scan. The cost then
follows the books I have opened, not the 5,000 listed. Node script on this PC, small JSON files, 32 at a time, warm
disk cache, plain reads without the storage queue:

| Case | Time (3 runs) |
|---|---|
| 500 opened books | 202 to 217 ms |
| 5,000 scanned, 500 opened, folder listed first | 221 to 263 ms |
| 5,000 scanned, 500 opened, every key tried | 481 to 695 ms |

A reader with 50 opened books should pay a few tens of ms (scaled, not measured). A cold disk is slower. This closes open
question 4: no reading near the view, no measuring step in the plan.

### 4. Size
- **F-058: one run.** Radii, shadows and fonts are already CSS variables, so most of it is one token block per
  theme plus `components/ui/`. The Settings choices are the largest piece.
- **F-059: one run.**
- **F-060: one run only if trimmed** as in its finding 5. If the planner still finds it too large, split here:
  - **F-060:** scan data, rows, spines, open, missing and unreadable files, remove, relocate. Today's empty state
    and messages stay, in Margin colours, so nothing is unreachable.
  - **Second part, into F-062:** `Show all`, the empty shelf drawing, the grey blanks.

## What costs time for little benefit
Biggest first.
1. **F-060 `Show all <n>` (AC-6).** Needs line measuring, a resize rule, state and a many-books test. Without it a row
   simply wraps, as the card grid does today. Move it to F-062.
2. **Repeated Classic checks** (F-059 AC-1, F-060 AC-8). The existing suite runs in Classic and already proves them. Drop both.
3. **Second-theme e2e** (F-058 AC-5 and AC-6, F-059 AC-3). The unit token table covers the colours. One theme is enough, except
   one Dark check of the focus ring, which has its own colour.
4. **F-059 AC-7's unit test of a Margin rule.** There is no new rule (answer 2). The e2e is enough.
5. **F-059 AC-8's OCR chip e2e.** It starts the OCR engine to check one CSS offset. Look at it in the click-through and list
   it as an accepted gap.
6. **F-060 AC-8's thread-by-thread contrast.** The texture is black only, so it can only raise the contrast of white text. Check
   white on the five spine and five band colours.
7. **F-060's Chinese, Japanese and right-to-left title check.** Manual only; accepted gap.

Keep: choose-and-restart, missing file with Relocate and Remove, click opens the book, reading direction, Back.

---

# F-058 Margin look (preview)

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| Real need | pass | Learner's words, 2026-12-25 |
| Given / When / Then, observable | pass | AC-1 to AC-7 |
| No vague words | pass | Numbers throughout |
| Error, empty, loading states | pass | UI, "States" |
| Edge cases | fail | Read-only line is wrong (finding 3) |
| Both reading directions | pass | "nothing in this feature depends on the direction" |
| Saved data | pass | New value of `look`, through `patch`, no version bump |
| Input map | n/a | No key changes |
| Page numbers | n/a | None stored |
| Out of scope | pass | "Out" |
| Test plan | fail | Tests that must change are not named (finding 1) |
| Dependencies | pass | All `done` or `done (review)` |
| Open questions empty | fail | Three (finding 4) |

### Findings
1. **Existing unit tests must change, and the spec says none do** (blocker)
   - Where: AC-7, "the existing Classic tests pass unedited".
   - Problem: `src/shared/themes.test.ts` fails as soon as `margin` exists. Line 54 expects `LOOKS` to equal
     `['classic', 'japanese']`; lines 94 to 100 collect only Classic and Japanese blocks and compare them with every look; line 212
     uses the Japanese selector for every look that isn't Classic. The builder may not edit tests, so the run would stop there.
   - Suggested change: add "Tests that change: `src/shared/themes.test.ts` (the list of looks, the block collector, the Dark
     selector) learns the third look; no expectation about Classic or Japanese changes. All other tests stay unedited."
   - Keep the order Classic, Japanese, Margin: `look.spec.ts` presses `ArrowRight` from Classic and expects Japanese. Keep the
     help sentence under Look as it is, or list `look.spec.ts` too: it checks the exact text.
2. **The colour table leaves tokens to guess** (blocker)
   - Where: UI table; AC-2 "the look's tokens equal the colour table".
   - Problem: the app's blocks also hold accent, hover, soft fill, danger, warning, success, coral and scrim. Anything Margin does not
     set falls back to Classic: a violet accent and pink-violet hover.
   - Suggested change: add these rows. Values are from `DetailButtons` and `DetailLibrary` unless marked *proposed*.

     | Token | Light | Sepia | Dark |
     |---|---|---|---|
     | Control border | `#6F736D` | `#7D7052` (3.09 on desk, 4.06 on paper) | `#5E5E5E` |
     | Main button, hover | `#33383C` | `#463C28` | *proposed* `#FFFFFF` |
     | Disabled fill / text | `#ECEDEA` / `#5E625D` | `#E8DDC1` / `#665B46` | `#000000` / `#808080` |
     | Soft fill (quiet hover) | *proposed* `#ECEDEA` | *proposed* `#E8DDC1` | *proposed* `#262626` |
     | Danger | `#7A2E3A` | `#7A2E3A` | `#FF9AA2` |
     | Warning | `#8A5A00` | *proposed* `#8A5A00` (4.94 on paper) | *proposed* `#F2B84B` (Classic Dark's) |
     | Success, coral, scrim | *proposed*: Classic's value for the theme | same | same |
   - The product owner confirms the proposed cells. This also closes open question 2.
3. **Read-only settings do not disable the Look group** (blocker)
   - Where: Edge cases, "the Look group is disabled as today; grey on grey".
   - Problem: today the choice stays usable, applies until the app closes and is not saved
     (`F033_AC2_newerSchemaLookIsSessionOnly` checks that the radios are enabled).
   - Suggested change: "Read-only settings: the Look group stays usable, the choice lasts until the app closes, and
     today's note shows."
4. **Open questions are still open** (blocker, one edit)
   - Suggested change: 1: answer 1 above. 2: `#7D7052`. 3: yes, as recommended; name the new tokens in the table. Then empty the section.
5. **AC-4 treats Search site as a choice group** (should)
   - Problem: it is a native `<select>`. It has no chosen item to frame. `Default zoom` and `Default reading direction` are
     groups and are missing from the list.
   - Suggested change: "the chosen value of each group (Theme, Evening theme, Look, Default zoom, Default reading direction, Read text on
     scanned pages) has a 2 px ink frame …; Search site and the time fields are 36 px fields". Keep the native radio inputs under the new
     look, so the keyboard and the test helpers still work.
6. **AC-6: the close button's name** (should)
   - Problem: today it is a text button `Dismiss`; the drawing has an icon named `Close message`.
   - Suggested change: "an icon button with the accessible name `Dismiss`", so existing helpers work in both looks.
7. **AC-5 and AC-6 run in two themes** (should): see "What costs time", item 3.

---

# F-059 Bottom bar

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| Real need | pass | User story |
| Given / When / Then, observable | fail | AC-1, AC-5, AC-6 cannot pass as written (findings 1 to 3) |
| No vague words | pass | Numbers throughout |
| Error, empty, loading states | pass | UI, "States" |
| Edge cases | pass | One addition (finding 6) |
| Both reading directions | pass | AC-2 |
| Saved data | n/a | Nothing saved |
| Input map | pass | "no key gains or loses a meaning" |
| Page numbers | fail | AC-5 shows a page number where the app shows the label (finding 2) |
| Out of scope | pass | "Out" |
| Test plan | pass | Fixtures exist |
| Dependencies | pass, by order | F-041 is `ready` and in review, F-058 is `draft`; both merge first |
| Open questions empty | fail | Three (finding 4) |

### Findings
1. **AC-1 expects a chapter line where there is none** (blocker)
   - Problem: `outline.pdf` opens on page 1. Its first chapter, "Preface", starts on page 2, and the app shows no chapter before the
     first one (`chapterAt` gives null).
   - Suggested change: "Given `outline.pdf` open in Margin **at page 2** in a 1280 x 800 window …". Also say what the
     chapter line holds: the title and what is left, as today (`Preface · ends here`). Under States: "before the first chapter: as without chapters".
2. **AC-5's words are wrong for its fixture** (blocker)
   - Problem: page 2 of `outline.pdf` has the label "i". Back shows labels: `back-after-jump.spec.ts` expects `Back to page i`.
   - Suggested change: "then `Back to page i` (page 2's label) is on the bar …". Drop the last sentence about the track's length: it
     protects nothing the reader would notice.
3. **AC-3 and AC-6 contradict each other** (blocker)
   - Problem: AC-3 gives highlight marks their colour and other marks ink. AC-6 says "the track **and its marks** are drawn at
     rest in the muted colour".
   - Suggested change, AC-6: "the track's line is drawn at rest in the muted colour; its marks keep AC-3's colours at all times".
4. **Eight ACs, and open questions** (blocker, two edits)
   - Problem: `docs/process.md` section 3 allows 3 to 7 ACs.
   - Suggested change: merge AC-5 into AC-4 ("go to page and Back"). Close the questions: 1: one mark, the first highlight's colour.
     2: answer 2 above. 3: no, F-061 moves the title.
5. **Fullscreen: say where the change is** (should)
   - Suggested change: replace "F-041's controls rule" in the file list with "`page-arrows.tsx`: in Margin the arrows are part of the
     indicator overlay". Test plan AC-7: e2e only.
6. **Narrow window with a panel open** (should)
   - Problem: under 900 px a panel lies over the page and today the arrows are hidden for it (ADV-07). On the bar, the panel would cover the
     right end with the numbers and an arrow.
   - Suggested change, edge case: "under 900 px an open panel may cover the bar's right end until F-063; the keys still work".
7. **`styles.css` is shared with F-060** (should)
   - Problem: "no shared app file" is not true: both specs list `styles.css`.
   - Suggested change: "shared: `styles.css`; each feature adds one block of its own at the end".
8. **Two marks in one pixel column** (should)
   - Problem: `scrubberMarks` keeps one mark a column, the lowest page's, and for one page the first in store order, not in F-047's page order.
   - Suggested change, Data: "highlights are passed in F-047's page order; in one pixel column the lowest page's colour wins".

---

# F-060 Shelf rows of spines

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| Real need | pass | User story |
| Given / When / Then, observable | fail | AC-5, AC-6 (findings 1, 4) |
| No vague words | pass | Numbers throughout |
| Error, empty, loading states | fail | Loading (finding 4) |
| Edge cases | fail | Folder inside a folder (finding 2); read-only line (finding 8) |
| Both reading directions | pass | Library is app chrome; title direction listed |
| Saved data | pass | Read only; optional fields |
| Input map | pass | `Enter` and `Tab` on buttons only |
| Page numbers | pass | Saved page, 1-based |
| Out of scope | pass | "Out" |
| Test plan | fail | AC-6's fixture count (finding 6) |
| Dependencies | pass, by order | F-058 is `draft` and merges first |
| Open questions empty | fail | Four (finding 5) |

### Findings
1. **An unreadable book never gets its reason** (blocker)
   - Where: AC-5 "once its title was tried its spine is white with the danger icon and the reason word"; Data "it reads titles only".
   - Problem: today only a failed **cover** sets the reason. `makeTitle` in `cover-queue.ts` says "any failure leaves the card as
     it is". With titles only, `corrupt.pdf` stays a normal spine.
   - Suggested change, Data: "In Margin a failed title read sets the book's failure reason, as a failed cover does today; in Classic a
     title-only failure still changes nothing." Use today's words with their capitals (`Damaged`, `Password-protected`, `Not a PDF`, `Can't be
     read`). Add `cover-queue.ts` to the files.
2. **Which row does a book belong to?** (blocker)
   - Problem: `LibraryBook` has no folder; the scan returns one sorted list without duplicates. With `D:\Books` and `D:\Books\SciFi` both added, a
     book in SciFi is listed once, and the spec does not say in which row. The other row could wrongly say `No PDF files here yet.`
   - Suggested change, AC-1: "a book stands in the row of the longest library folder path that holds it". That is a pure function in the renderer;
     no scan change.
3. **The header and the tabs claim the same place** (blocker)
   - Where: Scope "Header: `Library`, then …" and Out "The `Books / Notebook` tabs stay where they are".
   - Problem: today the tabs stand in the heading's place and the heading is for screen readers only (F-050).
   - Suggested change: "Header: today's `Books / Notebook` tabs, then `Add folder`, `Rescan`, `Open a file`; the visible heading `Library` comes
     with the rail (F-061)".
4. **Loading: "a scan running" is too wide** (blocker)
   - Where: AC-6, first sentence.
   - Problem: a scan runs at every visit to the Library and at every Rescan. Read literally, all spines turn into blanks each time; today the cards
     stay. Before the first scan the rows are not known either, and with no book open the screen is plain (`LibraryScreen` returns null).
   - Suggested change: "Before the first scan's answer, when the Library is shown over a book, one row of six grey spine blanks shows; with no
     book open the screen stays plain, as today. A later scan leaves the spines in place until its answer."
5. **Eight ACs, open questions, and too much for one run** (blocker)
   - Suggested change: move `Show all` to F-062, put the rest of AC-6 into AC-7 as "waiting and nothing to show", and drop AC-8's Classic check.
     The 5,000-book message is F-011's and tested there. Close the questions: 1: keep the rule. 2: as recommended. 3: as recommended.
     4: answer 3 above; remove the edge case about holding up the first paint (the rows arrive with the scan's answer).
6. **If `Show all` stays, 30 copies are too few** (should)
   - Problem: a 900 px window leaves about 670 px for spines (today's 32 px page padding, 150 px label, 16 px gap): 15 spines of 40 px a line. 30 books are
     exactly two lines, so the button would not show. Use 40.
7. **Two title lines do not fit a thin spine** (should)
   - Problem: the drawings use 13 px text with 16 px lines: two lines need 32 px. An opened book under about 130 pages is 28 to 31 px wide.
   - Suggested change: "a spine under 32 px wide shows one line".
8. **`Remove from recent` is not disabled in read-only storage today** (should)
   - Problem: `recent-card.tsx` has no such state.
   - Suggested change: "Read-only storage: as today".
9. **Focus when the Library shows** (should)
   - Problem: today the first Recent card gets the focus, so `Enter` opens it (ADV-12). The spec does not mention it, and the helper looks for card
     attributes a spine would not have.
   - Suggested change, AC-4: "When the Library shows, the first Recent spine has the focus, as the first card today."
10. **Band colours are not named** (should)
    - Suggested change: `#2F4A5C` → `#506776`, `#7A2E3A` → `#8F4F5A`, `#3D5A3A` → `#5C745A`, `#4B3F72` → `#685E89` (from the drawings), and
      `#6B4E2E` → `#836A4F` (*proposed*, the same step lighter). White text is at least 4.5:1 on all five.
11. **Files missing from the list** (should)
    - `features/open-book/drop-overlay.tsx` (the drop frame; it also shows over a book), `features/open-book/empty-state.tsx`,
      `src/main/book-state/` (the position read), and `styles.css` as shared with F-059.
    - The drop words change from `Drop a PDF to open it` to `Drop to open`, in Margin only.
