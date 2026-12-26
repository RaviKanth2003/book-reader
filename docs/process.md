---
title: Book Reader — Development Process
status: draft
last_updated: 2026-11-20
---

# Development process

How a feature goes from idea to done, who does what, and how we know each step is finished.
Every agent follows this document. When it conflicts with an agent's own instructions, this
document wins; fix the agent.

## 1. Roles

| Who | Does | Never does |
|---|---|---|
| **Me (the learner)** | Writes or approves specs; sets `status: ready`; reviews diffs; clicks through features; decides on gap findings | Lets an unreviewed change into `main` |
| **Main Claude session** | Orchestrates automatically (see `docs/orchestration.md`): starts agents at the right moment and in order, passes file paths between them, reports back to me | Skips a gate, or waits for me to start an agent |
| `spec-reviewer` | Checks one feature spec against the Definition of Ready | Edits specs |
| `planner` | Turns a ready spec into an implementation plan | Writes app code |
| `builder` | Implements the plan, AC by AC | Changes a spec or an AC |
| `tester` | Writes and runs tests named after AC ids | Weakens a test to make it pass |
| `code-reviewer` | Reviews the feature branch against the spec and `CLAUDE.md` | Fixes code itself |
| `gap-analyst` | Finds gaps across the whole project; suggests improvements | Fixes anything |
| `triage` | Sorts new bugs and ideas: bug (spec right, code wrong) or change (spec wrong); writes a failing test for a bug; adds ideas to `docs/backlog.md` | Fixes the bug itself, or changes a spec |
| `spec-keeper` | Flags spec vs code drift (not built yet) | Changes behavior |

Subagents can't start other subagents. Agents hand work to each other through **files**
(section 6), and the main session starts the next agent.

### Build order for one feature

```
spec (ready) ─► planner ─► tester ─► builder ─► code-reviewer ─► me
                plan file   failing    makes the   review file    click-through,
                            AC tests   tests pass                 status: done
```

The tester writes the AC tests **before** the builder writes code, from the spec and plan only.
Tests written after the code tend to describe what the code does instead of what the spec asks.

## 2. Feature lifecycle

```
 draft ──Gate 1──► ready ──► in-progress ──► in-review ──Gate 2──► done
   ▲                                              │
   └──────── spec change needed ◄─────────────────┘
```

| Status | Meaning | Who sets it |
|---|---|---|
| `draft` | Being written or changed | Anyone |
| `ready` | Passed Gate 1 | **Me only** (the main session sets it on my word; agents never do) |
| `in-progress` | On a feature branch, being built | Main session |
| `in-review` | Built and tested; waiting for Gate 2 | Main session |
| `done` | Passed Gate 2 and merged | **Me only** (the main session sets it on my word; agents never do) |
| `retired` | Was in the app and has been taken out | Main session, at the merge that removes it |
| `dropped` | Will not be built | **Me only** (the main session sets it on my word) |

If building reveals that the spec is wrong or incomplete, the builder stops and reports it. The
spec goes back to `draft` and passes Gate 1 again. Code never quietly differs from the spec.

## 3. Feature spec template

File name: `docs/features/F-XXX-short-name.md`.

```markdown
---
id: F-XXX
title: <short title>
release: v0.X
status: draft
depends_on: []
---

## User story
As a reader, I want <what> so that <why>.

## Scope
In:
- ...
Out (goes to docs/backlog.md):
- ...

## Acceptance criteria
- AC-1: Given <starting state>, when <action>, then <observable result>.
- AC-2: ...
(3–7 ACs. More than 7: split the feature. Fewer than 3: merge it into another.)

## Data and interfaces
IPC calls between main and renderer, JSON shapes (with schemaVersion), state stores.

## UI
Screens and components touched. Follows the `ui-design` skill.
States: loading, empty, error, success.

## Edge cases
Odd/even pages, mixed page sizes, right-to-left, scanned pages, very large books, missing or
broken files: whichever apply.

## Test plan
| AC | Test type (unit / e2e / manual) | Fixture from test-fixtures/FIXTURES.md |
|---|---|---|

## Open questions
(Must be empty before Gate 1.)
```

## 4. Gate 1: Definition of Ready

A spec may move to `ready` only when every box is ticked.

- [ ] The user story names a real need from `docs/product-spec.md`
- [ ] Every AC uses Given / When / Then and describes something observable
- [ ] No vague words in ACs: fast, nice, easy, intuitive, properly, etc. Use numbers or concrete
      results instead
