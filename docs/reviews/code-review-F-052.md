# Code review: F-052 Dark theme goes completely black

## Round 1: APPROVED (2026-12-25, reviewed at b31bfe7)

Read: spec, plan, `po-decisions-F-052.md` (incl. B1), `git diff main...HEAD`, `e2e/black-dark.spec.ts`,
`broken-code-F-052.md`. A test merge with today's `main` (F-047) has no conflicts.

### Checks (reported by the workflow; not re-run)
build, typecheck, lint pass; `npm test` 1372/1372 (185 files); `e2e/black-dark.spec.ts` 7/7 after the
broken-code check; `check-ac -- F-052` pass. After the build commit: 136 listed e2e passed, 2 failed
(`F052_AC2_blackBeforeFirstPaint` 30 s timeout; `F038_AC7_reducedMotionAndManyPages` 0 chapter marks),
both passed alone: timing under load. `check-pins` pass. Full e2e suite not run.

### Spec coverage and code
- AC-1 to AC-7 are implemented as written; the token values match the spec's table and the values
  decided after the spike. The change is tokens, `LOOK_BACKGROUNDS` and one Dark-only selection rule.
  Light and Sepia are untouched; no component, IPC or saved-data change.
- The older tests changed only as "Older specs and tests that change" lists them.
- The builder's commit (eea5bb2) changes no test file.
- No new literal colour in a component. `tokens.md` and `SKILL.md` are updated.

### Tests
Every AC test asserts its AC. The broken-code table has no missing AC rule.

Other broken versions, tried in a `git archive` copy (junctions removed first, then the copy deleted):

| Broken version | Result |
|---|---|
| `book-view.tsx` area gets `bg-surface-raised` (grey around the pages) | `F052_AC1` and `F052_AC3` pass: see note 1 |
| `page-canvas.tsx`: no filter on the detail canvas of a scanned page | caught: `F032_AC4_singlePageAndThemesKeepOneFilterOnBothCanvases` |
| `peek-controller.ts`: no filter on a scanned peek picture | caught: the `peekFilter` unit test (`link-peek` e2e passes) |

### Blocking
None.

### Non-blocking
1. `F052_AC1` reads the computed background of `main`, as AC-1 words it, so a tinted child that covers
   it (`[data-testid="book-view"]`) goes unseen. A screenshot pixel beside the pages would close that;
   useful before F-034 draws on that area.
2. In Dark, things that have both `border border-border` and `shadow-page` (toast, note editor, search
   box, link peek, Meaning card, link question) now show a 2 px line: the 1 px border plus the 1 px
   ring. It follows the spec's suggested route (ring from `--page-shadow`, no component change); look at
   it in the click-through.
