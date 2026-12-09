# Fable decisions: F-033 Gate 2 (code review findings)

2026-12-08. Decided in the learner's place (`docs/orchestration.md`, "Fable reviews for the
learner"), on `docs/reviews/code-review-F-033.md` round 1 (APPROVED, 0 blocking, 3 non-blocking;
commit `13cca92`). Full e2e: 397 passed. Guide: stable first, lean. No code or test is changed by
these decisions.

## Left for the learner
| What | Why it is the learner's |
|---|---|
| Setting F-033 `status: done` and the merge to `main` | Only the learner sets `done` (CLAUDE.md); nothing below holds it up |

## Decisions

| # | Finding | Decision | Reason |
|---|---|---|---|
| 1 | AC-6 says `--surface`; code and test use `--surface-raised` (plan P1) | **Agreed: the spec wording changes, the code stays.** AC-6 and the UI section's Library line now say `--surface-raised` | The spec's intent is an opaque card over the art. The cards, pills and indicator already used `--surface-raised` before F-033, and it is opaque in all six palettes; switching them to `--surface` would repaint Classic, which this feature must not change |
| 1b | Specs the F-033 spec lists as "updated at Gate 2" (the plan adds none of its own; it names the same two surfaces under "Shared surfaces") | **Done.** F-022: Scope and UI name the fourth group "Look" (owned and tested by F-033). F-005: the "Before first paint" rule says the window colour follows look and theme (`LOOK_BACKGROUNDS`, `windowBackground`). Both are dated additions; no AC of F-022 or F-005 is changed | The built behaviour is F-033's; the older specs must not contradict it for the next planner or reviewer |
| 2 | AC-6 "the indicator" is not in the e2e opaque-background check | **Backlog, `→ fast lane`** (one line in `docs/backlog.md`, with a "done when"). Not dropped, not a blocker | The AC names the indicator, so the gap is real, but there is no bug: it uses `bg-surface-raised` (checked in `open-book/loading-indicator.tsx`). A slow scan needs set-up the test doesn't have; holding the merge for it is not lean. The line says existing hooks only |
| 3 | No record of Fable's approval of the ui-design skill text | **Approved as written, no changes.** This file is the record | See the checks below |

## Decision 3: what was checked
- `git diff main...HEAD -- .claude/skills`: `SKILL.md` +15 / -0, `tokens.md` +36 / -0. Additions
  only, each one new section "Japanese look (F-033, v0.7)" at the end of the file.
- Both committed sections are identical to the plan's text (`docs/plans/F-033-plan.md`, "Text
  added to the skill files"), compared line by line with `diff`.
- The palette table in `tokens.md` is identical to the spec's palette table (19 token rows; the
  `--art-opacity` row has the same three values).
- Content against the spec: looks set in Settings only; components don't read the look except to
  mount the Library art (spec, "Art mount point"); art only behind the Library with no book open,
  including its loading and error states (spec, UI "States"); ink and markup limits as AC-7;
  `--art-opacity` tuning rule as the spec's; pages, filters, highlights and search marks
  unchanged (AC-3, AC-5). The skill says "an opaque surface background" without naming a token,
  so decision 1 needs no skill change.
- No existing rule of either file is contradicted: the existing "components never check the
  theme in code" rule stands, and the new look rule mirrors it with the one mount exception the
  spec allows.

## Result
F-033 is OK to merge from the review side: no code change is asked for. Docs changed with this
file: `docs/features/F-033-japanese-look.md`, `F-022-settings-screen.md`, `F-005-themes.md`,
`docs/backlog.md`.