- [ ] Error, empty and loading states are covered where they apply
- [ ] Edge cases relevant to this feature are listed (see the template's list)
- [ ] Both reading directions are considered if the feature touches layout or navigation (D12)
- [ ] Anything saved goes through the storage layer (F-000) and follows the product spec's
      section 8.1 rules (schemaVersion, damaged files, book identity)
- [ ] Any key, mouse or wheel action is checked against the shared input map in `CLAUDE.md`
- [ ] Page numbers: stored as PDF page indexes; labels only for display and input (D16)
- [ ] Out of scope is listed
- [ ] The test plan maps every AC to a test type and a fixture
- [ ] Dependencies are `ready` or `done`
- [ ] Open questions is empty

**Who checks:** the `spec-reviewer` agent reports against this list. **I** read its report and set
`status: ready`.

## 5. Gate 2: Definition of Done

A feature may move to `done` only when every box is ticked.

- [ ] Every AC has at least one automated test whose name contains the feature and AC id
      (for example `F003_AC2_oddLastPageShownAlone`), or a written manual check in the spec
      when automation isn't possible
- [ ] All unit tests pass (Vitest), and the feature's own end-to-end specs plus any covering
      code it changed (Playwright). The full e2e suite runs at the release gate
- [ ] Type check and lint pass with no new warnings
- [ ] The `code-reviewer` reports no blocking issues
- [ ] UI changes follow the `ui-design` skill (checked with Playwright screenshots in Light,
      Sepia and Dark)
- [ ] No network calls were added (D1): the test run's network block reports nothing
- [ ] No `^` or `~` version ranges in `package.json` (the `check-pins` script passes)
- [ ] The spec is updated to match what was built
- [ ] I clicked through the feature in the running app

**Who checks:** the code-reviewer runs `check-ac` and reports; the main session checks the
builder changed no test file. No hooks enforce this (decided 2026-11-21, gap report finding 6).
**I** do the click-through and set `status: done`.

**Release gate:** before a release is marked finished, the full e2e suite and the slow
`BOOK_READER_FULL=1` run pass on `main`, then the `gap-analyst` runs.

**Pace (2026-11-21):** working product first. Non-blocking review findings go to the backlog
by default; a polish round happens only for blockers or when I ask.

## 6. Handoff files

| File | Written by | Read by |
|---|---|---|
| `docs/features/F-XXX-*.md` | Me (drafts may come from Claude) | Everyone |
| `docs/reviews/spec-review-F-XXX.md` | spec-reviewer | Me |
| `docs/plans/F-XXX-plan.md` | planner | tester, builder |
| AC tests (`*.test.ts`, `e2e/*.spec.ts`) | tester | builder, code-reviewer |
| `docs/reviews/code-review-F-XXX.md` | code-reviewer | builder (fixes), me |
| `docs/reviews/gap-report-YYYY-MM-DD.md` | gap-analyst | Me |
| `docs/backlog.md` | Me, triage | planner, gap-analyst |
| `docs/agent-log.md` | Me | gap-analyst, me |

## 7. Git workflow (local only)

- `main` always works: the app starts and all tests pass.
- One branch per feature: `feature/F-XXX-short-name`.
- Commit before each agent run, so a bad run can be undone with `git restore` / `git reset`.
- Commit messages start with the feature id: `F-003: lay out spreads for odd page counts`.
- Merge to `main` only after Gate 2.
- `test-fixtures/books/` is never committed.

## 8. Testing conventions

- **Logic is separate from drawing.** Spread layout, navigation, coordinate conversion, storage
  and migrations are pure functions, unit-tested with Vitest. Drawing (canvas, the text layer)
  is checked with Playwright, including screenshots.
- Test names carry the AC id: `F002_AC3_...`.
- Fixtures come from `test-fixtures/` and are listed in `FIXTURES.md`. Generated fixtures go in
  `test-fixtures/generated/`.
- Layout and navigation tests run in both reading directions (D12).
- Visual tests run in Light, Sepia and Dark.
- A bug fix starts with a failing test that reproduces the bug.

## 9. Bugs and changes

```
new idea / bug / annoyance
          │
   is the spec right?
     ├─ yes → BUG: failing test → fix → Gate 2 checks → done
     └─ no  → CHANGE: edit the spec → status: draft → Gate 1 → build again
```

Ideas that aren't for the current release go to `docs/backlog.md` with a date and a one-line
reason.

## 10. Improving the agents

Every time an agent gets something wrong, add an entry to `docs/agent-log.md`:

```markdown
## YYYY-MM-DD — <agent> — F-XXX
What went wrong:
Why (my best guess):
Change made (prompt / tools / hook / CLAUDE.md):
Result on the next run:
```

Track these per feature, in the agent-log entry (`docs/agent-log.md`), with each agent's run time:

| Metric | Meaning |
|---|---|
| Review rounds | How many code-review → fix loops before Gate 2 passed |
| First-build AC pass rate | ACs whose tests passed on the builder's first attempt |
| My interventions | Times I had to step in and correct an agent |

A rule that keeps getting broken becomes a hook, because a hook is enforced and a prompt
instruction is only a request.

## 11. When the gap-analyst runs

- At the end of every release, before planning the next one
- After a batch of feature specs is written
- Whenever I ask

Each finding is either accepted (it becomes a spec change, a backlog item or an agent change) or
declined with a one-line reason, in a "Decisions" section at the end of the report.
