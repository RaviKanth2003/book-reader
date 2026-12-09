# Fable decisions: backlog batch-11 (look and wording fixes)

2026-11-28. Decided in the learner's place (learner, 2026-11-28: "if I need to review something, let
Fable handle it"; `docs/orchestration.md`). Sources: the batch-11 triage questions, `docs/backlog.md`
(lines of 2026-11-21, 2026-11-26 ADV-14, 2026-11-27 gap-report finding 7), F-006 AC-8, F-017.
Guide: stable v0.4 first, lean, plain friendly wording.

No ROADMAP decision is changed and no scope is added. Specs and the backlog are not edited here; the
main session applies these decisions.

| # | Question | Decision | Reason |
|---|---|---|---|
| 1 | Stale stretched page for under a second when a spread turns above fit (F-006 AC-8; backlog 2026-11-21) | **A:** keep it; close the backlog line as accepted | The line only asked to check that it looks acceptable, and the 2026-11-27 click-through passed; AC-8's never-blank rule holds, while a fade or spinner adds render-timing code and new ways to flicker just before a stable release |
| 2 | ADV-14 Export button: disabled look plus tooltip, or a visible "Export" text label | **A:** disabled look plus the existing tooltip "No highlights to export"; accessible name stays "Export" | It meets the backlog line ("label or tooltip"; states differ; name is "Export") with what the batch already built; a text label crowds the 320 px panel header and changes e2e helpers for no gain |
| 3 | Raw file name as a "source line" in the Markdown export (backlog 2026-11-27, gap-report finding 7) | **A:** leave it out; the export uses the book title only | The backlog wording assumed a source line that F-017 never had, so adding one is new scope: it shifts the golden files and the line main reads the highlight count from; the saved file sits where the reader chose and the title names the book |

## Notes for the main session

- Question 1: mark the 2026-11-21 backlog line done as "accepted, no change".
- Question 3: when F-017's spec text is updated for the title, drop the words "the raw file name stays
  in the export as the source line" from the backlog item instead of copying them into the spec. If the
  learner later misses the file name in the export, it is a new backlog line of its own (a line under the
  date, after the count line, so the count line main reads does not move).
