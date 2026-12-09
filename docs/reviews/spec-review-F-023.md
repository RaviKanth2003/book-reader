# Spec review: F-023 Window state, logs and the saved-file module

## Round 2 — 2026-11-21
Verdict: READY FOR APPROVAL (0 blockers, 0 should, 0 nice)

Gate 1 checklist: every item passes (the "Test plan maps every AC" item now passes). Release doc re-checked in the same round: field ownership, the build-order dependencies, start order, toolbar rule and exit table are consistent with the seven specs.

### Fixed since the previous round
- 1 AC-3 e2e had nothing to patch: fixed (test-mode fields `testA`/`testB`, Data and Test plan).
- 2 Toolbar room at 640 px: fixed (release doc "Shared rules"; F-022 checks it).
- 3 `depends_on` omits F-001: fixed.
- 4 "Opening a book" rule: fixed ("both are set before the first spread is shown").

## Round 1 — 2026-11-21
Verdict: NEEDS CHANGES (1 blocker, 3 should, 0 nice)

Also covers `docs/releases/v0.1b.md` (the release doc has no review file of its own); its findings are 2 and 4.

### Gate 1 checklist
| Item | Result | Evidence |
|---|---|---|
| User story names a real need | pass | Product spec principle 3 (data safe), criterion 14, D10 |
| ACs Given/When/Then, observable | pass | AC-1..6 give bounds, files, log lines, toast and box texts |
| No vague words | pass | Numbers and exact strings throughout |
| Error/empty/loading states | pass | AC-4 damaged files, AC-6 crash; edge cases for first launch and read-only |
| Edge cases listed | pass | Edge cases section |
| Both directions | n/a | No layout or navigation |
| Saved data through F-000, section 8.1 | pass | `createSavedFile` on F-000 `load`/`save`; schemaVersion; damaged files per F-000 AC-3 |
| Keys/mouse vs input map | n/a | No key or wheel use |
| Page numbers | n/a | No pages (F-026 owns `lastBook`) |
| Out of scope listed | pass | "Out" list |
| Test plan maps every AC | fail | AC-3's e2e patches "from the page" but no renderer-writable field exists yet (finding 1) |
| Dependencies ready/done | pass | F-000 done (F-001 is done too; see finding 3) |
| Open questions empty | pass | "(none)" |

### Findings
1. **AC-3's e2e has nothing to patch** (blocker)
   - Where: AC-3, Test plan row AC-3, Scope ("`settings.json` starts with no fields"; `session.json` gets only `window`, which `saved:patch` rejects from the renderer)
   - Problem: the e2e "two patches through `patchSaved` from the page, relaunch" and the "two test fields `a` and `b`" need renderer-writable fields. At F-023 time there are none, and the release doc's main-side check allows only fields the renderer may write. The tester would have to invent a test-only registration.
   - Suggested change: add to Data and interfaces: "In test mode (`BOOK_READER_E2E=1`) `settings` also registers two fields `testA` and `testB` (strings, default `''`, renderer-writable), absent in a normal run. The AC-3 unit tests use their own `createSavedFile` with fields `a` and `b`; the e2e uses `testA`/`testB`." (Or make AC-3 unit-only and let F-005's first field carry the e2e.)
2. **Release doc: toolbar room at the 640 px minimum** (should)
   - Where: release doc / F-023 AC-2 (minimum window 640 x 480) versus the toolbar groups of F-001 (Open), F-003 (direction), F-005 (theme), F-006 (zoom), F-022 (settings) and the page indicator
   - Problem: no spec says what the toolbar does when it can't fit at 640 px. The builder of the last of these has to invent it.
   - Suggested change: add one line to the release doc "Shared rules": "At 640 px width the toolbar stays on one row with no clipped control (icon-only buttons; the zoom percent and page indicator may shrink); F-022 checks it at 640 x 480."
3. **`depends_on` omits F-001** (should)
   - Where: front matter `depends_on: [F-000]`; Data ("`app:notice` ... shown by F-001's toast stack", "the renderer's existing `warn` dependencies (open flow ...)")
   - Problem: the feature changes F-001's toast subscription and open flow, and AC-5 opens a bad book.
   - Suggested change: `depends_on: [F-000, F-001]`.
4. **Release doc: "Opening a book" rule spans three specs** (should)
   - Where: release doc "Shared rules" (direction from hint, else `defaultDirection`; zoom = `defaultZoom`); F-026 Data ("until F-022 and F-006 exist"), F-006 Data ("reset to `defaultZoom` when a book opens"), F-022 Data (`directionForBook`)
   - Problem: it works, but only F-022 states that both are set before the first spread is shown.
   - Suggested change: add "both are set before the first spread is shown" to the release doc rule.

### Cross-spec checks (release doc)
- Field ownership matches in all seven specs (theme F-005, defaultZoom F-006, defaultDirection F-022, window F-023, lastBook F-026). Validators and defaults agree.
- Every other spec uses the module as the release doc says (patch through `patchSaved`, per-field fallback, read-only handling).
- Exit-criteria rows point to ACs that exist and test what the row says. Row 4 leans on F-003 AC-6 (done), and F-024 AC-5 does not check landscape visibility; fine.
- Backlog items tagged for F-023 (network log, F-000 tests) are covered by AC-5 and the Backlog test row.

### Fixed since the previous round
- First round.
