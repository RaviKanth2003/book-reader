---
id: F-058
title: Margin look (preview)
release: v0.12
status: done (review)
depends_on: [F-005, F-022, F-028, F-033, F-043, F-052]
---

## User story
As a reader, I want to switch the app to the new Margin look and back while it is being built, so that
I can use the new design from its first step without losing the app I read in every day.

Learner, 2026-12-25: "after the current version we'll be working migrating the UI. so prepare the
migration features. Yes I'm good with the UI design."

This is step 1 of 11 (`docs/design/margin/plan.md`). It changes **how things look, not where they
are**: the toolbar, the panels on the right and the Library's card grid stay until their own features.

## Build order and shared files
- First and alone: every later Margin feature stands on its tokens.
- Files (the planner confirms): `src/renderer/src/styles.css` (a Margin block per theme),
  `src/shared/themes.ts` (`LOOKS`, `LOOK_BACKGROUNDS`), `components/ui/`,
  `features/settings/settings-dialog.tsx`, `features/notices/`, `src/renderer/src/link-dialog/`,
  `package.json`.
- **New dependencies, pinned exactly:** `@fontsource-variable/atkinson-hyperlegible-next` `5.3.1` (UI)
  and `@fontsource-variable/atkinson-hyperlegible-mono` `5.3.1` (numbers); both OFL-1.1, variable (as
  Nunito is today), no dependencies, no install scripts (spec review 2026-12-25, `npm view`). Both
  are imported in `src/renderer/src/main.tsx` **and** `src/renderer/src/link-dialog/main.tsx` (the
  link question is its own page). The builder reads the CSS family names in each package's
  `index.css`. D14 names them since 2026-12-25 (learner: "one look is fine
  for me"; `docs/reviews/po-decisions-margin.md`, question 2).
- **Tests that change:** `src/shared/themes.test.ts` learns the third look (the list of looks, the
  collector of `styles.css` blocks, the Dark selector). No expectation about Classic or Japanese
  changes. Every other existing test stays unedited.
- The look order stays Classic, Japanese, Margin, and the help sentence under Look keeps its words
  (`e2e/look.spec.ts` relies on both).
- Before the build, the main session adds a Margin part to the `ui-design` skill (agent system; not
  the product owner's file).
- Design sources, later wins: `docs/design/margin/buttons.md`, then `agreed-base.md` ("Shared rules"
  and part 3). Drawings to open: `DetailButtons`, `DetailPieces`, `DetailMessages`.

## Scope
In:
- A third value of the saved `look` setting, `margin`, shown in Settings as `Margin (preview)`
- The Margin colours for Light, Sepia and Dark (table under UI); Dark is F-052's black
- The font: Atkinson Hyperlegible Next for all app text, Atkinson Hyperlegible Mono for page numbers
  and counts
- Shape: 4 px corners, 1 px hairlines, no shadows
- Buttons, choices, fields, tabs and chips by `buttons.md`: a filled ink block only for an action, a
  2 px ink frame for "chosen", a dashed 2 px focus ring 2 px outside the control; controls 36 px high
- Messages (toasts) and questions (dialogs, the link question) in the slip style
- The Settings dialog in this style
Out (comes in the named feature; not backlog):
- Any control or screen changing place: bar F-059, Library F-060, rail F-061, panels F-063,
  Settings as a screen F-064
- Spine colours and the cloth texture: F-060. Highlight mark colours on the bar: F-059
- Margin as the default, removing Classic and Japanese: F-067, F-068
- The Japanese art: not drawn in Margin, unchanged in Japanese

## Acceptance criteria
- AC-1 (choose and keep): Given Settings open with the look Classic, then the Look group offers
  `Classic`, `Japanese` and `Margin (preview)`. When I choose `Margin (preview)`, then within 200 ms and
  without a restart the app is drawn in Margin, and `settings.json` holds `look: "margin"`. When I
  close and start the app, then it starts in Margin and the window's colour before the first paint
  equals Margin's background for the saved theme. A new install, and a `settings.json` whose `look`
  is not one of the three values, show Classic.
  (Changed by F-067, 2026-12-26: there is no look to choose. Margin is the only look and what
  every start shows; a saved `classic` or `japanese` reads as Margin and nothing else is lost
  (F-067 AC-1, AC-2). The Look group, its three radios and the 200 ms are gone.)
- AC-2 (colours): Given Margin in Light, Sepia and Dark, then the look's tokens equal the colour table
  below; text on its background is at least 4.5:1 and a control's border at least 3:1 in all three;
  in Dark the window, the area around the pages, the toolbar and the panels are `#000000`. The
  tokens of Classic and Japanese are unchanged in all three themes.
- AC-3 (type and shape): Given Margin, then app text is drawn in Atkinson Hyperlegible Next, body
  15 px, and the page indicator's numbers in Atkinson Hyperlegible Mono; both fonts load from the
  app's own files (no request leaves the app); buttons, fields, panels and cards have 4 px corners and
  no shadow. Given Classic, then the font is Nunito as before.
  (Changed by F-067, 2026-12-26: nothing is compared with Nunito or Classic any more; the Margin
  rules stand.)
- AC-4 (filled means do it, framed means chosen): Given Margin and the Settings dialog, then the
  chosen value of each group (Theme, Evening theme, Look, Default zoom, Default reading direction,
  Read text on scanned pages) has a 2 px ink
  frame on a paper fill; no chosen value has an ink fill; a value that can be picked is paper with
  ink text, and only a disabled control is grey on grey; every control in the dialog is 36 px high.
  Search site and the two time fields are 36 px fields, not choice groups. The groups keep their
  native radio inputs, so the arrow keys work as today.
  (Changed by F-067, 2026-12-26: the Look row is gone; the rule is shown on the other rows of the
  Settings screen.)
- AC-5 (focus): Given Margin, when I move with `Tab` through the toolbar and the Settings dialog,
  then the focused control shows a dashed 2 px ring, ink in Light and Sepia and `#FFFFFF` in Dark,
  2 px outside the control, and a chosen control that has focus shows both its frame and the ring.
- AC-6 (messages and questions): Given Margin, when a message that stays is shown (the storage
  warning, pushed in tests with the existing hook `pushStorageNotice`), then it is a 320 px slip with a 1 px ink edge, no shadow, its icon and
  an icon button with the accessible name `Dismiss`. When the link question opens for `https://example.com/` from `links.pdf`, then it is
  drawn in Margin for the current theme: 440 px, a 1 px ink edge, `Cancel` outlined and focused first,
  one filled ink button; its behaviour is F-028's, unchanged.
- AC-7 (nothing moves, nothing breaks): Given `outline.pdf` open in Margin at 1280 x 800, then the
  toolbar is on top, the indicator row at the bottom and the panels open on the right, as in
  Classic; the spread has F-006's fit size for the reading area; every toolbar control is visible
  and none overlaps another, also in a 900 px wide window. When I switch back to Classic, the app is
  drawn as before the switch (the existing tests pass unedited, except `src/shared/themes.test.ts`,
  see "Tests that change").
  (Changed by F-059, 2026-12-25: in Margin the indicator row is now the bottom bar and the pages
  take the full width, so "as in Classic" holds for the toolbar and the panels only; the page
  arrows are 44 px on the bar. `F058_AC7_nothingMoves` was narrowed by the tester to match, for
  Margin only.)
  (Changed by F-067, 2026-12-26: the switch to Classic and back is gone. What stands: no toolbar,
  the panel 56 px from the left, every rail button inside the window at 1280, 900 and 640 px.)

## Data and interfaces
- `settings.json`: `look` accepts `'classic' | 'japanese' | 'margin'`. A new allowed value of an
  existing field: no `schemaVersion` bump. Written through `createSavedFile` `patch`, as today.
- `LinkQuestionData.look` carries the new value to the link question's view (main holds it).
- No new IPC call. No change to a book file.

## UI
(Changed by F-061, 2026-12-25: in Margin no toolbar is drawn any more. AC-5's `Tab` goes through the rail, and AC-7's "the toolbar is on top" no longer holds there: the rail is at the left, the panels still open on the right. The tests were changed by the tester for Margin only.)

Follows `docs/design/margin/` and the `ui-design` skill's Margin part.

| Token | Light | Sepia | Dark |
|---|---|---|---|
| Desk (window, around the pages) | `#D5D7D3` | `#D8CDB4` | `#000000` |
| Paper (panels, bars, slips, dialogs) | `#FFFFFF` | `#F3EAD3` | `#000000` |
| Ink (text, actions, frames) | `#14171A` | `#2B2416` | `#D9D9D9`; frames and focus `#FFFFFF` |
| Muted text | `#4A4F4B` | `#5C5240` | `#9A9A9A` |
| Hairline | `#B9BCB6` | `#C4B797` | `#262626`; page edge `#5E5E5E` |
| Control border | `#6F736D` (3.33 on desk) | `#7D7052` (3.09 on desk, 4.06 on paper) | `#5E5E5E` (3.24) |
| Main button, hover | `#33383C` | `#463C28` | `#FFFFFF` |
| Disabled fill / text | `#ECEDEA` / `#5E625D` (5.28) | `#E8DDC1` / `#665B46` (4.93) | `#000000` / `#808080` (5.32) |
| Soft fill (quiet hover) | `#ECEDEA` (ink 15.31, muted 7.12) | `#E8DDC1` (ink 11.37, muted 5.68) | `#262626` (text 10.72, muted 5.38) |
| Danger | `#7A2E3A` (9.21 on paper) | `#7A2E3A` (7.69) | `#FF9AA2` (10.4) |
| Warning | `#8A5A00` (5.93 on paper) | `#8A5A00` (4.94) | `#F2B84B` (11.73) |
| Scrim behind a question | `#14171A66` | `#2B241666` | `#00000099` |
| Success, coral | Classic's value for the theme | same | same |

Confirmed by the product owner on 2026-12-25 (contrast by the WCAG formula; decisions file, R2).
- Warning and danger **text** stands only on paper (messages, questions, panels): on the desk the
  warning colour is 4.09 (Light) and 3.76 (Sepia). On the desk they are icons only (3:1).
- The scrim is ink, not Classic's violet tint. Coral stays Classic's until F-063 gives search marks
  their ink outline; success is used as today.
- Tokens Margin adds to F-033's set, in the Margin blocks only: desk, hairline, control border,
  disabled fill and text. F-033 AC-4's set stays the rule for Classic and Japanese.

States: this feature adds no screen. Loading, empty and error states keep their words and places and
take the new colours and font. With reduced motion nothing new animates.

## Edge cases
- Evening theme (F-043): the theme changes by the clock inside Margin exactly as inside Classic.
- The link question is a separate view: it must get the look from main, not from the page.
- Right-to-left books: nothing in this feature depends on the direction.
- Chinese and Japanese titles: the new font has no such letters; the system font takes over, as with
  Nunito today (`cjk.pdf`'s title area must not show empty boxes).
- Read-only settings: the Look group stays usable, the choice lasts until the app closes and is not
  saved, and today's note shows (as `F033_AC2_newerSchemaLookIsSessionOnly` checks).
- A control whose final Margin place comes later (theme buttons, zoom) is restyled where it is.

## Test plan
Lighter rule: one test per AC; rare cases go to the plan's "Accepted gaps".

| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|
| AC-1 | unit (`isLook`, `LOOK_BACKGROUNDS`, settings validator) + e2e (choose, restart, first-paint colour) | none |
| AC-2 | unit (token table against `styles.css`, contrast, three themes; `src/shared/themes.test.ts` learns the third look, Classic and Japanese expectations unchanged) | none |
| AC-3 | e2e (computed font family of a label and of the page indicator; no request outside the app; corner and shadow of a button and a panel) | `outline.pdf` |
| AC-4 | e2e (Settings dialog: chosen frame, fills, heights) | none |
| AC-5 | e2e (Tab to one toolbar button and one chosen choice in Light; one Dark check of the ring colour) | `outline.pdf` |
| AC-6 | e2e (a staying message; the link question; Light only, the unit token table covers the other themes) | `links.pdf` |
| AC-7 | e2e (boxes compared between Classic and Margin at 1280 and 900 px; overlap check) | `outline.pdf` |

Regression case: AC-1's choose-and-restart test.

## Gate 2 (2026-12-25)
Product acceptance **Accept**, product-owner agent (`docs/reviews/po-decisions-margin.md`, "F-058
Gate 2"). The merge is the main session's, once this feature's specs and the regression suite pass
again on the merged branch. No full e2e during the migration (plan rule 3).
- The plan's three readings are confirmed: docked side panels have no corners (they get no shadow;
  4 px is for buttons, fields, cards and the dialog); below 800 px the toolbar buttons stay 32 px,
  36 px applies from 800 px up; the page arrows stay 56 px until F-059 moves them.
- The plan's ten "Accepted gaps" are in `docs/accepted-gaps.md`; its two "Gaps for the QA team" are
  backlog lines `→ QA team`.
- Specs brought up to date ("changed by F-058, 2026-12-25"): F-005, F-022, F-028, F-033.

## Open questions
None. Closed on 2026-12-25 (`docs/reviews/po-decisions-margin.md`, R1 to R7): the font packages are
named above; Sepia's control border is `#7D7052`; Margin adds its own tokens in its own blocks.

## Changed by F-064 (2026-12-26)
AC-4 and AC-5: in Margin, Settings is a screen, so "the Settings dialog" there means the Settings screen; a choice group is one row of equal parts and the chosen part has the 2 px ink frame, never a fill. AC-1 is unchanged, with its 200 ms: the Settings dialog reads the Margin fonts while it is open so that the choice is drawn in time, and after the choice the focus is on the screen's first control.
